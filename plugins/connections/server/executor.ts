// What stands behind an account at Executor: the person's apps there, whose account each uses, and whether that still
// signs in. Pi reads this by itself, past the rules for agents (`calls.ts`): so only what `READS` names, with nothing in
// it from an agent. What `ACTS` names it asks for only when a person presses a button for it: no agent gets there.
import { invalid } from "@earendil-works/pi-roam/v1";
import { type Added, serverOf } from "../added.ts";
import type { AppBehind, AppFound, AppSignIn, ServiceTool } from "../contract.ts";
import { isRecord } from "../json.ts";
import { messages } from "../messages.ts";
import { connected, type Opens } from "./added.ts";
import { plain } from "./directory.ts";

const HOST = "mcp.executor.sh";
/** Executor's own app, with which one manages the others: it isn't one of them. */
export const MANAGER = "executor";
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
/** All that Pi asks there by itself. Each only reads. */
const READS = [
	"context.get",
	"appManagement.list",
	"appAccounts.appList",
	"appAccounts.userList",
	"appUi.location",
] as const;
/** What a person's press does there. */
const ACTS = [
	"organization.catalog",
	"apps.install",
	"appAccounts.appConnect",
	"appAccounts.userConnect",
	"accounts.connection",
] as const;
/** What workflows there need (`workflows.ts`): after a yes to an agent's tool, or for a person's press. */
const FLOWS = [
	"appManagement.list",
	"appManagement.source",
	"appManagement.create",
	"appManagement.deploy",
	"appManagement.commit",
	"apps.remove",
	"framework.release",
	"schedules.definitions",
	"schedules.configure",
	"tools.index",
	"workflows.definitions",
	"workflows.list",
	"workflows.start",
	"workflows.terminate",
] as const;
export type FlowPath = (typeof FLOWS)[number];
/** `path`: what stands in the path of its address there. */
export type Input = { readonly path?: object; readonly query?: object; readonly body?: object };
type Ask<Path> = { readonly path: Path; readonly input: Input };
type Read = Ask<(typeof READS)[number]>;
export type Answer = { readonly value: unknown } | { readonly problem: string };
const MOST_APPS = 50;
const READ_MS = 30_000;
/** Executor builds an app before it is there. */
export const ACT_MS = 120_000;
const MOST_FOUND = 20;

export const isExecutor = ({ url }: Pick<Added, "url">): boolean => serverOf(url) === HOST;

/** An app as Executor lists it. Accounts are left out when it didn't say. `everyone`: accounts all who use it share. */
export type SeenApp = Omit<AppBehind, "tools"> & { readonly everyone?: readonly string[] };

type Client = Parameters<Parameters<typeof connected>[2]>[0];
/** The one way there, for paths this file names. The answers come in the order of the questions. */
async function reach(
	client: Client,
	calls: readonly Ask<string>[],
	signal: AbortSignal,
	timeoutMs: number,
): Promise<Answer[]> {
	const asked = calls.map(({ input, path }) => ({ path: `tools.${MANAGER}.${path}`, input }));
	const { structuredContent } = await client.callTool("call", { calls: asked }, { signal, timeoutMs });
	return answersIn(structuredContent, asked.length);
}
function answersIn(content: unknown, many: number): Answer[] {
	const run = isRecord(content) ? content.execution : undefined;
	const answers = isRecord(run) && run.ok === true ? list(run.value) : [];
	return Array.from({ length: many }, (_, at): Answer => {
		const one = answers[at];
		if (one?.ok === true) return { value: one.value };
		const error = isRecord(one?.error) ? one.error : {};
		// What follows is advice for Executor's own tools, not for whoever asked here.
		const said = typeof error.message === "string" ? error.message.split(" Recovery: ")[0] : "";
		return { problem: plain(said, 1500) };
	});
}
/** The team the sign-in is for. Executor fills it in by itself only for some sign-ins of its own app. */
const teamOf = (answer: Answer | undefined): string | undefined =>
	answer && "value" in answer && isRecord(answer.value) && typeof answer.value.organization === "string"
		? answer.value.organization
		: undefined;
const inTeam = (input: Input, organization: string | undefined): Input =>
	organization === undefined ? input : { ...input, path: { organization, ...input.path } };
const TEAM = { path: "context.get", input: {} } as const;

