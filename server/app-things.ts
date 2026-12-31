// Which app each app thing stands for. The thing points there and knows nothing else.
import { eq, type FacetHost, method, obj, type PiRoamPrincipal, queries, query, str } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { AppKind, type AppKindId, AppRef } from "../contract.ts";
import { connectionsPlugin } from "../plugin.ts";
import { plain } from "./directory.ts";

const THING = { thing: str<AppKindId>() };
const REF = { id: str(), title: str(), host: str() };
const Rows = connectionsPlugin.table("apps", { version: 1, columns: { ...THING, ...REF }, key: ["thing"] });
const Refs = connectionsPlugin.local("app-refs", {
	version: 1,
	params: {},
	members: {
		rows: queries(obj({ ...THING, ...REF }), { one: obj(THING) }),
		put: method(obj({ ...THING, ref: AppRef })),
		drop: method(obj(THING)),
	},
});
const NONE: AppRef = { id: "-", title: "-", host: "" };

export function serveAppThings(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Refs, (_params, self) => {
		const rows = self.table(Rows);
		return {
			rows: self.queries(
				rows,
				{ map: (row) => row, reads: ["thing", "id", "title", "host"] },
				{
					one: ({ thing }: { thing: AppKindId }) =>
						query(Rows)
							.where((row) => eq(row.thing, thing))
							.orderBy((row) => row.thing),
				},
			),
			put: ({ ref, thing }, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, { thing, ...ref });
					return null;
				}, ctx),
			drop: ({ thing }, ctx) =>
				self.tx(async (tx) => {
					if (await tx.get(rows, { thing })) tx.delete(rows, { thing });
					return null;
				}, ctx),
		};
	});
	thingServer(host, AppKind, {
		implement: ({ self, thing }) => ({
			ref: () =>
				self.derive(
					[self.liveQuery(self.get(Refs, {}).rows.one, { thing }, { first: 1 })],
					([
						{
							rows: [row],
						},
					]) => (row ? { id: row.id, title: row.title, host: row.host } : NONE),
				),
		}),
		making: async ({ input, thing }, ctx) => {
			const ref = { ...input, title: plain(input.title, 80) || input.id };
			await (await ctx.get(Refs, {})).put({ thing, ref }, ctx);
		},
		deleted: async (thing, ctx) => {
			await (await ctx.get(Refs, {})).drop({ thing }, ctx);
		},
	});
}
