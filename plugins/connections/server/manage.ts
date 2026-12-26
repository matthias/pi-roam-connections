// What a person does with accounts: the same for their own and for those shared with a place.
import {
	type Ctx,
	forbidden,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
	type Self,
	type Watchable,
} from "@earendil-works/pi-roam/v1";
import { CredentialSignIns, saveSignInCredential } from "@earendil-works/pi-roam/v1/server/auth";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import type { AccountId } from "../activity.ts";
import { type Added, hostOf, isKeyHeader } from "../added.ts";
import type { Client } from "../client.ts";
import { CONNECT_FLOW, type SignInMethod } from "../contract.ts";
import type { SignInProblemKey } from "../problems.ts";
import { type Rule, rulesFor, type WorkingKind } from "../rules.ts";
import { builtIn, kindsOf, type ProviderId, SERVICES, type ServiceId } from "../services.ts";
import { Accounts, decode } from "./account.ts";
import { idOf, lookAt } from "./added.ts";
import { type AccountRow, Book, PERSONAL, type PlaceId, secretThing } from "./book.ts";
import { isBuiltIn, plain, search } from "./directory.ts";
import { isFresh } from "./google.ts";
import { Log } from "./log.ts";
import { publicUrl } from "./net.ts";
import { PROVIDERS } from "./providers.ts";
import { dropSecrets, personalThing, runsPi } from "./secret.ts";
import type { SignedIn, Wanted } from "./sign-in.ts";

type Context = Ctx<PiRoamPrincipal>;

/** The page finds the reason in the words. */
const problem = (key: SignInProblemKey) => invalid("args", key);

/** An added service as Pi keeps it, whatever the page sent. */
function checked({ from, header, signIn, title, url }: Added): Added {
	const { href } = publicUrl(url);
	if (isBuiltIn(href) || !isKeyHeader(header)) throw invalid("args", "connections: this can't be added");
	return {
		service: idOf(href),
		title: plain(title, 80) || hostOf(href),
		url: href,
		from: plain(from, 200),
		signIn,
		header,
	};
}

/** The client a person signs in with: their own, else Pi's. */
export async function clientOf(provider: ProviderId, person: PersonId, ctx: Context): Promise<Client | undefined> {
	const all = (await (await ctx.get(Book, {})).clients.all.page({}, 1000, ctx)).items;
	const of = (whose: PersonId | "") => all.find((one) => one.provider === provider && one.person === whose);
	const token = (of(person) ?? of(""))?.token;
	if (!token) return undefined;
	const kept = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes)) as Client;
	return withSecret(await ctx.get(Secrets, {}), { thing: await personalThing(ctx), token }, kept, ctx);
}

/** Keeps the client a sign-in just worked with, so it outlives that sign-in. An Admin of Pi brings it for everyone. */
async function keepClient(provider: ProviderId, client: Client, person: PersonId, ctx: Context): Promise<void> {
	const whose = (await runsPi(person, ctx)) ? "" : person;
	const value = new TextEncoder().encode(JSON.stringify(client));
	try {
		const token = await (await ctx.get(Secrets, {})).put({ thing: await personalThing(ctx), value }, ctx);
		await dropSecrets(await (await ctx.get(Book, {})).setClient({ provider, person: whose, token }, ctx), ctx);
	} finally {
		value.fill(0);
	}
}

/**
 * Accounts of an earlier version nobody was sure about: whoever signs in with the same address gets their rules. The old
 * sign-in only says which address it was, and goes.
 */
async function claim(account: AccountId, service: ServiceId, address: string, ctx: Context): Promise<void> {
	const known = builtIn(service);
	if (!known) return;
	const provider = PROVIDERS[SERVICES[known].provider];
	const book = await ctx.get(Book, {});
	const log = await ctx.get(Log, {});
	const secrets = await ctx.get(Secrets, {});
	const row = await book.read({ account }, ctx);
	if (!row) return;
	const all = (await book.accounts.all.page({}, 5000, ctx)).items;
	for (const old of all.filter((one) => !one.claimed && one.service === service && one.token !== "")) {
		try {
			const thing = secretThing(old.place, await personalThing(ctx));
			const kept = await withSecret(secrets, { thing, token: old.token }, decode, ctx);
			const { access } = isFresh(kept) ? kept : await provider.renew(kept);
			if ((await provider.account(known, access, ctx.abortSignal)).toLowerCase() !== address.toLowerCase()) continue;
			await book.setRules({ account, rules: old.rules, toolRules: old.toolRules }, ctx);
			const from = { connections: thing, service, from: old.account };
			const to = { to: secretThing(row.place, await personalThing(ctx)), account, owner: row.owner };
			await log.assign({ ...from, ...to } as Parameters<typeof log.assign>[0], ctx);
			await dropSecrets(await book.remove({ account: old.account }, ctx), ctx);
		} catch {
			// It can't say whose it was: it stays off.
			ctx.abortSignal?.throwIfAborted();
		}
	}
}

