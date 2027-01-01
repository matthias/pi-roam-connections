// Workflows at Executor on the real page: the account's, and an app as a thing. A person starts one with what it asks
// for, reads the result, switches its schedule, and deletes it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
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
import { connectExecutor } from "./connect.ts";
import { FakeExecutor } from "./fake-executor.ts";
import { FakeWeb } from "./fake-web.ts";
import { sessions } from "./session.ts";

const ROOT = fileURLToPath(new URL("../plugins/connections/", import.meta.url));
const SKILL = readFileSync(`${ROOT}packs/executor/skills/executor-workflows/SKILL.md`, "utf8");
/** A file as the agents' skill shows it. */
const shown = (path: string) => SKILL.split(`\`${path}\`:\n\n\`\`\`ts\n`)[1]!.split("```")[0]!;
const INDEX = shown("index.ts");
const DIGEST = shown("workflows/digest.ts");
const files = [{ path: "index.ts", content: "workflow({})" }];

it(
	"starts, follows, schedules and deletes a workflow, on the account's page and as a thing",
	{ timeout: 90_000 },
	async () => {
		const web = new FakeWeb();
		await web.install();
		const executor = new FakeExecutor(web);
		const app = executor.add("Client digest", {
			commits: [{ commit: "c1", files }],
			runs: files,
			needs: false,
			workflowRuns: [
				{
					id: "wfr_old",
					workflow: "digest",
					status: "errored",
					createdAt: "2026-12-30T07:00:00.000Z",
					failure: { step: "collect", errorName: "Error", message: "No such client" },
				},
				{
					id: "wfr_older",
					workflow: "digest",
					status: "complete",
					createdAt: "2026-12-29T07:00:00.000Z",
					output: {
						dryRun: true,
						checked: 1359,
						count: 107,
						complete: true,
						invoices: Array.from({ length: 107 }, (_, at) => ({
							client: `Miller & Sons ${at}`,
							subject: `Invoice 2026-${at + 100}, due at the end of the month`,
						})),
					},
				},
			],
		});
		executor.add("Linear", { account: { id: "a", label: "ada@example.com", again: false } });
		const width = Number(process.env.WIDTH ?? 1200);
		const page = await openPage(
			{
				plugins: [ROOT, TEST_MODEL_PROVIDER],
				as: machineOwner,
				viewport: { width, height: 1000, phone: width < 600 },
				allowWarnings: "only the workflows count here",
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
				`[...document.querySelectorAll("button, [role=switch]")].findLast((one) => ((one.getAttribute("aria-label") ?? "") + one.textContent).includes(${JSON.stringify(what)}) && one.getClientRects().length && !one.disabled)`;
			const press = async (what: string) => {
				await browser.wait(`Boolean(${button(what)})`);
				await browser.evaluate(`${button(what)}.click()`);
			};
			const sees = (what: string) => browser.wait(`document.body.innerText.includes(${JSON.stringify(what)})`);
			const shot = async (name: string) => {
				if (!process.env.SHOTS) return;
				await new Promise((resolve) => setTimeout(resolve, 500));
				await browser.screenshot(`${process.env.SHOTS}/flow-${name}-${width}.png`);
			};

			await page.open("/?modal=pi.chrome.me/connections");
			await sees("Executor");
			await new Promise((resolve) => setTimeout(resolve, 1500));
			if (!(await browser.evaluate(`Boolean(document.querySelector('ul[aria-label="Apps at Executor"]'))`)))
				await press("Executor");
			await press("Client digest");
			await sees("No such client");
			await shot("account");
			await press("New workflow");
			await sees("What should go on by itself");
			await shot("new");

			const thing = await as(async (ctx) => {
				const make = (await ctx.get(Workspace, { workspace: place })).makeThing!;
				const input = { id: app.slug, title: app.name, host: "" };
				return (await make({ kind: AppKind.name, name: app.name, input }, ctx)).thing;
			});
			await page.open(`/at/w/${place}/t/${thing}`);
			await shot("thing");
			await press("Start Digest");
			await browser.wait(`Boolean(document.querySelector("form input"))`);
			await browser.evaluate(`(() => {
			const field = document.querySelector("form input");
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "Miller");
			field.dispatchEvent(new Event("input", { bubbles: true }));
		})()`);
			await shot("start");
			await browser.wait(
				`Boolean([...document.querySelectorAll("form button[type=submit]")].find((one) => one.textContent === "Start" && !one.disabled))`,
			);
			await browser.evaluate(
				`[...document.querySelectorAll("form button[type=submit]")].find((one) => one.textContent === "Start" && !one.disabled).click()`,
			);
			await sees("Running");
			assert.equal(app.workflowRuns!.length, 3);
			Object.assign(app.workflowRuns![0]!, {
				status: "complete",
				output: { text: "Two invoices are open for Miller." },
			});
			await sees("Two invoices are open for Miller.");
			await browser.evaluate(`document.querySelector("[role=switch]").click()`);
			await sees("Next ");
			assert.equal(app.on, true);
			await shot("done");
			await press("Checked 1359");
			await sees("All of it is at Executor");
			await shot("result");
			const { chat, says, told } = sessions(() => ({ owner, place, t }));
			const session = await chat(
				owner,
				false,
				`return await tools.mcp__pi_connections__show_apps({ apps: ["Client digest"] });`,
			);
			await says(owner, session);
			await told(session);
			await page.open(`/at/w/${session}`);
			await sees("Two invoices are open for Miller.");
			await shot("card");
			// A list is short: when each runs and how it went, and the way to it.
			const all = await chat(owner, false, "return await tools.mcp__pi_connections__show_apps({});");
			await says(owner, all);
			await told(all);
			await page.open(`/at/w/${all}`);
			await sees("Last run");
			await browser.wait(`Boolean(${button("Open Client digest")})`);
			assert.ok(!String(await browser.evaluate("document.body.innerText")).includes("Two invoices are open"));
			await shot("list");

			// Before one is written, its files are on the card, and large beside their tree.
			const own = [
				{ path: "index.ts", content: INDEX },
				{ path: "requirements.ts", content: "export const requirements = {};\n" },
				{ path: "workflows/digest.ts", content: DIGEST },
			];
			const service = await as(async (ctx) => {
				const { connections } = await ctx.get(Mine, {});
				return (await until(connections, (all) => all.length > 0, within("the account", ctx)))[0]!.service;
			});
			const save = { account: "Executor", name: "Client digest", does: "Collects what is open.", files: own };
			const writes = await chat(
				owner,
				false,
				`return await tools.mcp__executor_${service.slice(-4)}__app_save(${JSON.stringify(save)});`,
			);
			await says(owner, writes);
			await page.open(`/at/w/${writes}`);
			await sees("Allow once");
			await sees("TypeScript");
			await shot("files");
			await press("Open all 3 files large");
			await browser.wait(`document.querySelectorAll("[role=treeitem]").length === 4`);
			await browser.evaluate(
				`[...document.querySelectorAll("[role=treeitem]")].find((one) => one.textContent === "digest.ts").click()`,
			);
			await sees("Collects what is open for a client and keeps");
			const box = `document.querySelector("[role=dialog] pre").getBoundingClientRect()`;
			assert.ok(await browser.evaluate(`${box}.right <= innerWidth && ${box}.bottom <= innerHeight`));
			// Colored, which takes a moment: more than one color of text.
			await browser.wait(
				`new Set([...document.querySelectorAll("[role=dialog] pre span")].map((one) => getComputedStyle(one).color)).size > 2`,
			);
			await shot("files-large");

			await page.open(`/at/w/${place}/t/${thing}`);
			await press("Delete at Executor");
			await sees("This can't be undone");
			await shot("delete");
			assert.ok(executor.apps.includes(app), "not before the second press");
			await press("Delete at Executor");
			await sees("isn't among your apps");
			assert.ok(!executor.apps.includes(app));
		} finally {
			await page.close(context);
			web.uninstall();
		}
	},
);
