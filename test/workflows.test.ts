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
import { EXAMPLES } from "../plugins/connections/ready-files.ts";
import type { ConsentInput } from "../plugins/connections/requests.ts";
import { FLOW_TOOLS, misfit, shortened, startedIn } from "../plugins/connections/server/workflows.ts";
import { connectExecutor } from "./connect.ts";
import { type App, FakeExecutor } from "./fake-executor.ts";
import { FakeWeb } from "./fake-web.ts";
import { sessions } from "./session.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));
const CODE = "const digest = workflow({});";
const one = (content: string) => [{ path: "index.ts", content }];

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
		`return await tools.mcp__executor_${service.slice(-4)}__${/^(?:start|stop|schedule)$/.test(name) ? "workflow" : "app"}_${name}(${JSON.stringify({ account: "Executor", ...args })});`;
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
		const made = await does(call("save", { name: "Client digest", does: "Collects what is open", files: one(CODE) }));
		assert.match(made.card, /Collects what is open/);
		assert.match(made.card, /const digest = workflow/);
		assert.match(made.card, /Pi doesn't ask for the single steps/);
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
		const none = await does(call("save", { name: "Broken", does: "x", files: one(`${CODE} broken`) }));
		assert.match(none.told, /nothing was made.*broken is not defined/);
		assert.doesNotMatch(none.told, /Recovery/);
		assert.equal(executor.apps.length, 0);

		await does(call("save", { name: "Digest", does: "x", files: one(CODE) }));
		const app = executor.apps[0] as App;
		const change = { app: "digest", does: "x", files: one(`${CODE} broken`) };
		assert.match((await does(call("save", { ...change, revision: "c0" }))).told, /another version now/);
		assert.match((await does(call("save", { ...change, revision: "c1" }))).told, /version from before runs on/);
		assert.equal(app.runs![0]!.content, CODE);
		assert.equal(app.commits!.length, 1);
		await does(call("save", { ...change, revision: "c1", files: one(`${CODE} // two`) }));
		const code = app.runs!.find(({ path }) => path === "index.ts")!.content;
		assert.deepEqual([code, app.commits!.length], [`${CODE} // two`, 2]);
		assert.equal(app.runs!.length, 2, "its other files stay");
	});

	it("writes several files, and a change touches only the ones it names", async () => {
		const files = [...one(CODE), { path: "workflows/digest.ts", content: "one" }, { path: "old.ts", content: "old" }];
		const made = await does(call("save", { name: "Digest", does: "x", files }));
		assert.match(made.card, /workflows\/digest.ts/);
		assert.doesNotMatch(made.card, /stay as they are/);
		const now = () => Object.fromEntries(executor.apps[0]!.runs!.map(({ content, path }) => [path, content]));
		const change = { app: "digest", does: "x", revision: "c1" };
		const two = [{ path: "workflows/digest.ts", content: "two" }];
		const changed = await does(call("save", { ...change, files: two, removed: ["old.ts"] }));
		assert.match(changed.card, /stay as they are/);
		const { "package.json": _, ...own } = now();
		assert.deepEqual(own, { "index.ts": CODE, "workflows/digest.ts": "two" });

		const again = { ...change, revision: "c2" };
		for (const [more, said] of [
			[{ files: [{ path: "../x.ts", content: "x" }] }, /can't be written/],
			[{ files: [{ path: "package.json", content: "{}" }] }, /can't be written/],
			[{ files: [...two, ...two] }, /in there twice/],
			[{ files: two, removed: ["nothing.ts"] }, /no file/],
			[{ files: two, removed: ["index.ts"] }, /has to be an index.ts/],
		] as const)
			assert.match((await does(call("save", { ...again, ...more }))).told, said);
		assert.equal(executor.apps[0]!.commits!.length, 2);
	});

	it("keeps one that waits for an account, and says what is wrong with it once that is there", async () => {
		const files = one(`${CODE} defineProvider`);
		const made = await does(call("save", { name: "Digest", does: "x", files }));
		assert.match(made.told, /waits for an account.*connect_app/);
		const app = executor.apps[0]!;
		const change = { app: "digest", does: "x", revision: "c1", files: one(`${CODE} defineProvider // two`) };
		assert.match((await does(call("save", change))).told, /waits for an account/);
		assert.equal(app.commits!.length, 2);
		app.account = { id: "a", label: "ada", again: false };
		const loaded = await does(call("save", { ...change, revision: "c2" }));
		assert.match(loaded.told, /weekdays/);
	});

	it("asks for the account of an app it just wrote, and doesn't look for that app in the catalog", async () => {
		const files = one(`${CODE} defineProvider`);
		const code = `${call("save", { name: "Digest", does: "x", files }).replace("return ", "")}
return await tools.mcp__pi_connections__connect_app({ app: "Digest" });`;
		const session = await chat(owner, false, code);
		await says(owner, session);
		const first = await asked();
		web.slow = 100;
		const inputOf = (request: string) =>
			as(async (ctx) => {
				const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);
				return rows.find((row) => row.request === request)!.input as unknown as ConsentInput & { app?: string };
			});
		const { host: _host, lasting: _lasting, title: _title, ...yes } = await inputOf(first);
		await as(async (ctx) =>
			(await ctx.get(Request, { request: first as never })).answer!({ answer: { yes } as never }, ctx),
		);
		assert.equal((await inputOf(await asked(first))).app, "digest");
	});

	it("says what doesn't fit before anything starts, and deletes no app without workflows", async () => {
		executor.add("Linear", { account: { id: "a", label: "ada", again: false } });
		await does(call("save", { name: "Digest", does: "x", files: one(CODE) }));
		const start = await does(call("start", { app: "digest", workflow: "digest", input: {} }));
		assert.match(start.told, /client is missing/);
		assert.match((await does(call("delete", { app: "linear" }))).told, /has no workflows/);
		assert.equal(executor.apps.length, 2);
	});

	it("writes, changes and deletes an app that is only a page, and refuses a page that lacks a file", async () => {
		const page = (path: string, content: string) => ({ path: `page/${path}`, content });
		const save = (html: string, ...more: object[]) => ({
			...{ name: "Board", does: "A board" },
			files: [{ path: "index.ts", content: "export default 1" }, page("index.html", html), ...more],
		});
		const html = '<!doctype html><script src="board.js"></script>';
		assert.match((await does(call("save", save(html)))).told, /board\.js/);
		assert.equal(executor.apps.length, 0);
		await does(call("save", save(html, page("board.js", "1"))));
		const change = { app: "board", revision: "c1", does: "Shorter", files: [page("board.js", "2")] };
		await does(call("save", change));
		assert.equal(executor.apps[0]!.runs!.find(({ path }) => path === "page/board.js")?.content, "2");
		await does(call("delete", { app: "board" }));
		assert.equal(executor.apps.length, 0);
	});

	it("counts reading them as a reading of its own", async () => {
		const one = await as(async (ctx) => {
			const { connections } = await ctx.get(Mine, {});
			return (await until(connections, (all) => all[0]?.apps?.state === "read", within("the apps", ctx)))[0]!;
		});
		const { general, title, tools } = readingWith(one, "app_list")!;
		assert.deepEqual([general, title], [false, "Workflows"]);
		assert.deepEqual(
			tools.map(({ name }) => name),
			["app_list", "app_read"],
		);
		assert.deepEqual(
			readingWith(one, "search")!.tools.map(({ name }) => name),
			["search"],
		);
		assert.equal(readingWith(one, "app_save"), undefined);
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

it("shortens a long result so that it can still be read", () => {
	assert.deepEqual(shortened({ count: 2 }, 100), { result: '{"count":2}' });
	const rows = Array.from({ length: 200 }, (_, at) => ({ subject: `Mail ${at}`, text: "x".repeat(1000) }));
	const { cut, result } = shortened({ count: 200, rows }, 4000);
	assert.equal(cut, true);
	assert.ok(result.length <= 4000);
	const { count, rows: left } = JSON.parse(result);
	assert.equal(count, 200);
	assert.equal(left[0].subject, "Mail 0");
	assert.ok(left.length < 200);
	assert.equal(shortened("y".repeat(5000), 4000).result.length, 4000);
});

it("knows which workflows an app starts by itself", () => {
	const started = (content: string) => [...startedIn([{ path: "index.ts", content }])];
	assert.deepEqual([...startedIn(EXAMPLES.inbox!)], ["deliver"]);
	assert.deepEqual(started(`ctx.workflows.start({\n\tinput: { id },\n\tworkflow: 'a-b',\n});`), ["a-b"]);
	assert.deepEqual(started(`export const digest = workflow({ description: "workflow: x" }, run);`), []);
});