/** `place` and `owner` say which accounts these are, `person` who acts: nothing here reaches another's. */
export function managing(
	self: Pick<Self<PiRoamPrincipal>, "get" | "derive" | "liveQuery">,
	{ owner, person, place }: { place: PlaceId; owner: PersonId | ""; person: () => PersonId },
) {
	const book = self.get(Book, {});
	const accounts = self.get(Accounts, { place });
	const own = async (account: AccountId, ctx: Context): Promise<AccountRow> => {
		const row = await book.read({ account }, ctx);
		if (!row || row.place !== place || row.owner !== owner) throw invalid("args", "connections: no such account");
		return row;
	};
	/** One that isn't waiting for its owner. */
	const active = async (account: AccountId, ctx: Context): Promise<AccountRow> => {
		const row = await own(account, ctx);
		if (!row.claimed) throw invalid("args", "connections: whoever signed in has to do it again first");
		return row;
	};
	const thing = async (ctx: Context) => secretThing(place, await personalThing(ctx));
	const methods = {
		setRule: async ({ account, kind, rule }: { account: AccountId; kind: WorkingKind; rule: Rule }, ctx: Context) => {
			const { service } = await active(account, ctx);
			const known = builtIn(service);
			if (!known || !rulesFor(kind).includes(rule) || !kindsOf(known).includes(kind))
				throw invalid("args", "connections: this rule can't be set");
			await book.setRules({ account, rules: { [kind]: rule } }, ctx);
			return null;
		},
		setToolRule: async (args: { account: AccountId; tools: string[]; rule: Rule }, ctx: Context) => {
			await active(args.account, ctx);
			return accounts.setToolRule(args, ctx);
		},
		setStandard: async ({ account }: { account: AccountId }, ctx: Context) => {
			await active(account, ctx);
			await book.setStandard({ account }, ctx);
			return null;
		},
		search: ({ words }: { words: string }, ctx: Context) => search(words, ctx.abortSignal),
		look: ({ found, url }: { url: string; found?: Parameters<typeof lookAt>[1] }, ctx: Context) =>
			lookAt(url, found, ctx.abortSignal),
		add: (given: Added, ctx: Context) => book.add({ place, owner, by: person(), added: checked(given) }, ctx),
		reconnect: async ({ account }: { account: AccountId }, ctx: Context) => {
			await active(account, ctx);
			return accounts.reconnect({ account }, ctx);
		},
		startSignIn: async (
			{ account, method, service }: { service: ServiceId; account?: AccountId; method: SignInMethod },
			ctx: Context,
		) => {
			if (account !== undefined) {
				if ((await active(account, ctx)).service !== service) throw invalid("args", "connections: no such account");
			} else if (!builtIn(service)) throw invalid("args", "connections: add this service first");
			const wanted: Wanted = { service, person: person(), ...(account === undefined ? {} : { account }) };
			return (await ctx.get(CredentialSignIns, { person: person() })).start(
				{
					flow: CONNECT_FLOW,
					method,
					thing: await thing(ctx),
					target: { key: account ?? service, value: JSON.stringify(wanted) },
				},
				ctx,
			);
		},
		signIn: async ({ attempt }: { attempt: Parameters<typeof saveSignInCredential>[0]["attempt"] }, ctx: Context) => {
			const { metadata, token } = await saveSignInCredential(
				{ person: person(), attempt, flow: CONNECT_FLOW, thing: await thing(ctx), binding: "thing" },
				async (given) => {
					const { brought, credential, wanted } = given as unknown as SignedIn;
					const known = builtIn(wanted.service);
					const address =
						known && "access" in credential
							? await PROVIDERS[SERVICES[known].provider].account(known, credential.access, ctx.abortSignal)
							: "";
					// Without it nobody could tell two accounts apart.
					if (known && address === "") throw problem("noAddress");
					const client = brought && "client" in credential ? credential.client : undefined;
					return { value: credential, metadata: { address, client, wanted } };
				},
				ctx,
			);
			const { address, client, wanted } = metadata;
			const { service } = wanted;
			let kept: Awaited<ReturnType<typeof book.signedIn>>;
			try {
				if (wanted.person !== person()) throw invalid("args", "connections: no such sign-in");
				const at = { place, owner, by: person(), service, address, token };
				kept = await book.signedIn(wanted.account ? { ...at, account: wanted.account } : at, ctx);
			} catch (error) {
				await dropSecrets([{ place, token }], ctx);
				throw error;
			}
			await dropSecrets(kept.loose, ctx);
			const known = builtIn(service);
			if (known && client) await keepClient(SERVICES[known].provider, client, person(), ctx);
			await claim(kept.account, service, address, ctx);
			return kept.account;
		},
		disconnect: async ({ account }: { account: AccountId }, ctx: Context) => {
			await own(account, ctx);
			await dropSecrets(await book.remove({ account }, ctx), ctx);
			await (await ctx.get(Log, {})).forgetAccount({ account }, ctx);
			return null;
		},
	};
	const everyClient = self.liveQuery(book.clients.all, {}, { first: 1000 });
	const clients = (who: PersonId | ""): Watchable<ProviderId[]> =>
		self.derive([everyClient], ([{ rows }]) => [
			...new Set(rows.flatMap(({ person, provider }) => (person === "" || person === who ? [provider] : []))),
		]);
	return { accounts, book, clients, methods, own };
}

export const mustBePerson = (caller: PiRoamPrincipal | { readonly kind: string; readonly person?: PersonId }) => {
	if (caller.kind !== "person" || !("person" in caller) || !caller.person)
		throw forbidden("connections: only a person signs in");
	return caller.person;
};
export { PERSONAL };
