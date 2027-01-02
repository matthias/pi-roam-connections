// An app at Executor with a page of its own, on the real page of Pi: the ready inbox, written after a person's yes, then
// used by its keys.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	until,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { FileVaultKind } from "@earendil-works/pi-roam/v1/secrets";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner as machineOwner, openPage, TEST_MODEL_PROVIDER, within } from "@earendil-works/pi-roam/v1/testing";
import { AppKind, Mine } from "../plugins/connections/contract.ts";
import { withExample } from "../plugins/connections/ready.ts";
import { EXAMPLES } from "../plugins/connections/ready-files.ts";
import { PageProblem, pageIn } from "../plugins/connections/server/pages.ts";
import { connectExecutor } from "./connect.ts";
import { FakeExecutor } from "./fake-executor.ts";
import { FakeWeb } from "./fake-web.ts";
import { sessions } from "./session.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));
const READY = fileURLToPath(new URL("../examples/inbox/", import.meta.url));

/** The app's tools, as its own code answers over a mailbox. */
function mailbox() {
	const now = Date.now();
	const row = (id: string, from: string, subject: string, snippet: string, ago: number, unread = true) => ({
		...{ id, from, subject, snippet, unread },
		...{ at: now - ago * 60_000, note: "", here: true },
	});
	const rows = [
		row("t1", "Sam Lee", "Q3 numbers, final", "Here are the final Q3 numbers.", 8),
		row("t2", "Priya", "Intro: Priya ↔ Sam", "Happy to connect you two.", 31),
		row("t3", "Billing", "Invoice #2041", "<img src=x onerror=alert(1)> is ready.", 1600),
		row("t4", "Nora Winter", "Workshop on 14 January", "The room is booked from 9 to 12.", 3000, false),
	];
	const sent: unknown[] = [];
	const one = (id: unknown) => rows.find((each) => each.id === id)!;
	const tools: Record<string, (input: Record<string, unknown>) => unknown> = {
		list: () => ({
			rows: rows.filter(({ here }) => here),
			unread: rows.filter(({ here, unread }) => here && unread).length,
			next: "",
		}),
		open: ({ id }) => ({
			...{ id, subject: one(id).subject, answer: { to: "sam@example.com", message: "<1@example.com>" } },
			messages: [{ id: "m", from: one(id).from, address: "sam@example.com", at: now, text: one(id).snippet }],
		}),
		seen: ({ id }) => Object.assign(one(id), { unread: false }) && { id },
		archive: ({ id }) => Object.assign(one(id), { here: false }) && { id },
		restore: ({ id }) => Object.assign(one(id), { here: true }) && { id },
		note: ({ id, text }) => Object.assign(one(id), { note: text }) && { id },
		send: (mail) => ({ id: `s${sent.push(mail)}` }),
		undo_send: () => ({ undone: sent.pop() !== undefined }),
	};
	return { rows, sent, tools };
}

it("puts a page's own files together, and nothing from elsewhere", () => {
	const file = (path: string, content: string) => ({ path, content });
	const html = (inner: string) => file("page/index.html", `<!doctype html>${inner}`);
	assert.equal(pageIn([file("index.ts", "")]), undefined);
	const made = pageIn([
		html('<link rel="stylesheet" href="a.css"><script src="./b.js"></script><p>hi</p>'),
		file("page/a.css", "p{}</style>"),
		file("page/b.js", 'x("</script>$&")'),
	]);
	assert.equal(made, '<!doctype html><style>p{}<\\/style></style><p>hi</p><script>x("<\\/script>$&")\n</script>');
	for (const src of ["https://example.com/x.js", "../index.ts", "no.js"])
		assert.throws(() => pageIn([html(`<script src="${src}"></script>`), file("index.ts", "")]), PageProblem);
});

it("has the ready apps as they are in examples/", () => {
	const there = readdirSync(READY, { recursive: true, encoding: "utf8" }).filter((path) => /\.\w+$/.test(path));
	assert.deepEqual(EXAMPLES.inbox!.map(({ path }) => path).sort(), there.sort());
	for (const { content, path } of EXAMPLES.inbox!)
		assert.equal(content, readFileSync(READY + path, "utf8"), `run scripts/packs.mjs: ${path}`);
});

