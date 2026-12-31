// What a person allowed for one chat: which reading tools of an account, each as it was then. It goes with the chat, with
// the account, and when somebody sets another rule for the tool.
import {
	arr,
	eq,
	type FacetHost,
	json,
	map,
	method,
	obj,
	type PiRoamPrincipal,
	query,
	str,
} from "@earendil-works/pi-roam/v1";
import { AccountId } from "../activity.ts";
import { connectionsPlugin } from "../plugin.ts";

const Marks = map(str());

export const Granted = connectionsPlugin.local("granted", {
	version: 1,
	params: {},
	members: {
		/** Each allowed tool's mark. */
		read: method(obj({ session: str(), account: AccountId }), Marks),
		allow: method(obj({ session: str(), account: AccountId, marks: Marks })),
		/** Takes it back in every chat: for the tools named. */
		forget: method(obj({ account: AccountId, tools: arr(str()) })),
		forgetAccount: method(obj({ account: AccountId })),
		forgetSession: method(obj({ session: str() })),
	},
});
const GrantedTable = connectionsPlugin.table("granted", {
	version: 1,
	columns: { session: str(), account: AccountId, marks: json(Marks, { version: 1 }) },
	key: ["session", "account"],
	indexes: { by_account: ["account", "session"] },
});
const MOST_CHATS = 200;

export function serveGranted(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Granted, (_params, self) => {
		const granted = self.table(GrantedTable);
		return {
			read: (key, ctx) => self.tx(async (tx) => (await tx.get(granted, key))?.marks ?? {}, ctx),
			allow: ({ account, marks, session }, ctx) =>
				self.tx(async (tx) => {
					const before = await tx.get(granted, { session, account });
					tx.put(granted, { session, account, marks: { ...before?.marks, ...marks } });
					return null;
				}, ctx),
			forget: ({ account, tools }, ctx) =>
				self.tx(async (tx) => {
					const from = query(GrantedTable)
						.where((row) => eq(row.account, account))
						.orderBy((row) => row.session);
					for (
						let page = await tx.page(granted, from, MOST_CHATS);
						;
						page = await tx.page(granted, from, MOST_CHATS, { after: page.next })
					) {
						for (const row of page.items) {
							const marks = Object.fromEntries(
								Object.entries(row.marks).filter(([name]) => !tools.includes(name)),
							);
							tx.put(granted, { ...row, marks });
						}
						if (page.next === undefined) return null;
					}
				}, ctx),
			forgetAccount: ({ account }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(granted, (row) => eq(row.account, account));
					return null;
				}, ctx),
			forgetSession: ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(granted, (row) => eq(row.session, session));
					return null;
				}, ctx),
		};
	});
}
