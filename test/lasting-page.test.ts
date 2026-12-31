// The longer answers on the real page: one press answers every open card that asks for the same reading, in this chat or
// for good, and nothing else.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { type Ctx, BACKGROUND_CONTEXT as context, type PiRoamPrincipal, until } from "@earendil-works/pi-roam/v1";
import { FileVaultKind } from "@earendil-works/pi-roam/v1/secrets";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner as machineOwner, openPage, TEST_MODEL_PROVIDER, within } from "@earendil-works/pi-roam/v1/testing";
import { Mine } from "../plugins/connections/contract.ts";
import { follow } from "./connect.ts";
import { FakeWeb, tool } from "./fake-web.ts";
import { sessions } from "./session.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

it("answers the other open cards for the same reading, for one chat or for good", { timeout: 90_000 }, async () => {
	const web = new FakeWeb();
	await web.install();
	web.scopes = ["mcp"];
	const own = (name: string, app: string, readOnlyHint: boolean) =>
		tool(name, { description: `Live ${app}. Does it`, annotations: { readOnlyHint } });
	web.tools = [
		own("gmail_listThreads", "Gmail (gmail)", true),
		own("gmail_readThread", "Gmail (gmail)", true),
		own("gmail_sendMessage", "Gmail (gmail)", false),
		own("notes_list", "Notes (notes)", true),
		tool("search", { annotations: { readOnlyHint: true } }),
		tool("call", { annotations: { readOnlyHint: true } }),
	];
	const page = await openPage(
		{
			plugins: [ROOT, TEST_MODEL_PROVIDER],
			as: machineOwner,
			viewport: { width: Number(process.env.WIDTH ?? 1200), height: 900, phone: Boolean(process.env.WIDTH) },
			allowWarnings: "only the cards count here",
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
		const service = await as(async (ctx) => {
			const mine = await ctx.get(Mine, {});
			const { added } = await mine.look({ url: "https://mcp.executor.sh/mcp" }, ctx);
			const attempt = await mine.startSignIn({ service: added.service, method: "page", added }, ctx);
			const failure = await follow(
				attempt,
				async ({ notices }) => {
					const url = new URL(notices.find((notice) => notice.type === "auth_url")!.url);
					const back = new URL(url.searchParams.get("redirect_uri")!);
					back.search = new URLSearchParams({ code: "c", state: url.searchParams.get("state")! }).toString();
					return fetch(back);
				},
				ctx,
			);
			assert.equal(failure, undefined);
			return added.service;
		});
		const { chat, says, told } = sessions(() => ({ owner, place, t }));
		const run = (...calls: [name: string, args: object][]) =>
			`return await Promise.allSettled([${calls
				.map(([name, args]) => {
					const given = JSON.stringify({ account: "Executor", ...args });
					return `tools.mcp__executor_${service.slice(-4)}__${name}(${given})`;
				})
				.join(", ")}]);`;
		const sent = () => web.calls.map(({ name }) => name as string).filter((name) => name !== "call");
		const shown = (what: string, by = "button, [role=menuitem]") =>
			`[...document.querySelectorAll("${by}")].filter((one) => (one.getAttribute("aria-label") ?? one.textContent).startsWith(${JSON.stringify(what)}) && one.getClientRects().length)`;
		const count = (what: string) => browser.evaluate(`${shown(what)}.length`);
		const press = async (what: string) => {
			await browser.wait(`${shown(what)}.length > 0`);
			await browser.evaluate(`${shown(what)}[0].click()`);
		};
		const shot = async (name: string) => {
			if (process.env.SHOTS) await browser.screenshot(`${process.env.SHOTS}/${name}.png`);
		};
		const pick = async (what: string, picture: string) => {
			await press("Allow for longer");
			await browser.wait(`${shown(what)}.length > 0`);
			await wait(300);
			await shot(picture);
			await press(what);
		};
		const thread = { threadId: "19ed1a" };
		const first = await chat(
			owner,
			false,
			run(["gmail_listThreads", { q: "in:inbox" }], ["gmail_readThread", thread], ["gmail_sendMessage", {}]),
			run(["gmail_readThread", thread], ["notes_list", {}]),
		);
		await says(owner, first);
		await page.open(`/w/${place}/${first}`);
		await browser.wait(`${shown("Allow once")}.length === 3`);
		assert.equal(await count("Allow for longer"), 2, "sending has no longer answer");
		await shot("open");
		await pick("Allow in this chat", "menu");
		await browser.wait(`${shown("Allow once")}.length === 1`);
		await shot("after");
		await soon(() => sent().length === 2);
		assert.deepEqual(sent().sort(), ["gmail_listThreads", "gmail_readThread"]);
		await press("Don't allow");
		await told(first);

		// Another chat asks again. For good means that the next chat doesn't.
		const second = await chat(owner, false, run(["gmail_readThread", thread], ["gmail_listThreads", {}]));
		await says(owner, second);
		await page.open(`/w/${place}/${second}`);
		await browser.wait(`${shown("Allow once")}.length === 2`);
		await pick("Always allow", "menu-2");
		await told(second);
		assert.equal(sent().length, 4);
		await shot("always");
		const rules = () =>
			as(async (ctx) => {
				const { connections } = await ctx.get(Mine, {});
				const [one] = await until(connections, (all) => all.length > 0, within("the account", ctx));
				return Object.entries(one!.toolRules)
					.map(([name, { rule }]) => [name, rule])
					.sort();
			});
		const reading = [
			["gmail_listThreads", "allow"],
			["gmail_readThread", "allow"],
		];
		assert.deepEqual(await rules(), reading);

		// Looking up tools at Executor has an answer of its own, and says that it is only that.
		const third = await chat(owner, false, run(["search", { query: "issues" }], ["call", {}], ["notes_list", {}]));
		await says(owner, third);
		await page.open(`/w/${place}/${third}`);
		await browser.wait(`${shown("Allow once")}.length === 3`);
		assert.equal(await count("Allow for longer"), 2, "using an app through a general tool has no longer answer");
		await press("Allow for longer");
		await browser.wait(`${shown("Always allow")}.length > 0`);
		await wait(300);
		await shot("menu-tools");
		const words = String(await browser.evaluate(`${shown("Always allow")}[0].textContent`));
		assert.match(words, /Looking up tools, change it/);
		await press("Always allow");
		await browser.wait(`${shown("Allow once")}.length === 2`);
		assert.deepEqual(await rules(), [...reading, ["search", "allow"]]);
	} finally {
		await page.close(context);
		web.uninstall();
	}
});

async function soon(done: () => boolean) {
	for (let tries = 0; !done(); tries++) {
		assert.ok(tries < 100, "it never came");
		await wait(50);
	}
}
