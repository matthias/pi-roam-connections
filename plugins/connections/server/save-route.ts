// Saving a file to the person's own Google Drive, for the page of any plugin: Connections is installed where the first
// address answers. It takes the signed-in person's own request, so no agent gets here, and only accounts that are theirs.
//   GET  /x/wizards.connections/drive            {accounts: [{account, name, state}]}
//   POST /x/wizards.connections/drive/<account>?name=<file name>   the file itself, its type in Content-Type
//     `&as=google`: a Word, Excel or PowerPoint file becomes a Google Doc, Sheet or Slides; any other answers 400.
//     {state: "saved", name, url} | {state: "allow" | "again" | "unclear"} | {state: "failed", says}
// `allow`: the person hasn't let Pi save there yet, `again`: they have to sign in again. Both are done on the service's
// page in their settings (section `connections`, then `service/drive`). Without an account, `connect/drive/save` connects one and asks for both at once.
import { type Ctx, contribute, type FacetHost, type PiRoamPrincipal, until } from "@earendil-works/pi-roam/v1";
import { Http, type HttpRequest, type HttpResponse } from "@earendil-works/pi-roam/v1/server";
import type { AccountId } from "../activity.ts";
import type { Connection } from "../contract.ts";
import { connectionsPlugin } from "../plugin.ts";
import { Accounts } from "./account.ts";
import { PERSONAL } from "./book.ts";
import { googleType } from "./drive-save.ts";

/** The largest file it takes. */
const MOST_BYTES = 200 * 1024 * 1024;
/** How long the first address waits for accounts Pi is still reaching. */
const WAIT_MS = 5000;
const DRIVE = connectionsPlugin.route("drive");

const stateOf = ({ sends, status }: Connection) =>
	status === "connected"
		? sends
			? "ready"
			: "allow"
		: status === "again" || status === "unclaimed"
			? "again"
			: status === "failed"
				? "failed"
				: "connecting";

const personOf = (ctx: Ctx) => {
	// Pi signs requests in as its principals only.
	const principal = ctx.principal as PiRoamPrincipal | undefined;
	return principal?.kind === "person" ? principal.person : undefined;
};
const json = (value: object): HttpResponse => ({
	kind: "json",
	value: value as never,
	headers: { "Cache-Control": "no-store" },
});

async function accounts(_request: HttpRequest, ctx: Ctx): Promise<HttpResponse> {
	const person = personOf(ctx);
	if (person === undefined) return { kind: "error", status: 403 };
	const { connections } = await ctx.get(Accounts, { place: PERSONAL });
	const own = (all: readonly Connection[]) =>
		all.filter(({ owner, service }) => owner === person && service === "drive");
	const settled = (all: readonly Connection[]) => own(all).every((one) => stateOf(one) !== "connecting");
	const limit = AbortSignal.timeout(WAIT_MS);
	const signal = ctx.abortSignal ? AbortSignal.any([ctx.abortSignal, limit]) : limit;
	const all = await until(connections, settled, { ...ctx, abortSignal: signal } as Ctx).catch(() => connections.value);
	return json({
		accounts: own(all)
			.sort((a, b) => Number(b.standard) - Number(a.standard))
			.map((one) => ({ account: one.account, name: one.name, state: stateOf(one) })),
	});
}

const MIME = /^[\w.+-]+\/[\w.+-]+$/;
/** What the file is called there: one line, no path. */
const nameIn = (said: string) =>
	said
		.replace(/[\p{Cc}/\\]+/gu, " ")
		.trim()
		.slice(0, 200);

async function save(request: HttpRequest, ctx: Ctx): Promise<HttpResponse> {
	const person = personOf(ctx);
	if (person === undefined) return { kind: "error", status: 403 };
	const name = nameIn(request.query.get("name") ?? "");
	if (name === "") return { kind: "error", status: 400 };
	const said = (request.headers.get("content-type") ?? "").split(";")[0]!.trim();
	const mime = MIME.test(said) ? said : "application/octet-stream";
	const google = request.query.get("as") === "google";
	const as = google ? googleType(mime) : undefined;
	if (google && as === undefined) return { kind: "error", status: 400 };
	const chunks: Uint8Array[] = [];
	for await (const chunk of request.body(MOST_BYTES)) chunks.push(chunk);
	const bytes = new Uint8Array(Buffer.concat(chunks));
	// Google's own files carry no ending.
	const file = as ? { name: name.replace(/(?<=.)\.(docx|xlsx|pptx)$/i, ""), mime, bytes, as } : { name, mime, bytes };
	const account = request.params.account as AccountId;
	return json(await (await ctx.get(Accounts, { place: PERSONAL })).saveFile({ person, account, file }, ctx));
}

export function serveSaveRoute(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, connectionsPlugin.id("drive"), (self) => {
		self.contribute(Http, { routes: { [`GET ${DRIVE}`]: accounts, [`POST ${DRIVE}/:account`]: save } });
	});
}
