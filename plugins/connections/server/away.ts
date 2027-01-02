// What people see of accounts beside the accounts themselves: who signed in and whether they can still open the place,
// and the day an agent last used each.
import {
	arr,
	type FacetHost,
	PersonId,
	type PiRoamPrincipal,
	str,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerKey, Gives } from "@earendil-works/pi-roam/v1/server";
import { type AccountId, dayOf, isUse, type Line } from "../activity.ts";
import { type Connection, type ConnectionsId, ConnectionsKind } from "../contract.ts";
import { connectionsPlugin } from "../plugin.ts";
import { Accounts } from "./account.ts";

/** Who signed in to an account of the place and can't open its connections now. */
export const Away = connectionsPlugin.local("away", {
	version: 1,
	params: { thing: str<ConnectionsId>(), workspace: str<WorkspaceId>() },
	members: { persons: arr(PersonId) },
});

export function serveAway(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Away, ({ thing, workspace }, self) => {
		const { connections } = self.get(Accounts, { place: thing });
		const persons = self.writable<readonly PersonId[]>([]);
		const set = (person: PersonId, away: boolean) => {
			if (persons.value.includes(person) === away) return;
			persons.set(away ? [...persons.value, person] : persons.value.filter((one) => one !== person));
		};
		self.onLive(async (ctx) => {
			const watched = new Map<PersonId, AbortController>();
			const watch = async (person: PersonId, { signal }: AbortController) => {
				const mine = { ...ctx, abortSignal: ctx.abortSignal ? AbortSignal.any([ctx.abortSignal, signal]) : signal };
				const key = callerKey({ kind: "person", person, name: "" });
				const { answers } = await ctx.get(Gives, { workspace, callerKey: key });
				await until(
					answers,
					(now) => {
						if (!signal.aborted) set(person, now[thing]?.kind !== ConnectionsKind.name);
						return false;
					},
					mine,
				);
			};
			await until(
				connections,
				(all) => {
					const now = new Set(all.flatMap(({ by }) => (by === "" ? [] : [by])));
					for (const [person, controller] of watched)
						if (!now.has(person)) {
							controller.abort();
							watched.delete(person);
							set(person, false);
						}
					for (const person of now)
						if (!watched.has(person)) {
							const controller = new AbortController();
							watched.set(person, controller);
							// It ends with this, or once nobody needs it.
							watch(person, controller).catch(() => undefined);
						}
					return false;
				},
				ctx,
			);
		});
		return { persons: self.derive([persons], ([now]) => [...now]) };
	});
}

/** Says of each account on which day it was last used. `lines`: the newest first. Only the day: who, where and what is for its Editors. */
export function withUse(all: readonly Connection[], lines: readonly Line[]): Connection[] {
	const last = new Map<AccountId | "", number>();
	for (const { account, at, outcome } of lines) if (isUse(outcome) && !last.has(account)) last.set(account, at);
	return all.map((one) => {
		const at = last.get(one.account);
		return at === undefined ? one : { ...one, used: dayOf(at) };
	});
}

/** Names whoever signed in, and marks the accounts that go on with the sign-in of someone who is gone from here. */
export const withSigner = (
	all: readonly Connection[],
	persons: readonly PersonId[],
	names: readonly { readonly person: PersonId; readonly name: string }[],
): Connection[] =>
	all.map((one) => {
		const signer = names.find(({ person }) => person === one.by)?.name;
		// Nobody's name on a sign-in that works: they were removed by a version that let it go on.
		const gone = one.by === "" ? one.added?.signIn !== "none" : persons.includes(one.by);
		const away = gone && one.status !== "paused" && one.status !== "unclaimed";
		return { ...one, ...(signer ? { signer } : {}), ...(away ? { away } : {}) };
	});
