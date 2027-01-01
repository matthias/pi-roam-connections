// Saving a file to Google Drive on a real server, with a fake Google: only the person's own request, to their own
// account, once they allowed it at Google.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import {
	owner as machineOwner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { type ConnectionsId, ConnectionsKind, Mine } from "../plugins/connections/contract.ts";
import { connecting } from "./connect.ts";
import { FakeGoogle } from "./fake-google.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const DECK = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

let google: FakeGoogle;
let t: TestServer;
let owner: PagePerson;
let place: WorkspaceId;
let thing: ConnectionsId;
const { as, connect } = connecting(() => ({ google, owner, place, t, thing }));

beforeEach(async () => {
	google = new FakeGoogle();
	google.install();
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
	await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		place = await things.pi({}, ctx);
		const by = { kind: "person", person: owner.person } as const;
		thing = (await makeThing(things, ConnectionsKind, { workspace: place, name: "Google", input: {}, by }, ctx))
			.thing;
	}, context);
});
afterEach(async () => {
	try {
		await t?.close(context);
	} finally {
		google.uninstall();
	}
});

/** What `who`'s page gets, signed in as their browser is. */
async function ask(who: PagePerson | undefined, path = "", init: RequestInit = {}) {
	const headers = new Headers(init.headers);
	if (who) {
		const { token } = await t.host.root(
			async (ctx) =>
				(await ctx.get(SignIns, {})).issue(
					{ person: who.person, name: "x", provider: "test", subject: who.person, label: "Test", kind: "browser" },
					ctx,
				),
			context,
		);
		headers.set("authorization", `Bearer ${token}`);
	}
	return fetch(`http://127.0.0.1:${t.port}/x/wizards.connections/drive${path}`, { ...init, headers });
}
const listed = async (who = owner) =>
	((await (await ask(who)).json()) as { accounts: { account: string; name: string; state: string }[] }).accounts;
const save = async (account: string, who: PagePerson | undefined = owner, name = "Offer/2027.pptx", more = {}) => {
	const path = `/${account}?${new URLSearchParams({ name, ...more })}`;
	return ask(who, path, { method: "POST", headers: { "content-type": DECK }, body: new Uint8Array([80, 75, 3, 4]) });
};
const mine = () =>
	as(owner, async (ctx) => {
		const held = await ctx.get(Mine, {});
		const all = await until(held.connections, ([one]) => one?.status === "connected", within("Drive", ctx));
		return all[0]!;
	});
const newest = (outcome: string) =>
	as(owner, async (ctx) =>
		until((await ctx.get(Mine, {})).activity, ([line]) => line?.outcome === outcome, within("the log", ctx)),
	);
const scopes = () => google.authorized.at(-1)!.searchParams.get("scope")!.split(" ");

describe("saving a file to Google Drive", () => {
	it("needs the person's yes at Google, asked for only then, and keeps it", async () => {
		assert.deepEqual(await listed(), []);
		await connect("drive", undefined, undefined, "page", { mine: true });
		const { account } = await mine();
		assert.ok(!scopes().includes(SCOPE), "reading doesn't ask for it");
		assert.deepEqual(await listed(), [{ account, name: "me@example.com", state: "allow" }]);
		assert.deepEqual(await (await save(account)).json(), { state: "allow" });
		assert.equal(google.saved.length, 0);

		google.grant = scopes().join(" ");
		const on = { mine: true, account } as const;
		assert.match((await connect("drive", undefined, undefined, "send", on)).failure ?? "", /untickedSave/);
		google.grant = undefined;
		assert.equal((await connect("drive", undefined, undefined, "send", on)).failure, undefined);
		await mine();
		assert.equal((await listed())[0]!.state, "ready");

		assert.deepEqual(await (await save(account)).json(), {
			state: "saved",
			name: "Offer 2027.pptx",
			url: "https://drive.google.com/file/d/file-1/view?usp=drivesdk",
		});
		const [file] = google.saved;
		assert.deepEqual([file!.name, file!.mime, file!.by], ["Offer 2027.pptx", DECK, "me@example.com"]);
		assert.equal(file!.as, DECK, "it stays a PowerPoint file");
		assert.deepEqual([...file!.bytes], [80, 75, 3, 4]);

		assert.equal(
			((await (await save(account, owner, "Offer.pptx", { as: "google" })).json()) as { name: string }).name,
			"Offer",
		);
		const slides = google.saved[1]!;
		assert.deepEqual([slides.mime, slides.as], [DECK, "application/vnd.google-apps.presentation"]);
		const picture = { method: "POST", headers: { "content-type": "image/png" }, body: new Uint8Array([1]) };
		assert.equal((await ask(owner, `/${account}?name=a.png&as=google`, picture)).status, 400);
		assert.equal(google.saved.length, 2);
		const [line] = await newest("done");
		assert.deepEqual([line!.who, line!.tool, line!.kind, line!.account], ["person", "save_file", "write", account]);

		await connect("drive", undefined, undefined, "page", on);
		assert.ok(scopes().includes(SCOPE), "connecting anew keeps it");
	});

	it("is asked for with the first sign-in where the person came to save, and can be left out", async () => {
		await connect("drive", undefined, undefined, "page", { mine: true, more: true });
		await mine();
		assert.ok(scopes().includes(SCOPE));
		assert.equal((await listed())[0]!.state, "ready");
	});

	it("is for the signed-in owner of the account alone", async () => {
		await connect("drive", undefined, undefined, "page", { mine: true });
		const { account } = await mine();
		await connect("drive", undefined, undefined, "send", { mine: true, account });
		await mine();
		const other = await person(t, { name: "Kim", in: [place], role: "admin" }, context);
		assert.deepEqual(await listed(other), []);
		assert.ok((await save(account, other)).status >= 400);
		assert.equal((await ask(undefined)).status, 401);
		assert.equal((await ask(undefined, `/${account}?name=x`, { method: "POST", body: "x" })).status, 401);
		assert.equal((await save(account, owner, " / ")).status, 400);
		assert.equal(google.saved.length, 0);
	});

	it("says what Google said, and when nobody knows whether the file is there", async () => {
		await connect("drive", undefined, undefined, "page", { mine: true });
		const { account } = await mine();
		await connect("drive", undefined, undefined, "send", { mine: true, account });
		await mine();
		google.saving = "refused";
		assert.deepEqual(await (await save(account)).json(), {
			state: "failed",
			says: "The user's Drive storage quota has been exceeded.",
		});
		await newest("failed");
		google.saving = "breaks";
		assert.deepEqual(await (await save(account)).json(), { state: "unclear" });
		await newest("unclear");
		assert.equal(google.saved.length, 0);
	});
});
