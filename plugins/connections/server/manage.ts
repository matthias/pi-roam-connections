// What a person does with accounts: the same for their own and for those shared with a place.
import {
	type Ctx,
	forbidden,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
	type Self,
	type Watchable,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import type { AccountId } from "../activity.ts";
import { type Added, hostOf, isKeyHeader } from "../added.ts";
import type { Client } from "../client.ts";
import type { SignInMethod } from "../contract.ts";
import { type Rule, rulesFor, type WorkingKind } from "../rules.ts";
import { builtIn, kindsOf, type ProviderId, type ServiceId } from "../services.ts";
import { Accounts } from "./account.ts";
import { idOf, lookAt } from "./added.ts";
import { type AccountRow, Book, PERSONAL, type PlaceId } from "./book.ts";
import { isBuiltIn, plain, search } from "./directory.ts";
import { Log } from "./log.ts";
import { publicUrl } from "./net.ts";
import { dropSecrets, personalThing } from "./secret.ts";
import { problem, SignIns } from "./sign-ins.ts";

type Context = Ctx<PiRoamPrincipal>;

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

/** `place` and `owner` say which accounts these are, `person` who acts: nothing here reaches another's. */
export function managing(
	self: Pick<Self<PiRoamPrincipal>, "get" | "derive" | "liveQuery">,
	{
		owner,
		person,
		place,
		workspace,
	}: { place: PlaceId; workspace: WorkspaceId | ""; owner: PersonId | ""; person: () => PersonId },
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
	const signIns = (ctx: Context) => ctx.get(SignIns, { person: person() });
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
		add: async (given: Added, ctx: Context) => {
			const added = checked(given);
			if (added.signIn !== "none") throw invalid("args", "connections: this one needs a sign-in");
			const account = await book.add({ place, owner, by: person(), added }, ctx);
			await (await signIns(ctx)).opened({ place, workspace, service: added.service, account }, ctx);
			return account;
		},
		reconnect: async ({ account }: { account: AccountId }, ctx: Context) => {
			await active(account, ctx);
			return accounts.reconnect({ account }, ctx);
		},
		startSignIn: async (
			{
				account,
				added,
				another,
				method,
				service,
			}: { service: ServiceId; account?: AccountId; added?: Added; another?: boolean; method: SignInMethod },
			ctx: Context,
		) => {
			const at = { place, workspace, owner, method };
			if (account !== undefined) {
				if ((await active(account, ctx)).service !== service) throw invalid("args", "connections: no such account");
				return (await signIns(ctx)).start({ ...at, service, account }, ctx);
			}
			if (builtIn(service)) return (await signIns(ctx)).start({ ...at, service }, ctx);
			if (!added) throw invalid("args", "connections: add this service first");
			const known = checked(added);
			const there = (await book.accounts.ofPlace.page({ place }, 1000, ctx)).items;
			if (!another && there.some((one) => one.claimed && one.owner === owner && one.service === known.service))
				throw problem("alreadyThere");
			return (await signIns(ctx)).start({ ...at, service: known.service, added: known }, ctx);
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
