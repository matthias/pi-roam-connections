// Workflows at Executor through a session's own agent: each under the rules and cards of the account, and nothing half
// done when a new version doesn't work.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	Request,
	RequestInbox,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { Mine } from "../plugins/connections/contract.ts";
import { FLOW_TOOL_NAMES } from "../plugins/connections/flows.ts";
import { readingWith } from "../plugins/connections/lasting.ts";
import type { ConsentInput } from "../plugins/connections/requests.ts";
import { FLOW_TOOLS, misfit } from "../plugins/connections/server/workflows.ts";
import { connectExecutor } from "./connect.ts";
import { type App, FakeExecutor } from "./fake-executor.ts";
import { FakeWeb } from "./fake-web.ts";
import { sessions } from "./session.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));
const CODE = "const digest = workflow({});";

describe("workflows at Executor", () => {
	let web: FakeWeb;
	let executor: FakeExecutor;
	let t: TestServer;
	let owner: PagePerson;
	let place: WorkspaceId;
	let service: string;
	const as = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
		(await t.client(owner, context)).root(fn, context);
	const { asked, chat, says, told } = sessions(() => ({ owner, place, t }));
	const call = (name: string, args: object) =>
		`return await tools.mcp__executor_${service.slice(-4)}__workflow_${name}(${JSON.stringify({ account: "Executor", ...args })});`;
	/** What the agent is told after the person's yes to the card, and what the card said. */
	const answered: string[] = [];
	const does = async (code: string) => {
		const session = await chat(owner, false, code);
		await says(owner, session);
		const request = await asked(...answered);
		answered.push(request);
		const card = await as(async (ctx) => {
			const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);
			const input = rows.find((row) => row.request === request)!.input as ConsentInput;
			const { host: _host, lasting: _lasting, title: _title, ...yes } = input;
			await (await ctx.get(Request, { request })).answer!({ answer: { yes } as never }, ctx);
			return JSON.stringify(input);
		});
		return { card, told: await told(session) };
	};

	beforeEach(async () => {
		web = new FakeWeb();
		await web.install();
		executor = new FakeExecutor(web);
		t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
		owner = await machineOwner(t, context);
		place = await t.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
		service = (await as(connectExecutor)).service;
	});
	afterEach(async () => {
		try {
			await t?.close(context);
		} finally {
			web.uninstall();
		}
	});

	it("writes one after a yes to all of its code, and starts, switches and deletes it the same way", async () => {
		const made = await does(call("save", { name: "Client digest", does: "Collects what is open", code: CODE }));
		assert.match(made.card, /Collects what is open/);
		assert.match(made.card, /const digest = workflow/);
		assert.match(made.card, /Pi doesn't ask for its single steps/);
		assert.match(made.told, /client-digest/);
		const app = executor.apps[0]!;
		assert.deepEqual(JSON.parse(app.runs![1]!.content).dependencies, { apps: "0.0.1-beta.167" });
		assert.equal(app.on, undefined, "its schedule is off");

		await does(call("start", { app: "client-digest", workflow: "digest", input: { client: "Miller" } }));
		assert.equal(app.workflowRuns!.length, 1);
		await does(call("schedule", { app: "client-digest", schedule: "weekdays", on: true }));
		assert.equal(app.on, true);
		await does(call("stop", { app: "client-digest", run: app.workflowRuns![0]!.id }));
		assert.equal(app.workflowRuns![0]!.status, "terminated");
		const gone = await does(call("delete", { app: "client-digest" }));
		assert.match(gone.card, /This can't be undone/);
		assert.deepEqual(executor.apps, []);
	});

	it("leaves everything as it was when the code doesn't load", async () => {
		const none = await does(call("save", { name: "Broken", does: "x", code: `${CODE} broken` }));
		assert.match(none.told, /nothing was made.*broken is not defined/);
		assert.doesNotMatch(none.told, /Recovery/);
		assert.equal(executor.apps.length, 0);

		await does(call("save", { name: "Digest", does: "x", code: CODE }));
		const app = executor.apps[0] as App;
		const change = { app: "digest", does: "x", code: `${CODE} broken` };
		assert.match((await does(call("save", { ...change, revision: "c0" }))).told, /another version now/);
		assert.match((await does(call("save", { ...change, revision: "c1" }))).told, /version from before runs on/);
		assert.equal(app.runs![0]!.content, CODE);
		assert.equal(app.commits!.length, 1);
		await does(call("save", { ...change, revision: "c1", code: `${CODE} // two` }));
		const code = app.runs!.find(({ path }) => path === "index.ts")!.content;
		assert.deepEqual([code, app.commits!.length], [`${CODE} // two`, 2]);
		assert.equal(app.runs!.length, 2, "its other files stay");
	});

	it("says what doesn't fit before anything starts, and deletes no app without workflows", async () => {
		executor.add("Linear", { account: { id: "a", label: "ada", again: false } });
		await does(call("save", { name: "Digest", does: "x", code: CODE }));
		const start = await does(call("start", { app: "digest", workflow: "digest", input: {} }));
		assert.match(start.told, /client is missing/);
		assert.match((await does(call("delete", { app: "linear" }))).told, /has no workflows/);
		assert.equal(executor.apps.length, 2);
	});

	it("counts reading them as a reading of its own", async () => {
		const one = await as(async (ctx) => {
			const { connections } = await ctx.get(Mine, {});
			return (await until(connections, (all) => all[0]?.apps?.state === "read", within("the apps", ctx)))[0]!;
		});
		const { general, title, tools } = readingWith(one, "workflow_list")!;
		assert.deepEqual([general, title], [false, "Workflows"]);
		assert.deepEqual(
			tools.map(({ name }) => name),
			["workflow_list", "workflow_read"],
		);
		assert.deepEqual(
			readingWith(one, "search")!.tools.map(({ name }) => name),
			["search"],
		);
		assert.equal(readingWith(one, "workflow_save"), undefined);
	});
});

it("knows its own tools by name, and which input doesn't fit", () => {
	assert.deepEqual(
		FLOW_TOOLS.tools.map(({ name }) => name),
		[...FLOW_TOOL_NAMES],
	);
	const schema = {
		type: "object",
		properties: { client: { type: "string" }, many: { type: "integer" }, tags: { type: "array" } },
		required: ["client"],
	};
	assert.equal(misfit(schema, { client: "Miller", many: 3, tags: [], more: true }), "");
	assert.equal(misfit(schema, {}), "client is missing");
	assert.equal(misfit(schema, { client: 1 }), "client has to be a string");
	assert.equal(misfit(schema, { client: "a", many: 1.5 }), "many has to be an integer");
	assert.equal(misfit(schema, "text"), "The input has to be an object");
});