const within = (ms: number, context?: AbortSignal) =>
	context ? AbortSignal.any([context, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);

/** Several calls in a row at one sign-in, in the person's team, for workflows alone. */
export type AskThere = (calls: readonly Ask<FlowPath>[], timeoutMs?: number) => Promise<Answer[]>;
export async function inTeamAt<T>(
	added: Added,
	opens: Opens,
	work: (ask: AskThere) => Promise<T>,
	signal?: AbortSignal,
): Promise<T> {
	return connected(added, opens, async (client) => {
		const [found] = await reach(client, [TEAM], within(READ_MS, signal), READ_MS);
		const team = teamOf(found);
		return work(async (calls, timeoutMs = READ_MS) => {
			if (!calls.every(({ path }) => FLOWS.includes(path))) throw invalid("args", "connections: not about apps");
			return reach(
				client,
				calls.map(({ input, path }) => ({ path, input: inTeam(input, team) })),
				within(timeoutMs, signal),
				timeoutMs,
			);
		});
	});
}

/** A tool in an app: `archive`, or `mail.archive` in a group. */
const TOOL = /^[A-Za-z_]\w{0,99}(?:\.[A-Za-z_]\w{0,99}){0,5}$/;
/** What the page of an app asks of that same app, and nothing else (`pages.ts`). Who may ask, `account.ts` has checked. */
export async function askApp(
	added: Added,
	opens: Opens,
	{ app, input, tool }: { readonly app: string; readonly tool: string; readonly input: object },
	signal?: AbortSignal,
): Promise<Answer> {
	if (!SLUG.test(app) || app === MANAGER || !TOOL.test(tool)) throw invalid("args", "connections: no such tool");
	return connected(added, opens, async (client) => {
		const asked = { calls: [{ path: `tools[${JSON.stringify(app)}].${tool}`, input }] };
		const limits = { signal: within(ACT_MS, signal), timeoutMs: ACT_MS };
		const { structuredContent } = await client.callTool("call", asked, limits);
		// A tool with an approval of its own waits there for an answer that a page can't give.
		if (isRecord(structuredContent) && !isRecord(structuredContent.execution))
			return { problem: "Executor wants this approved first, which only works from a chat" };
		return answersIn(structuredContent, 1)[0] ?? { problem: "" };
	});
}

/** One thing a person asked for, on a page of Pi's. Executor asks nobody first: their press is the yes. */
async function act(
	added: Added,
	opens: Opens,
	path: (typeof ACTS)[number],
	input: Input,
	context?: AbortSignal,
): Promise<unknown> {
	if (!ACTS.includes(path)) throw invalid("args", "connections: not something a person asks for there");
	const answer = await connected(added, opens, async (client) => {
		const [team] = await reach(client, [TEAM], within(READ_MS, context), READ_MS);
		const asked = [{ path, input: inTeam(input, teamOf(team)) }];
		const [one] = await reach(client, asked, within(ACT_MS, context), ACT_MS);
		return one;
	});
	if (answer && "value" in answer) return answer.value;
	const problem = (answer?.problem ?? "").slice(0, 300);
	throw invalid("args", `connections: ${added.title} didn't do it: ${problem}`, {
		message: problem ? messages.message("says", added.title, problem) : messages.message("appRefused", added.title),
	});
}

/** An address of Executor's own to open for a person, `""` for any other. */
function pageOf(url: unknown, ...hosts: readonly string[]): string {
	if (typeof url !== "string" || !URL.canParse(url)) return "";
	const { hostname, href, protocol } = new URL(url);
	const own = hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));
	return protocol === "https:" && own ? href : "";
}

/** Looks in the catalog of Executor. */
export async function findApps(added: Added, opens: Opens, words: string, signal?: AbortSignal): Promise<AppFound[]> {
	const query = { search: words, limit: String(MOST_FOUND) };
	return list(await act(added, opens, "organization.catalog", { query }, signal))
		.slice(0, MOST_FOUND)
		.flatMap(({ description, id, name }) => {
			const title = plain(String(name ?? ""), 80);
			if (typeof id !== "string" || id === "" || id.length > 200 || !title) return [];
			return [{ id, title, about: plain(String(description ?? ""), 200) }];
		});
}

/** Puts an app of the catalog there, and says how it is called in the names of its tools. */
export async function addApp(
	added: Added,
	opens: Opens,
	{ entry, name }: { readonly entry: string; readonly name: string },
	signal?: AbortSignal,
): Promise<string> {
	const app = await act(added, opens, "apps.install", { body: { entry, name } }, signal);
	if (!isRecord(app) || typeof app.slug !== "string" || !SLUG.test(app.slug))
		throw invalid("args", "connections: the service gave no usable answer");
	return app.slug;
}

/** The page where a person signs in to an app, or again with `account`. It is good for half an hour. */
export async function signInAt(
	added: Added,
	opens: Opens,
	{ account, app, everyone, requirement }: AppNeed & { readonly account?: string },
	signal?: AbortSignal,
): Promise<AppSignIn> {
	const answer = await act(
		added,
		opens,
		everyone ? "appAccounts.appConnect" : "appAccounts.userConnect",
		{ path: { app, requirement }, body: account === undefined ? {} : { account } },
		signal,
	);
	const { id, url } = isRecord(answer) ? answer : {};
	const page = pageOf(url, "executor.sh");
	if (typeof id !== "string" || id === "" || !page)
		throw invalid("args", "connections: the service gave no usable answer");
	return { id, url: page };
}
export interface AppNeed {
	/** Executor's own id for the app. */
	readonly app: string;
	readonly requirement: string;
	readonly everyone: boolean;
}

/** Whether a person is through on that page. */
export async function signedInAt(
	added: Added,
	opens: Opens,
	id: string,
	signal?: AbortSignal,
): Promise<"waiting" | "done" | "over"> {
	const answer = await act(added, opens, "accounts.connection", { path: { connection: id } }, signal);
	const state = isRecord(answer) && isRecord(answer.state) ? answer.state : {};
	return state.status === "completed" ? "done" : state.status === "pending" ? "waiting" : "over";
}

