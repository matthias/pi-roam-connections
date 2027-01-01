// The apps at Executor on the real page: a person adds one and signs in, on their account's page and on a card in the
// chat, and one stands in a place as a thing. Every width keeps all of it in view.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { FileVaultKind } from "@earendil-works/pi-roam/v1/secrets";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner as machineOwner, openPage, TEST_MODEL_PROVIDER, within } from "@earendil-works/pi-roam/v1/testing";
import { AppKind, Mine } from "../plugins/connections/contract.ts";
import { connectExecutor } from "./connect.ts";
import { FakeExecutor } from "./fake-executor.ts";
import { FakeWeb } from "./fake-web.ts";
import { sessions } from "./session.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));

it("adds an app, signs in, waits for one in the chat and shows one as a thing", { timeout: 90_000 }, async () => {
	const web = new FakeWeb();
	await web.install();
	const executor = new FakeExecutor(web);
	executor.add("GitHub", { account: { id: "a", label: "ada", again: true } });
	const page = await openPage(
		{
			plugins: [ROOT, TEST_MODEL_PROVIDER],
			as: machineOwner,
			viewport: { width: 1200, height: 900, phone: false },
			allowWarnings: "Executor's own page isn't there",
		},
		context,
	);
	try {
		const { as: owner, browser, server: t } = page;
		const as = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
			(await t.client(owner, context)).root(fn, context);
		let place = "" as WorkspaceId;
		await t.host.root(async (ctx) => {
			const vault = await ctx.get(OneThing, { kind: FileVaultKind.name });
			await until(vault.thing, (id) => id !== "", within("the vault", ctx));
			place = await (await ctx.get(Things, {})).pi({}, ctx);
		}, context);
		await as(connectExecutor);
		const button = (what: string) =>
			`[...document.querySelectorAll("button")].findLast((one) => [one.ariaLabel, one.textContent.trim()].includes(${JSON.stringify(what)}) && one.getClientRects().length && !one.disabled)`;
		const press = async (what: string) => {
			await browser.wait(`Boolean(${button(what)})`);
			await browser.evaluate(`${button(what)}.click()`);
		};
		const reads = (what: string) => browser.wait(`document.body.innerText.includes(${JSON.stringify(what)})`);
		const shot = async (name: string) => {
			if (!process.env.SHOTS) return;
			await new Promise((resolve) => setTimeout(resolve, 600));
			for (const scheme of process.env.SHOTS.endsWith("dark") ? (["dark"] as const) : (["light"] as const)) {
				await browser.colorScheme(scheme);
				await new Promise((resolve) => setTimeout(resolve, 200));
				await browser.screenshot(`${process.env.SHOTS}/${name}-${scheme}.png`);
			}
			await browser.colorScheme("light");
		};
		const through = async () => {
			await reads("Pi notices when you are done");
			executor.finish();
			await browser.evaluate(`window.dispatchEvent(new Event("focus"))`);
		};

		await page.open("/?modal=pi.chrome.me/connections");
		await reads("Executor");
		await new Promise((resolve) => setTimeout(resolve, 1500));
		if (!(await browser.evaluate(`Boolean(document.querySelector('ul[aria-label="Apps at Executor"]'))`)))
			await browser.evaluate(
				`[...document.querySelectorAll("button")].findLast((one) => one.textContent.includes("Executor")).click()`,
			);
		await browser.wait(`Boolean(document.querySelector('ul[aria-label="Apps at Executor"]'))`);
		await shot("account");
		await press("Add app");
		await browser.wait(`Boolean(document.querySelector('[placeholder="Search Executor\\'s apps"]'))`);
		await browser.type(`[placeholder="Search Executor\\'s apps"]`, "linear");
		await browser.wait(`Boolean(${button("Add Linear Insights")})`);
		await shot("add");
		await press("Add Linear");
		await press("Connect an account for Linear");
		await shot("waiting");
		executor.apps.find(({ slug }) => slug === "linear")!.page = "https://linear.ada.executor.website/";
		await through();
		await reads("Ready");
		await shot("added");
		await press("Close");

		// An agent waits for an app in the chat: the same card, and it goes on by itself.
		const { chat, says, told } = sessions(() => ({ owner, place, t }));
		const session = await chat(
			owner,
			false,
			`return await tools.mcp__pi_connections__connect_app({ app: "Notion" });`,
		);
		await says(owner, session);
		await page.open(`/at/w/${session}`);
		await browser.wait(`Boolean(${button("Add Notion")})`);
		// One that came meanwhile in another way takes the place of the search.
		executor.add("Notion");
		await as(async (ctx) => {
			const { connections, refreshApps } = await ctx.get(Mine, {});
			await refreshApps({ account: connections.value[0]!.account }, ctx);
		});
		await browser.wait(`Boolean(${button("Connect an account for Notion")})`);
		await shot("ask");
		await press("Connect an account for Notion");
		await through();
		assert.match(await told(session, owner), /Notion is there/);
		await reads("Notion is ready");

		// A card with some of them.
		const cards = await chat(
			owner,
			false,
			`return await tools.mcp__pi_connections__show_apps({ apps: ["GitHub", "Linear", "Trello"] });`,
		);
		await says(owner, cards);
		await page.open(`/at/w/${cards}`);
		await reads("Not one of your apps yet");
		await reads("Sign in again");
		await shot("card");
		// From the card to a place of its own, then from the card to that place. A chat isn't offered as one.
		await press("Put Linear in a project");
		await browser.wait(`document.querySelector("[role=dialog]")?.innerText.includes("Put Linear in a project")`);
		await shot("put");
		await press("Put there");
		const there = `/\\/t\\/[0-9a-f-]{36}/.test(location.pathname)`;
		await browser.wait(there);
		await page.open(`/at/w/${cards}`);
		await press("Open Linear");
		await browser.wait(there);

		// As a thing.
		const thing = await as(async (ctx) => {
			const make = (await ctx.get(Workspace, { workspace: place })).makeThing!;
			const input = { id: "linear", title: "Linear", host: "linear.app" };
			return (await make({ kind: AppKind.name, name: "Linear", input }, ctx)).thing;
		});
		await page.open(`/at/w/${place}/t/${thing}`);
		await reads("What agents may do");
		await reads("Ask your agent");
		await reads("Open app");
		await shot("thing");
		for (const width of [700, 390]) {
			await browser.size({ width, height: 844, phone: width < 500 });
			await page.open(`/at/w/${place}/t/${thing}`);
			await reads("What agents may do");
			const wide = `[...document.querySelectorAll('[class*="screen"] *')].filter((one) => one.getClientRects().length && one.getBoundingClientRect().right > innerWidth + 0.5).map((one) => one.className)`;
			assert.deepEqual(await browser.evaluate(wide), [], `at ${width}`);
			await shot(`thing-${width}`);
		}
	} finally {
		await page.close(context);
		web.uninstall();
	}
});
