// The apps behind an account at Executor on a real server: a person adds one and signs in to it from Pi, an agent asks
// for one and goes on by itself, and one as a thing in a place gives nobody more than they had.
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
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { inputMentions } from "@earendil-works/pi-roam/v1/harness";
import { mentionPart, thingMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner as machineOwner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { findApp } from "../plugins/connections/apps.ts";
import {
	Accounts,
	AppKind,
	type AppKindId,
	type ConnectionsId,
	ConnectionsKind,
	Mine,
} from "../plugins/connections/contract.ts";
import { AppRequest } from "../plugins/connections/requests.ts";
import { connectExecutor } from "./connect.ts";
import { FakeExecutor } from "./fake-executor.ts";
import { FakeWeb } from "./fake-web.ts";
import { sessions } from "./session.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));
const ASK = `return await tools.mcp__pi_connections__connect_app({ app: "Linear" });`;

describe("the apps at Executor", () => {
	let web: FakeWeb;
	let executor: FakeExecutor;
	let t: TestServer;
	let owner: PagePerson;
	let ada: PagePerson;
	let place: WorkspaceId;
	let thing: ConnectionsId;
	const as = async <T>(who: PagePerson, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
		(await t.client(who, context)).root(fn, context);
	const { askedOf, chat, entriesOf, says, told } = sessions(() => ({ owner, place, t }));
	const appsOf = (who: PagePerson) =>
		as(who, async (ctx) => {
			const { connections } = await ctx.get(Mine, {});
			const all = await until(connections, (now) => now[0]?.apps?.state === "read", within("the apps there", ctx));
			return all.flatMap(({ apps }) => apps?.all ?? []);
		});

	beforeEach(async () => {
		web = new FakeWeb();
		await web.install();
		executor = new FakeExecutor(web);
		t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
		owner = await machineOwner(t, context);
		await t.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			place = await things.pi({}, ctx);
			const by = { kind: "person", person: owner.person } as const;
			thing = (await makeThing(things, ConnectionsKind, { workspace: place, name: "Shared", input: {}, by }, ctx))
				.thing;
		}, context);
		ada = await person(t, { name: "Ada", in: [place], role: "editor" }, context);
	});
	afterEach(async () => {
		try {
			await t?.close(context);
		} finally {
			web.uninstall();
		}
	});

	it("adds an app of the catalog and signs in to it, each on a press", async () => {
		const { account } = await as(ada, connectExecutor);
		assert.ok(!executor.asked.some((path) => /install|onnect|catalog/.test(path)), "nothing by itself");
		await as(ada, async (ctx) => {
			const mine = await ctx.get(Mine, {});
			const found = await mine.findApps({ account, words: "linear" }, ctx);
			assert.deepEqual(found[0], { id: "linear", title: "Linear", about: "Issues, projects and cycles" });
			assert.equal(found.length, 2);
			assert.equal(await mine.addApp({ account, entry: "linear", name: "Linear" }, ctx), "linear");
		});
		const [app] = await appsOf(ada);
		assert.deepEqual([app!.title, app!.accounts, app!.needs, app!.tools], ["Linear", [], ["linear"], []]);
		await as(ada, async (ctx) => {
			const mine = await ctx.get(Mine, {});
			const { id, url } = await mine.signInApp({ account, app: "linear", for: "linear" }, ctx);
			assert.match(url, /^https:\/\/app\.executor\.sh\/org\/ada\/connections\//);
			assert.equal(await mine.appSignedIn({ account, id }, ctx), "waiting");
			executor.finish();
			assert.equal(await mine.appSignedIn({ account, id }, ctx), "done");
		});
		const [ready] = await appsOf(ada);
		assert.deepEqual([ready!.needs, ready!.tools], [[], ["linear_list", "linear_create"]]);
		assert.deepEqual(
			ready!.accounts!.map(({ again, name }) => [name, again]),
			[["ada@example.com", false]],
		);
	});

	it("says which team it is for where Executor wants to know", async () => {
		executor.add("Notion", { account: { id: "a", label: "ada@example.com", again: false } });
		const { account } = await as(ada, connectExecutor);
		assert.equal((await appsOf(ada))[0]!.accounts!.length, 1);
		await as(ada, async (ctx) => (await ctx.get(Mine, {})).addApp({ account, entry: "linear", name: "Linear" }, ctx));
		assert.deepEqual(
			(await appsOf(ada)).map(({ title }) => title),
			["Linear", "Notion"],
		);
	});

	it("signs in again to the same account, and for everybody where the app wants that", async () => {
		const gone = { id: "acc_9", label: "ada@example.com", again: true };
		executor.add("Notion", { account: gone, scope: "app" });
		const { account } = await as(ada, connectExecutor);
		await as(ada, async (ctx) => {
			const mine = await ctx.get(Mine, {});
			const { id } = await mine.signInApp({ account, app: "notion", for: "notion", again: "acc_9" }, ctx);
			executor.finish();
			assert.equal(await mine.appSignedIn({ account, id }, ctx), "done");
		});
		assert.ok(executor.asked.includes("appAccounts.appConnect"));
		assert.equal((await appsOf(ada))[0]!.accounts![0]!.again, false);
	});

	it("opens no page but Executor's own, and says what Executor says", async () => {
		executor.add("Linear", { page: "https://linear.ada.executor.website/" });
		executor.add("Notion", { page: "https://evil.example/" });
		const { account } = await as(ada, connectExecutor);
		assert.deepEqual(
			(await appsOf(ada)).map(({ page }) => page),
			["https://linear.ada.executor.website/", undefined],
		);
		await as(ada, async (ctx) => {
			const mine = await ctx.get(Mine, {});
			for (const origin of ["https://executor.sh.evil.example", "http://app.executor.sh", "javascript:alert(1)//"]) {
				executor.origin = origin;
				await assert.rejects(mine.signInApp({ account, app: "linear", for: "linear" }, ctx), /no usable answer/);
			}
			await assert.rejects(mine.signInApp({ account, app: "linear", for: "other" }, ctx), /no such account/);
			await assert.rejects(mine.signInApp({ account, app: "gone", for: "linear" }, ctx), /no such account/);
			executor.refuses = "That name is taken";
			await assert.rejects(mine.addApp({ account, entry: "linear", name: "Linear" }, ctx), /That name is taken/);
		});
	});

	it("leaves the apps of a shared account to whoever signed in, and agents without a way there", async () => {
		const { account } = await as(ada, connectExecutor);
		await as(ada, async (ctx) =>
			(await ctx.get(Mine, {})).share({ account, workspace: place, thing, everyone: true }, ctx),
		);
		await as(owner, async (ctx) => {
			const edit = await ctx.get(ConnectionsKind.contract, { workspace: place, thing });
			await until(edit.state, () => edit.findApps !== undefined, within("Edit", ctx));
			await assert.rejects(edit.findApps!({ account, words: "linear" }, ctx), /only whoever signed in/);
			await assert.rejects(
				edit.addApp!({ account, entry: "linear", name: "Linear" }, ctx),
				/only whoever signed in/,
			);
		});
		assert.ok(!executor.asked.some((path) => /install|catalog/.test(path)));
		const members = Object.keys((Accounts as unknown as { members?: object }).members ?? {});
		assert.ok(!members.some((name) => /App/.test(name)));
	});

	it("lets an agent wait for an app, and go on with its tools once the person is through", async () => {
		const { account } = await as(ada, connectExecutor);
		const session = await chat(ada, false, ASK, `return await tools.mcp__executor__linear_list({});`);
		await says(ada, session);
		const request = await askedOf(ada);
		const [row] = await as(
			ada,
			async (ctx) => (await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx)).rows,
		);
		assert.deepEqual([row!.type, row!.input], [AppRequest.name, { account, name: "Linear" }]);
		assert.ok(!executor.asked.some((path) => /install|catalog|Connect/.test(path)), "the agent did nothing there");
		await as(ada, async (ctx) => {
			const mine = await ctx.get(Mine, {});
			await mine.addApp({ account, entry: "linear", name: "Linear" }, ctx);
			const { id } = await mine.signInApp({ account, app: "linear", for: "linear" }, ctx);
			executor.finish();
			await mine.appSignedIn({ account, id }, ctx);
			await (await ctx.get(Request, { request })).answer!({ answer: { app: "linear" } }, ctx);
		});
		assert.match(await told(session, ada), /Linear is there: use mcp__\w+__linear_\* with account/);
	});

	it("asks once: a no counts until the person writes again, for services too", async () => {
		await as(ada, connectExecutor);
		const twice = `const one = await tools.mcp__pi_connections__connect_app({ app: "Linear" });
			const two = await tools.mcp__pi_connections__connect({ service: "Gmail" });
			return [one, two];`;
		const session = await chat(ada, false, twice);
		await says(ada, session);
		const request = await askedOf(ada);
		await as(ada, async (ctx) => (await ctx.get(Request, { request })).decline!({}, ctx));
		const words = await told(session, ada);
		assert.match(words, /doesn't want Linear now/);
		assert.match(words, /No card was shown: the person had one/);
	});

	it("shows a card with the apps, which keeps only names", async () => {
		executor.add("Notion", { account: { id: "a", label: "ada@example.com", again: true } });
		await as(ada, connectExecutor);
		const session = await chat(
			ada,
			false,
			`return await tools.mcp__pi_connections__show_apps({ apps: ["Notion"] });`,
		);
		await says(ada, session);
		assert.match(await told(session, ada), /There now: .*Notion.* \(needs a sign-in\)/);
		const entry = (await as(ada, (ctx) => entriesOf(session, ctx))).find(({ kind }) =>
			/connections\.apps$/.test(kind),
		);
		assert.deepEqual((entry as unknown as { data: unknown }).data, { apps: ["Notion"] });
	});

	it("is a thing in a place that points to the app and gives nobody more", async () => {
		executor.add("Linear", { account: { id: "a", label: "ada@example.com", again: false } });
		await as(ada, connectExecutor);
		const ref = { id: "linear", title: "Linear", host: "linear.app" };
		const app = await as(ada, async (ctx) => {
			const make = (await ctx.get(Workspace, { workspace: place })).makeThing!;
			return (await make({ kind: AppKind.name, name: "Linear", input: ref }, ctx)).thing as AppKindId;
		});
		// Somebody else sees which app it is, and has no account there.
		await as(owner, async (ctx) => {
			const held = await ctx.get(AppKind.contract, { workspace: place, thing: app });
			assert.deepEqual(await until(held.ref!, ({ id }) => id !== "-", within("the app", ctx)), ref);
		});
		const mention = mentionPart(thingMentionType(AppKind), { workspace: place, thing: app }, "Linear");
		const outcome = async (who: PagePerson) => {
			const session = await chat(who, false, `return "read";`);
			await says(who, session, [mention, " What is open?"]);
			await told(session, who);
			const inputs = (await as(who, (ctx) => entriesOf(session, ctx))).filter(
				({ kind }) => kind === "pi.harness.input",
			);
			return inputMentions(inputs.at(-1)!)[0]?.outcome;
		};
		assert.equal(await outcome(ada), "expanded");
		assert.equal(await outcome(owner), "unavailable");
	});
});

it("finds the app a name means, and none when it could be several", () => {
	const app = (id: string, title: string) => ({ id, title, host: "", tools: [] });
	const all = [
		app("linear", "Linear"),
		app("google-calendar", "Google Calendar"),
		app("google-drive", "Google Drive"),
	];
	assert.equal(findApp("linear", all)?.id, "linear");
	assert.equal(findApp("google calendar", all)?.id, "google-calendar");
	assert.equal(findApp("calendar", all)?.id, "google-calendar");
	assert.equal(findApp("Google", all), undefined);
	assert.equal(findApp("  ", all), undefined);
});