/** Each app with the tools it has of its own: `linear_issues_list`, described as "Live Linear (linear). …". */
export function appsOf(tools: readonly ServiceTool[], seen: readonly SeenApp[] = []): AppBehind[] {
	const apps = new Map<string, AppBehind>(seen.map(({ everyone: _, ...app }) => [app.id, { ...app, tools: [] }]));
	for (const { description, name } of tools) {
		const [, title = "", id = ""] = /^\w+ (.{1,200}?) \(([a-z0-9-]{1,63})\)\. /.exec(description) ?? [];
		if (!SLUG.test(id) || !name.startsWith(`${id.replaceAll("-", "_")}_`)) continue;
		const app = apps.get(id) ?? { id, title: plain(title, 80) || id, host: "", tools: [] };
		apps.set(id, { ...app, tools: [...app.tools, name] });
	}
	return [...apps.values()].sort((a, b) => a.title.localeCompare(b.title));
}

export const list = (value: unknown): readonly Record<string, unknown>[] =>
	Array.isArray(value) ? value.filter(isRecord) : [];

const needsOf = (requirements: unknown): Record<string, unknown> =>
	isRecord(requirements) && isRecord(requirements.accounts) ? requirements.accounts : {};

/** Where an app's account goes, as the app says, for its logo. */
function hostOf(requirements: unknown): string {
	for (const one of Object.values(needsOf(requirements))) {
		const definition = isRecord(one) && isRecord(one.definition) ? one.definition : {};
		for (const host of Array.isArray(definition.hosts) ? definition.hosts : [])
			if (typeof host === "string" && /^(?:\*\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host))
				return host.replace("*.", "");
	}
	return "";
}

/** Reads the person's apps and accounts there. `undefined` when the sign-in doesn't reach Executor's own app. */
export async function seenAt(added: Added, opens: Opens, context?: AbortSignal): Promise<SeenApp[] | undefined> {
	const signal = within(READ_MS, context);
	return connected(added, opens, async (client) => {
		const [found] = await reach(client, [TEAM], signal, READ_MS);
		const team = teamOf(found);
		/** The answers in the order of the questions, `undefined` for one that failed. */
		const read = async (calls: readonly Read[]) => {
			if (calls.length === 0 || !calls.every(({ path }) => READS.includes(path))) return [];
			const asked = calls.map(({ input, path }) => ({ path, input: inTeam(input, team) }));
			const answers = await reach(client, asked, signal, READ_MS);
			return answers.map((one) => ("value" in one ? one.value : undefined));
		};
		const [all] = await read([{ path: "appManagement.list", input: {} }]);
		if (!Array.isArray(all)) return undefined;
		const apps = list(all)
			.filter(({ slug }) => typeof slug === "string" && SLUG.test(slug) && slug !== MANAGER)
			.slice(0, MOST_APPS);
		// An app uses accounts of its own, which everybody works with, and those each person brings.
		const linked = await read(
			apps.flatMap(({ id }) =>
				(["appAccounts.appList", "appAccounts.userList"] as const).map((path) => ({
					path,
					input: { path: { app: id } },
				})),
			),
		);
		const of = apps.map((_, at) => [linked[at * 2], linked[at * 2 + 1]]);
		const pages = await read(
			apps.map(({ id }) => ({ path: "appUi.location" as const, input: { path: { app: id } } })),
		);
		return apps.map(({ id, name, requirements, slug }, at) => {
			const links = of[at]!.flatMap(list);
			const known = of[at]!.some((one) => one !== undefined);
			const needs = Object.entries(needsOf(requirements)).filter(([one]) => one.length <= 200);
			const accounts = links.flatMap(({ account, health, requirement, signIn }) => {
				if (!isRecord(account) || typeof account.id !== "string") return [];
				const info = isRecord(health) && isRecord(health.info) ? health.info : {};
				const said = [info.email, info.username, account.label, info.displayName];
				const checks = isRecord(health) ? list(health.apps) : [];
				const check = checks.find(({ app }) => app === id)?.check;
				const refused = isRecord(check) && check.current === true && check.status === "credentials_rejected";
				return [
					{
						id: account.id,
						for: String(requirement ?? ""),
						name: plain(String(said.find((one) => typeof one === "string" && one.trim()) ?? ""), 200),
						again: refused || (isRecord(signIn) && signIn.state === "reconnect"),
					},
				];
			});
			const where = pages[at];
			const page = isRecord(where) && where.status === "ready" ? pageOf(where.url, "executor.website") : "";
			return {
				id: String(slug),
				...(typeof id === "string" ? { app: id } : {}),
				title: plain(String(name ?? ""), 80) || String(slug),
				host: hostOf(requirements),
				...(page ? { page } : {}),
				...(known
					? {
							accounts,
							needs: needs.map(([one]) => one).filter((one) => !links.some((l) => l.requirement === one)),
						}
					: {}),
				everyone: needs.flatMap(([one, need]) => (isRecord(need) && need.scope === "app" ? [one] : [])),
			};
		});
	});
}
