// X on a real server, with a simulated X: read with an app of one's own, and one post published after a yes to all of it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type JsonValue,
	type PiRoamPrincipal,
	Request,
	type RequestId,
	RequestInbox,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { CredentialSignIn } from "@earendil-works/pi-roam/v1/auth";
import { FileVaultKind } from "@earendil-works/pi-roam/v1/secrets";
import { makeThing, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { AccountId } from "../plugins/connections/activity.ts";
import type { Added } from "../plugins/connections/added.ts";
import { RETURN_ADDRESS } from "../plugins/connections/client.ts";
import {
	type Connection,
	type ConnectionsId,
	ConnectionsKind,
	Mine,
	type SignInMethod,
} from "../plugins/connections/contract.ts";
import { countedByX, hasLink } from "../plugins/connections/count.ts";
import type { Card, View } from "../plugins/connections/pack.ts";
import { PACKS } from "../plugins/connections/packs/files.ts";
import { cardOf, readPack } from "../plugins/connections/server/packs.ts";
import { requestOf, restTools } from "../plugins/connections/server/rest.ts";
import type { ServiceId } from "../plugins/connections/services.ts";
import { follow } from "./connect.ts";
import { FakeWeb, tool } from "./fake-web.ts";
import { sessions } from "./session.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));
const x = PACKS.map(readPack).find(({ name }) => name === "x")!;
const POST = "publish-post";

describe("the X pack", () => {
	it("counts as X does", () => {
		const counts: [string, number][] = [
			["Hello", 5],
			["Grüße aus Graz", 14],
			["日本", 4],
			["Done 🎉", 7],
			["👨‍👩‍👧", 2],
			["🇦🇹", 2],
			["https://example.com/a/very/long/address/that/goes/on/and/on?with=more", 23],
			["See example.com.", 28],
			["See https://example.com, now", 32],
			["e\u0301", 1],
		];
		for (const [text, count] of counts) assert.equal(countedByX(text), count, text);
		for (const text of ["go to example.com", "http://a.at/x", "(www.example.co.uk)", "Example.COM"])
			assert.ok(hasLink(text), text);
		for (const text of ["no link", "me@example.com", "3.5 percent", "v1.2.3", "Well... yes"])
			assert.ok(!hasLink(text), text);
	});

	it("says how long a post is and what it costs, and sends none that is too long", () => {
		const [post] = restTools(x.rest!);
		const facts = (text: string) => cardOf({ title: "X", url: "https://api.x.com/mcp" }, x, post!, { text }).facts;
		assert.deepEqual(
			facts("Hello")?.map(({ en }) => en),
			["5 of 280 characters", "Costs $0.015 at X"],
		);
		assert.deepEqual(
			facts("Hello example.com")?.map(({ en }) => en),
			["29 of 280 characters", "Costs $0.20 at X, because of the link"],
		);
		const request = (text: string) => requestOf(x.rest!, { url: "https://api.x.com/mcp" }, POST, { text });
		assert.deepEqual(request("a".repeat(280)).body, { text: "a".repeat(280) });
		assert.throws(() => request("a".repeat(281)), /1 to 280 characters, and this one 281/);
		assert.throws(() => request("🎉".repeat(141)), /this one 282/);
		assert.equal(post!.group, "send");
	});
});

describe("X, on a real server", () => {
	let web: FakeWeb;
	let t: TestServer;
	let owner: PagePerson;
	let place: WorkspaceId;
	let thing: ConnectionsId;
	const pages: URL[] = [];
	const { askedOf, chat, entriesOf, says, told } = sessions(() => ({ owner, place, t }));
	const as = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> =>
		(await t.client(owner, context)).root(fn, context);
	/** The person's own account there, once `enough` holds. */
	const account = (enough: (one: Connection) => boolean) =>
		as(async (ctx) => {
			const all = await until(
				(await ctx.get(Mine, {})).connections,
				(all) => all.some(enough),
				within("the account", ctx),
			);
			return all.find(enough)!;
		});
	const signIn = (method: SignInMethod, which: { added: Added } | { account: AccountId; service: ServiceId }) =>
		as(async (ctx) => {
			const service = "added" in which ? which.added.service : which.service;
			const attempt = await (await ctx.get(Mine, {})).startSignIn({ method, ...which, service }, ctx);
			const sign = await ctx.get(CredentialSignIn, {});
			return follow(
				attempt,
				async ({ notices, prompt }) => {
					if (prompt!.type === "secret")
						return sign.answer({ prompt: prompt!.prompt, value: '{"id":"my-app","secret":""}' }, ctx);
					const page = new URL(notices.find((notice) => notice.type === "auth_url")!.url);
					pages.push(page);
					const back = new URLSearchParams({ code: "c", state: page.searchParams.get("state")! });
					return fetch(`${page.searchParams.get("redirect_uri")}?${back}`);
				},
				ctx,
			);
		});
	const scopes = () => pages.at(-1)!.searchParams.get("scope");
	/** Connected as the page does it, with whatever address the person typed. */
	const connect = async () => {
		const { added, unfit } = await as(async (ctx) =>
			(await ctx.get(Mine, {})).look({ url: "https://api.x.com/mcp" }, ctx),
		);
		assert.deepEqual(
			[unfit, added.signIn, added.title, added.url],
			["", "app", "X", "https://api.x.com/mcp?read_only=true"],
			"the pack's own address, which only reads",
		);
		assert.equal(await signIn("client", { added }), undefined);
		return account(({ status }) => status === "connected");
	};
	const yes = (request: RequestId) =>
		as(async (ctx) => {
			const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);
			const input = rows.find((row) => row.request === request)!.input as Record<string, JsonValue>;
			const { host: _host, title: _title, ...yes } = input;
			await (await ctx.get(Request, { request })).answer!({ answer: { yes } }, ctx);
			return yes.card as unknown as Card;
		});

	beforeEach(async () => {
		pages.length = 0;
		web = new FakeWeb();
		web.app = "my-app";
		web.tools = [tool("search_posts", { annotations: { readOnlyHint: true } })];
		web.rest = { "/2/tweets": { status: 201, body: { data: { id: "42", text: "Hello" } } } };
		await web.install();
		t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
		owner = await machineOwner(t, context);
		await t.host.root(async (ctx) => {
			// A Pi started for the first time makes its vault a moment later.
			const vault = await ctx.get(OneThing, { kind: FileVaultKind.name });
			await until(vault.thing, (id) => id !== "", within("the vault", ctx));
			const things = await ctx.get(Things, {});
			place = await things.pi({}, ctx);
			const by = { kind: "person", person: owner.person } as const;
			thing = (
				await makeThing(things, ConnectionsKind, { workspace: place, name: "Connections", input: {}, by }, ctx)
			).thing;
		}, context);
	});
	afterEach(async () => {
		try {
			await t?.close(context);
		} finally {
			web.uninstall();
		}
	});

	it("reads first; posting is a permission of its own, then each post waits for a yes to all of it", async () => {
		const one = await connect();
		assert.equal(scopes(), "tweet.read users.read offline.access");
		assert.equal(pages[0]!.searchParams.get("redirect_uri"), RETURN_ADDRESS);
		assert.equal(pages[0]!.searchParams.get("client_id"), "my-app");
		assert.deepEqual([one.sends, one.tools.map(({ name }) => name)], [false, [POST, "search_posts"]]);
		const part = `mcp__x_${one.service.slice(-4)}`;
		const code = (text: string) =>
			`return await tools.${part}__publish_post(${JSON.stringify({ account: "X", text })});`;

		assert.equal(await signIn("send", { account: one.account, service: one.service }), undefined);
		assert.equal(scopes(), "tweet.read users.read offline.access tweet.write");
		const on = await account(({ sends, status }) => sends === true && status === "connected");
		assert.equal(on.toolRules[POST]?.rule, "ask");
		await assert.rejects(
			as(async (ctx) =>
				(await ctx.get(Mine, {})).setToolRule({ account: one.account, tools: [POST], rule: "allow" }, ctx),
			),
			/just reads/,
		);

		const session = await chat(owner, false, code("Hello"));
		await says(owner, session);
		const request = await askedOf(owner);
		const posted = () => web.hits.filter(({ path }) => path === "/2/tweets");
		assert.equal(posted().length, 0, "nothing goes out before the yes");
		const card = await yes(request);
		assert.deepEqual(
			card.facts?.map(({ de }) => de),
			["5 von 280 Zeichen", "Kostet bei X 0,015 $"],
		);
		assert.match(await told(session, owner), /42/);
		assert.deepEqual(
			posted().map(({ body, method }) => [method, body]),
			[["POST", '{"text":"Hello"}']],
		);
		const entries = await as((ctx) => entriesOf(session, ctx));
		const { data } = entries.find(({ kind }) => kind === "wizards.connections.result") as unknown as { data: View };
		assert.equal(data.items[0]!.link, "https://x.com/i/web/status/42");

		assert.equal(await signIn("page", { account: one.account, service: one.service }), undefined);
		assert.match(scopes()!, /tweet\.write/, "signing in again keeps the permission");
	});

	it("never repeats a post nobody knows about, and posts from no shared account", async () => {
		const { account: id, service } = await connect();
		assert.equal(await signIn("send", { account: id, service }), undefined);
		await account(({ sends, status }) => sends === true && status === "connected");
		web.rest = { "/2/tweets": { cut: true } };
		const part = `mcp__x_${service.slice(-4)}`;
		const session = await chat(
			owner,
			false,
			`return await tools.${part}__publish_post({ account: "X", text: "Hi" });`,
		);
		await says(owner, session);
		await yes(await askedOf(owner));
		assert.match(await told(session, owner), /isn't clear whether X did this/);
		assert.equal(web.hits.filter(({ path }) => path === "/2/tweets").length, 1);

		await as(async (ctx) =>
			(await ctx.get(Mine, {})).share({ account: id, workspace: place, thing, everyone: true }, ctx),
		);
		const shared = await as(async (ctx) => {
			const held = withTicks(await ctx.get(ConnectionsKind.contract, { workspace: place, thing }), "edit")!;
			return (
				await until(
					held.connections,
					(all) => all.some(({ status }) => status === "connected"),
					within("it shared", ctx),
				)
			).map(({ tools }) => tools.map(({ name }) => name));
		});
		assert.deepEqual(shared, [["search_posts"]]);
	});
});
