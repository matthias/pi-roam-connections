// New Google Docs, Sheets and presentations on a real server, with a fake Google: only once a person switched it on and
// Google allowed it, and each one only after their yes to all of it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	Request,
	type RequestId,
	RequestInbox,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { Line } from "../plugins/connections/activity.ts";
import { type CallArgs, Calls, type ConnectionsId, ConnectionsKind } from "../plugins/connections/contract.ts";
import { forGoogle, NEW_FILE_TOOL } from "../plugins/connections/new-file.ts";
import type { ConsentInput } from "../plugins/connections/requests.ts";
import type { Rule } from "../plugins/connections/rules.ts";
import { connecting } from "./connect.ts";
import { FakeGoogle, text } from "./fake-google.ts";
import { sessions } from "./session.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const OFFER = { title: "Offer", kind: "document", text: "# Scope\n\n- Website" };
const creating = (args: object) =>
	`return await tools.mcp__google_drive__create_file(${JSON.stringify({ account: "me@example.com", ...args })});`;

describe("a new file for Google", () => {
	it("becomes a Google file of its kind, with what it starts with", () => {
		assert.deepEqual(forGoogle(OFFER), {
			title: "Offer",
			contentMimeType: "text/markdown",
			textContent: "# Scope\n\n- Website",
		});
		const rows = [
			["Item", "Price"],
			['Logo, "big"', 1200.5],
			["Line\nbreak", null],
			["Sum", "=SUM(B2:B3)"],
		];
		assert.deepEqual(forGoogle({ title: "Costs", kind: "spreadsheet", rows, folderId: "f" }), {
			title: "Costs",
			parentId: "f",
			contentMimeType: "text/csv",
			textContent: 'Item,Price\r\n"Logo, ""big""",1200.5\r\n"Line\nbreak",\r\nSum,=SUM(B2:B3)',
		});
		for (const [kind, more] of [
			["document", { text: "" }],
			["spreadsheet", { rows: [] }],
			["presentation", {}],
		] as const)
			assert.deepEqual(forGoogle({ title: "New", kind, ...more }), {
				title: "New",
				contentMimeType: `application/vnd.google-apps.${kind}`,
			});
	});
	it("takes nothing else", () => {
		for (const args of [
			{ kind: "document" },
			{ title: " ", kind: "document" },
			{ title: "A", kind: "form" },
			{ title: "A", kind: "presentation", text: "x" },
			{ title: "A", kind: "document", rows: [["x"]] },
			{ title: "A", kind: "spreadsheet", rows: ["x"] },
			{ title: "A", kind: "spreadsheet", rows: [[{}]] },
			{ title: "A", kind: "document", folderId: "" },
			{ title: "A", kind: "document", base64Content: "eA==" },
			{ title: "A", kind: "document", contentMimeType: "text/html" },
		])
			assert.throws(() => forGoogle(args), /Nothing was created/, JSON.stringify(args));
	});
});