it("asks Gmail only for what changed, and says in plain words when it is busy", async () => {
	const { rows } = (await import("../examples/inbox/services/gmail.ts")) as {
		rows: (gmail: unknown, search: string, page: string, known: string) => Promise<{ rows: Row[] }>;
	};
	type Row = { id: string; subject?: string; version: string };
	const asked: string[] = [];
	let busy = false;
	const fetch = (async (url: string | URL | Request) => {
		const path = String(url);
		if (busy) return new Response("Quota exceeded for quota metric 'Total Query Cost'", { status: 403 });
		const id = /\/threads\/(\w+)/.exec(path)?.[1];
		if (id) asked.push(id);
		const threads = ["a", "b"].map((id) => ({ id, historyId: "2" }));
		return Response.json(id ? { id, messages: [] } : { threads, threadsUnread: 0 });
	}) as typeof globalThis.fetch;
	const gmail = { fetch, account: { fields: {} } };
	assert.equal((await rows(gmail, "", "", "")).rows.length, 2);
	assert.deepEqual(asked.splice(0).sort(), ["a", "b"]);
	const next = await rows(gmail, "", "", "a:2 b:1");
	assert.deepEqual(asked, ["b"]);
	assert.deepEqual(next.rows[0], { id: "a", version: "2" });
	busy = true;
	await assert.rejects(rows(gmail, "", "", ""), /^Error: Gmail is busy$/);

	// The page puts both together, and keeps what it has while Gmail is busy.
	const answers: unknown[] = [
		new Error("The app threw Error: Gmail is busy"),
		{ rows: [{ id: "a", version: "1", subject: "A", note: "" }], unread: 1, next: "" },
		{
			rows: [
				{ id: "b", version: "1", subject: "B", note: "" },
				{ id: "a", version: "1", note: "x" },
			],
			unread: 1,
			next: "",
		},
		new Error("Gmail is busy"),
	];
	const inputs: { known: string }[] = [];
	const call = async (_: string, input: { known: string }) => {
		inputs.push(input);
		const answer = answers.shift();
		if (answer instanceof Error) throw answer;
		return answer;
	};
	const code = `${readFileSync(`${READY}page/mail.js`, "utf8")}\n({ inbox, load })`;
	const { inbox, load } = runInNewContext(code, { draw() {}, pi: { call } });
	await load();
	assert.equal(inbox.problem, "Gmail is busy right now. It is tried again in a minute.");
	for (let times = 0; times < 3; times++) await load();
	assert.equal(inbox.problem, "");
	assert.equal(inputs[2]!.known, "a:1");
	const now = inbox.rows.map(({ note, subject }: { note: string; subject: string }) => subject + note).join(" ");
	assert.equal(now, "B Ax");
});

it("brings an inbox that is there to the newest version", () => {
	const made = withExample("app_save", { app: "inbox", revision: "1", example: "inbox", does: "Newer." });
	assert.equal((made as unknown as { files: unknown[] }).files.length, EXAMPLES.inbox!.length);
	assert.equal(made.app, "inbox");
});