describe("on a real server", () => {
	let google: FakeGoogle;
	let t: TestServer;
	let owner: PagePerson;
	let place: WorkspaceId;
	let thing: ConnectionsId;
	const { as, connect, edit, statusIs } = connecting(() => ({ google, owner, place, t, thing }));
	const { asked, reading, told } = sessions(() => ({ owner, place, t }));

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
	const account = async () => (await statusIs("drive", "connected")).account;
	const setRule = async (rule: Rule) => {
		const args = { account: await account(), kind: "write", rule } as const;
		await as(owner, async (ctx) => (await edit(ctx)).setRule(args, ctx));
	};
	const allow = async () => connect("drive", undefined, undefined, "send", { account: await account() });
	const ended = async (outcome: Line["outcome"]) =>
		(
			await as(owner, async (ctx) =>
				until((await edit(ctx)).activity, ([line]) => line?.outcome === outcome, within("the log", ctx)),
			)
		)[0]!;
	const cardOf = (request: RequestId) =>
		as(owner, async (ctx) => {
			const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);
			return rows.find((row) => row.request === request)!.input as unknown as ConsentInput;
		});
	const yes = async (request: RequestId) => {
		const card = await cardOf(request);
		await as(owner, async (ctx) =>
			(await ctx.get(Request, { request })).answer!({ answer: { yes: card } as never }, ctx),
		);
	};
	const created = () => google.calls.filter(({ name }) => name === "create_file");
	/** Another plugin's server code, by the same rules. */
	const call = async (args: Partial<CallArgs> = {}) => {
		const to = await account();
		return t.host.root(async (ctx) => {
			const calls = await ctx.get(Calls, { connections: thing });
			const by = { who: "wizard", id: "w1", session: "" } as const;
			const whole = { service: "drive", account: to, tool: "create_file", arguments: OFFER, ...args };
			return calls.call({ by, call: whole }, ctx);
		}, context);
	};

	it("is off until a person switched it on and Google allowed it", async () => {
		await connect("drive");
		assert.equal((await statusIs("drive", "connected")).rules.write, "never");
		assert.deepEqual(await call(), { kind: "refused", why: "rule" });
		await told(await reading(creating(OFFER)));
		await setRule("ask");
		await assert.rejects(call(), /has to allow new files at Google/);
		await ended("failed");
		await told(await reading(creating(OFFER)));
		assert.deepEqual(created(), []);

		assert.equal((await allow()).failure, undefined);
		assert.ok(google.authorized.at(-1)!.searchParams.get("scope")!.split(" ").includes(SCOPE));
		assert.equal((await call()).kind, "ask");
		assert.equal((await statusIs("drive", "connected")).rules.send, "never", "that is for mail alone");
		assert.deepEqual(created(), []);
	});

	it("stays off for agents when the person allowed Google only to save files themselves", async () => {
		await connect("drive");
		await allow();
		assert.equal((await statusIs("drive", "connected")).sends, true);
		await told(await reading(creating(OFFER)));
		assert.deepEqual(await call(), { kind: "refused", why: "rule" });
		assert.deepEqual(created(), []);
	});

	it("shows the person the whole file and its folder, then creates it once", async () => {
		await connect("drive");
		await allow();
		await setRule("ask");
		await assert.rejects(setRule("allow"), /can't be set/);
		google.known.set("get_file_metadata", text(JSON.stringify({ id: "f1", title: "Clients" })));
		google.answers = [text(JSON.stringify({ id: "d1", viewUrl: "https://docs.google.com/document/d/d1/edit" }))];
		const session = await reading(creating({ ...OFFER, folderId: "f1" }));
		const request = await asked();
		assert.deepEqual(created(), [], "waits for the person");
		const { arguments: args, card } = await cardOf(request);
		assert.deepEqual(args, { ...OFFER, folderId: "f1" });
		assert.deepEqual(card?.heading, { en: "Create a file", de: "Datei anlegen" });
		assert.deepEqual(
			card?.facts?.map(({ en }) => en),
			["Goes into the folder: Clients", "Whoever can open this folder can open the file too."],
		);
		await yes(request);
		assert.match(await told(session), /document\/d\/d1/);
		assert.deepEqual(created(), [{ name: "create_file", arguments: forGoogle({ ...OFFER, folderId: "f1" }) }]);
		const line = await ended("done");
		assert.deepEqual([line.kind, line.tool, line.rule], ["write", "create_file", "ask"]);
	});

	it("creates nothing after a no, and nothing a second time when nobody knows how it ended", async () => {
		await connect("drive");
		await allow();
		await setRule("ask");
		const first = await reading(creating(OFFER));
		const request = await asked();
		await as(owner, async (ctx) => (await ctx.get(Request, { request })).decline!({}, ctx));
		assert.match(await told(first), /said no/);
		assert.deepEqual(created(), []);

		google.breaks = "line";
		const second = await reading(creating(OFFER));
		await yes(await asked(request));
		assert.match(await told(second), /isn't clear whether this was done/);
		await ended("unclear");
		assert.equal(created().length, 1);
	});

	it("asks nobody for a file Pi can't show", async () => {
		await connect("drive");
		await allow();
		await setRule("ask");
		await assert.rejects(call({ arguments: { ...OFFER, contentMimeType: "text/html" } }), /Nothing was created/);
		assert.deepEqual(created(), []);
	});

	it("gives agents Pi's own fields, not Google's", () => {
		assert.deepEqual(Object.keys(NEW_FILE_TOOL.schema.properties as object), [
			"title",
			"kind",
			"text",
			"rows",
			"folderId",
		]);
	});
});