it("writes the inbox, shows its page, and lets it change things only after a yes", { timeout: 60_000 }, async () => {
	const web = new FakeWeb();
	await web.install();
	const executor = new FakeExecutor(web);
	const mail = mailbox();
	executor.tools.inbox = mail.tools;
	const width = Number(process.env.WIDTH ?? 1200);
	const page = await openPage(
		{
			plugins: [ROOT, TEST_MODEL_PROVIDER],
			as: machineOwner,
			viewport: { width, height: 800, phone: width < 600 },
			allowWarnings: "only the page counts here",
			...(process.env.DARK ? { colorScheme: "dark" as const } : {}),
		},
		context,
	);
	try {
		const { as: owner, browser, server: t } = page;
		const place = await t.host.root(async (ctx) => {
			const vault = await ctx.get(OneThing, { kind: FileVaultKind.name });
			await until(vault.thing, (id) => id !== "", within("the vault", ctx));
			return (await ctx.get(Things, {})).pi({}, ctx);
		}, context);
		const as = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
			(await t.client(owner, context)).root(fn, context);
		await as(connectExecutor);
		const button = (what: string) =>
			`[...document.querySelectorAll("button")].findLast((one) => ((one.getAttribute("aria-label") ?? "") + one.textContent).includes(${JSON.stringify(what)}) && one.getClientRects().length && !one.disabled)`;
		const press = async (what: string) => {
			await browser.wait(`Boolean(${button(what)})`);
			await browser.evaluate(`${button(what)}.click()`);
		};
		const sees = (what: string) => browser.wait(`document.body.innerText.includes(${JSON.stringify(what)})`);
		const shot = async (name: string) => {
			if (!process.env.SHOTS) return;
			await new Promise((resolve) => setTimeout(resolve, 600));
			await browser.screenshot(`${process.env.SHOTS}/page-${name}-${width}${process.env.DARK ? "-dark" : ""}.png`);
		};

		const { chat, says, told } = sessions(() => ({ owner, place, t }));
		const service = await as(async (ctx) => {
			const { connections } = await ctx.get(Mine, {});
			return (await until(connections, (all) => all.length > 0, within("the account", ctx)))[0]!.service;
		});
		const save = { account: "Executor", name: "Inbox", does: "Your Gmail inbox, used by keys.", example: "inbox" };
		const writes = await chat(
			owner,
			false,
			`return await tools.mcp__executor_${service.slice(-4)}__app_save(${JSON.stringify(save)});`,
		);
		await says(owner, writes);
		await page.open(`/at/w/${writes}`);
		// All it writes is on the card, though the agent only named the ready app.
		await press(`Open all ${EXAMPLES.inbox!.length} files large`);
		await browser.wait(`document.querySelectorAll("[role=treeitem]").length > 12`);
		await shot("files");
		await press("Close");
		await press("Allow once");
		await told(writes);
		const app = executor.apps.find(({ name }) => name === "Inbox")!;
		assert.ok(app.runs!.some(({ path }) => path === "page/inbox.js" || path === "page/mail.js"));
		executor.link(app, "ada@example.com");

		const thing = await as(async (ctx) => {
			const { connections, refreshApps } = await ctx.get(Mine, {});
			await refreshApps({ account: connections.value[0]!.account }, ctx);
			const make = (await ctx.get(Workspace, { workspace: place })).makeThing!;
			const input = { id: app.slug, title: app.name, host: "" };
			return (await make({ kind: AppKind.name, name: app.name, input }, ctx)).thing;
		});
		await page.open(`/at/w/${place}/t/${thing}`);
		await browser.wait(`document.querySelector("iframe")?.dataset.shown === "true"`);
		await shot("inbox");
		assert.equal(await browser.evaluate(`document.querySelector("iframe").contentDocument`), null, "out of reach");
		const key = async (key: string, text = key.length === 1 ? key : undefined) => {
			const what = { key, code: key.length === 1 ? `Key${key.toUpperCase()}` : key, ...(text ? { text } : {}) };
			const code = key === "Enter" ? 13 : key === "Escape" ? 27 : key.toUpperCase().charCodeAt(0);
			for (const type of ["keyDown", "keyUp"])
				await browser.call("Input.dispatchKeyEvent", { type, ...what, windowsVirtualKeyCode: code });
			await new Promise((resolve) => setTimeout(resolve, 80));
		};
		const comes = async (what: () => boolean, why: string) => {
			for (let tries = 0; !what(); tries++) {
				assert.ok(tries < 100, why);
				await new Promise((resolve) => setTimeout(resolve, 50));
			}
		};
		const [sam, priya, bill] = mail.rows;
		// Its keys have something to do once the mail is there, a moment after Executor answered.
		await comes(() => executor.asked.some((path) => path.includes('"inbox"')), "the page asks for the mail");
		await new Promise((resolve) => setTimeout(resolve, 1000));
		await key("j");
		await key("e");
		await sees("Inbox wants to change something with archive");
		assert.ok(priya!.here, "not before the yes");
		await shot("asks");
		await press("Allow");
		await comes(() => !priya!.here, "J and E archive the second one");
		await shot("archived");
		await key("z");
		await comes(() => priya!.here, "Z puts it back");
		await key("j");
		await key("n");
		for (const letter of "pay") await key(letter);
		await shot("note");
		await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", modifiers: 2 });
		await comes(() => bill!.note === "pay", "a note on the third");
		await key("k");
		await key("k");
		await key("Enter", "\r");
		await comes(() => !sam!.unread, "opening reads it");
		await shot("open");
		await key("Escape");
		await shot("end");
		assert.equal(await browser.evaluate(`document.querySelectorAll("[data-error-line]").length`), 0);

		// What a person set to Never stays out, also for the page.
		await as(async (ctx) => {
			const { connections, setToolRule } = await ctx.get(Mine, {});
			const { account } = connections.value[0]!;
			await setToolRule({ account, tools: ["inbox_archive"], rule: "never" }, ctx);
			const { askPage } = await ctx.get(Mine, {});
			const ask = (tool: string, sure: boolean) =>
				askPage({ account, app: "inbox", tool, input: { id: "t1" }, sure }, ctx);
			assert.deepEqual(await ask("archive", true), { kind: "never" });
			assert.deepEqual(await ask("seen", false), { kind: "ask" });
			assert.equal((await ask("nothing", true)).kind, "failed");
			for (const [app, tool] of [
				["executor", "apps.remove"],
				["inbox", 'list; tools["linear"].create'],
			] as const)
				await assert.rejects(askPage({ account, app, tool, input: {}, sure: true }, ctx), /no such tool|args/);
		});

		const card = await chat(owner, false, `return await tools.mcp__pi_connections__show_apps({ apps: ["Inbox"] });`);
		await says(owner, card);
		await told(card);
		await page.open(`/at/w/${card}`);
		await browser.wait(`document.querySelector("iframe")?.dataset.shown === "true"`);
		await shot("card");
		// Of many cards with the same page, only those that the person gets to load it.
		const show = `await tools.mcp__pi_connections__show_apps({ apps: ["Inbox"] });`;
		const many = await chat(owner, false, show.repeat(5));
		await says(owner, many);
		await told(many);
		await page.open(`/at/w/${many}`);
		await browser.wait(`document.querySelector("iframe")?.dataset.shown === "true"`);
		const loaded = Number(await browser.evaluate(`document.querySelectorAll("iframe").length`));
		assert.ok(loaded < 5, `${loaded} of 5 loaded`);
		await shot("many");
		// It already stands somewhere, so the card leads there.
		// From the list of all apps, in a browser that never saw its page: the settings don't show on the way.
		const list = await chat(owner, false, "return await tools.mcp__pi_connections__show_apps({});");
		await says(owner, list);
		await told(list);
		await browser.evaluate(
			`for (const key of Object.keys(localStorage)) if (key.includes(":has-page:")) localStorage.removeItem(key)`,
		);
		await page.open(`/at/w/${list}`);
		await browser.wait(`Boolean(${button("Open Inbox")})`);
		// The list has heard what runs in each app.
		await new Promise((resolve) => setTimeout(resolve, 1500));
		await browser.evaluate(`(() => {
			window.seen = [];
			const look = () => {
				if (document.body.innerText.includes("What agents may do")) seen.push("settings");
			};
			new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true });
		})()`);
		const asked = executor.asked.length;
		await press("Open Inbox");
		await browser.wait(`/\\/t\\/[0-9a-f-]{36}/.test(location.pathname)`);
		await browser.wait(`document.querySelector("iframe")?.dataset.shown === "true"`);
		assert.ok(executor.asked.length > asked);
		assert.ok(!((await browser.evaluate("seen")) as string[]).includes("settings"), "no settings on the way");
		await sees("Settings");
		await shot("put-there");
		// What the inbox starts by itself is not for a person to start.
		await press("Settings");
		await sees("The app starts this by itself.");
		await shot("settings");
		const starts = `[...document.querySelectorAll("button")].map((one) => one.getAttribute("aria-label")).filter((one) => one?.startsWith("Start "))`;
		assert.deepEqual(await browser.evaluate(starts), []);
		// And back, to the page as it was.
		await press("Open");
		await browser.wait(`document.querySelector("iframe")?.getClientRects().length === 1`);
		assert.equal(await browser.evaluate(`document.querySelector("iframe").dataset.shown`), "true");

		// Beside a chat it is narrow, and still as high as the window.
		const beside = await as(async (ctx) => {
			const { connections } = await ctx.get(Mine, {});
			await until(connections, (all) => all.length > 0, within("the account", ctx));
			const make = (await ctx.get(Workspace, { workspace: card })).makeThing!;
			const input = { id: app.slug, title: app.name, host: "" };
			return (await make({ kind: AppKind.name, name: app.name, input }, ctx)).thing;
		});
		await page.open(`/at/w/${card}`);
		await browser.wait(`location.pathname.endsWith("${card}")`);
		await page.open(`${await browser.evaluate("location.pathname")}/-/~thing/${beside}`);
		const frames = `[...document.querySelectorAll("iframe")].map((one) => Math.round(one.getBoundingClientRect().height))`;
		await browser.wait(`document.querySelectorAll('iframe[data-shown="true"]').length === 2`);
		await shot("beside");
		const heights = (await browser.evaluate(frames)) as number[];
		assert.ok(Math.max(...heights) > 550, `too low: ${heights}`);
	} finally {
		await page.close(context);
		web.uninstall();
	}
});
