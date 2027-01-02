// Apps of the person's own at Executor: tools, storage, a page, and workflows, which are work in several steps that goes
// on there by itself. Agents write them with tools of the account, under its rules and cards like any other; a person
// does the same from a page. What Executor calls each thing is in its https://app.executor.sh/openapi.json.
import { createHash } from "node:crypto";
import type { JsonValue } from "@earendil-works/pi-roam/v1";
import type { Added } from "../added.ts";
import type { Flow, FlowRun, FlowSchedule, PageAnswer, ServiceTool } from "../contract.ts";
import { type FlowTool, SOURCE_MAX } from "../flows.ts";
import { isRecord } from "../json.ts";
import { EXAMPLES } from "../ready-files.ts";
import type { Opens, OwnTools } from "./added.ts";
import { plain } from "./directory.ts";
import {
	ACT_MS,
	type Answer,
	type AskThere,
	askApp,
	type FlowPath,
	inTeamAt,
	list,
	MANAGER,
	SLUG,
} from "./executor.ts";
import { PAGE_FILE, PageProblem, pageIn } from "./pages.ts";

const MOST_APPS = 50;
const MOST_RUNS = 20;
/** Characters of a result, and of an app's source, that are passed on. */
const MOST_RESULT = 20_000;

const SOURCE = "index.ts";
const PACKAGE = "package.json";
const MOST_FILES = 50;
const MOST_PATH = 200;

/** What went wrong: an agent reads it as the tool's answer, a person on the page. `next` is for the agent alone. */
export class NotDone extends Error {
	readonly next: string;
	constructor(words: string, next = "") {
		super(words.endsWith(".") ? words : `${words}.`);
		this.next = next;
	}
}
const refuse = (words: string, next?: string): never => {
	throw new NotDone(words, next);
};

interface AppThere {
	readonly id: string;
	readonly slug: string;
	readonly title: string;
}
async function appsThere(ask: AskThere): Promise<AppThere[]> {
	const [all] = await ask([{ path: "appManagement.list", input: {} }]);
	if (!all || !("value" in all) || !Array.isArray(all.value))
		return refuse(
			"Pi can't see the apps at Executor. The person has to sign in again under Connections and choose All apps on Executor's page",
		);
	return list(all.value).flatMap(({ id, name, slug }) =>
		typeof id === "string" && typeof slug === "string" && SLUG.test(slug) && slug !== MANAGER
			? [{ id, slug, title: plain(String(name ?? ""), 80) || slug }]
			: [],
	);
}
async function appCalled(ask: AskThere, slug: unknown): Promise<AppThere> {
	const found = (await appsThere(ask)).find((app) => app.slug === slug);
	return found ?? refuse(`There is no app "${plain(slug, 63)}" at Executor`, "app_list has the names.");
}
const answerOf = (answer: Answer | undefined): unknown => (answer && "value" in answer ? answer.value : undefined);
/** The one answer that has to be there. */
async function must(ask: AskThere, path: FlowPath, input: object, timeoutMs?: number): Promise<unknown> {
	const [answer] = await ask([{ path, input }], timeoutMs);
	if (answer && "value" in answer) return answer.value;
	return refuse(answer?.problem || "Executor gave no usable answer");
}

const STATUS: Record<string, FlowRun["status"]> = {
	queued: "waiting",
	waiting: "waiting",
	paused: "waiting",
	waitingForPause: "waiting",
	running: "running",
	complete: "done",
	errored: "failed",
	terminated: "stopped",
};
const textOf = (value: unknown): string => (typeof value === "string" ? value : (JSON.stringify(value) ?? ""));

/** A result as text, short enough. Lists and texts in it get shorter, so that what is left can still be read as JSON. */
export function shortened(output: unknown, most: number): { readonly result: string; readonly cut?: true } {
	const whole = textOf(output);
	if (whole.length <= most) return { result: whole };
	if (typeof output !== "string")
		for (const [items, letters] of [
			[20, 400],
			[5, 200],
			[2, 80],
		] as const) {
			const less = (value: unknown): unknown =>
				typeof value === "string"
					? value.length > letters
						? `${value.slice(0, letters)}…`
						: value
					: Array.isArray(value)
						? value.slice(0, items).map(less)
						: isRecord(value)
							? Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, less(inner)]))
							: value;
			const result = JSON.stringify(less(output));
			if (result.length <= most) return { result, cut: true };
		}
	return { result: whole.slice(0, most), cut: true };
}
function runOf(one: Record<string, unknown>, most = MOST_RESULT): FlowRun[] {
	const { createdAt, error, failure, id, output, status, workflow } = one;
	const known = STATUS[String(status)];
	if (typeof id !== "string" || known === undefined) return [];
	const said = isRecord(failure) ? failure : {};
	return [
		{
			id,
			workflow: String(workflow ?? ""),
			at: String(createdAt ?? ""),
			status: known,
			...(known === "done" ? shortened(output, most) : {}),
			...(known === "failed"
				? { step: plain(said.step, 200), error: plain(said.message, 1000) || plain(error, 100) }
				: {}),
		},
	];
}

/** What an app declares, with what was chosen for it: nothing runs before somebody switches it on. */
function schedulesOf(declared: unknown): FlowSchedule[] {
	return list(declared).flatMap(({ name, scope, settings, timing }) => {
		if (typeof name !== "string" || !isRecord(timing)) return [];
		const own = isRecord(settings) ? settings : {};
		const calendar = isRecord(timing.calendar) ? timing.calendar : {};
		const on = own.enabled === true;
		return [
			{
				name,
				mine: scope !== "app",
				cron: plain(calendar.expression, 200),
				zone: plain(calendar.timezone, 60) || "UTC",
				every: Number(timing.milliseconds ?? 0) || 0,
				on,
				next: on && typeof own.nextAt === "string" ? own.nextAt : "",
			},
		];
	});
}

const FLOWS = "workflows.definitions";
const TIMES = "schedules.definitions";
/** The apps among these that have workflows. One that can't be loaded has none. */
async function flowsOf(ask: AskThere, apps: readonly AppThere[], most: number): Promise<Flow[]> {
	const some = apps.slice(0, MOST_APPS);
	if (some.length === 0) return [];
	const declared = await ask(some.map(({ id }) => ({ path: FLOWS, input: { path: { app: id } } })));
	const having = some.flatMap((app, at) => {
		const workflows = list(answerOf(declared[at])).flatMap(({ description, inputSchema, name }) =>
			typeof name === "string"
				? [
						{
							name,
							about: plain(description, 500),
							input: (isRecord(inputSchema) ? inputSchema : {}) as Record<string, JsonValue>,
						},
					]
				: [],
		);
		return workflows.length > 0 ? [{ app, workflows }] : [];
	});
	if (having.length === 0) return [];
	const more = await ask(
		having.flatMap(({ app: { id } }) => [
			{ path: TIMES, input: { path: { app: id } } },
			{ path: "workflows.list", input: { path: { app: id }, query: { limit: String(most) } } },
		]),
	);
	return having.map(({ app, workflows }, at) => {
		const [times, runs] = more.slice(at * 2, at * 2 + 2).map(answerOf);
		return {
			id: app.slug,
			title: app.title,
			workflows,
			schedules: schedulesOf(times),
			runs: list(isRecord(runs) ? runs.items : [])
				.flatMap((one) => runOf(one, 4000))
				.sort((a, b) => b.at.localeCompare(a.at)),
		};
	});
}

/** The first thing that doesn't fit, `""` for none. Executor itself only says that something went wrong. */
export function misfit(schema: unknown, input: unknown): string {
	if (!isRecord(schema)) return "";
	if (!isRecord(input)) return "The input has to be an object";
	const properties = isRecord(schema.properties) ? schema.properties : {};
	for (const name of Array.isArray(schema.required) ? schema.required : [])
		if (input[String(name)] === undefined) return `${name} is missing`;
	for (const [name, value] of Object.entries(input)) {
		const own = Object.hasOwn(properties, name) ? properties[name] : undefined;
		const type = isRecord(own) ? own.type : undefined;
		const is = Array.isArray(value) ? "array" : value === null ? "null" : typeof value;
		const fits =
			typeof type !== "string" || type === is || (type === "integer" && is === "number" && Number.isInteger(value));
		if (!fits)
			return `${name} has to be ${type === "integer" || type === "array" || type === "object" ? "an" : "a"} ${type}`;
	}
	return "";
}

interface File {
	readonly path: string;
	readonly [key: string]: unknown;
}
/** Where a file may go: in the app, and not where Executor or Pi puts something of its own. */
const misplaced = (path: string): boolean =>
	path.length > MOST_PATH ||
	!/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(path) ||
	path === PACKAGE ||
	path.split("/").includes("node_modules");
const filesOf = (value: unknown): File[] => list(value).filter((one): one is File => typeof one.path === "string");

async function sourceOf(ask: AskThere, app: AppThere): Promise<{ readonly revision: string; readonly files: File[] }> {
	return sourceIn(await must(ask, "appManagement.source", { path: { app: app.id } }));
}
function sourceIn(source: unknown): { readonly revision: string; readonly files: File[] } {
	const { files, revision } = isRecord(source) ? source : {};
	const commit = isRecord(revision) ? revision.commit : undefined;
	if (typeof commit !== "string") return refuse("Executor gave no usable answer");
	return { revision: commit, files: filesOf(files) };
}
const deploy = (ask: AskThere, app: string, body: object) =>
	must(ask, "appManagement.deploy", { path: { app }, body }, ACT_MS);

/** Executor looks into an app only once each account it needs is there. It is built by then, so all is well so far. */
const waitsForAccount = (problem: string): boolean => problem.startsWith("AccountRequired");
/** An app counts only when Executor can load it: it also takes one that can't, and says nothing. */
async function loads(ask: AskThere, app: string): Promise<string> {
	const [flows, times] = await ask([
		{ path: FLOWS, input: { path: { app } } },
		{ path: TIMES, input: { path: { app } } },
	]);
	for (const one of [flows, times]) if (!one || "problem" in one) return one?.problem || "Executor can't load it";
	return "";
}

interface Save {
	readonly app?: string;
	readonly revision?: string;
	readonly name?: string;
	/** What is new or different. All other files of the app stay. */
	readonly files: readonly File[];
	readonly removed: readonly string[];
}
const pageOf = (files: readonly File[]): string | undefined => {
	try {
		return pageIn(files);
	} catch (error) {
		if (error instanceof PageProblem) return refuse(error.message);
		throw error;
	}
};
/** The files as they will be, `written` in place of the ones with the same path. */
function together(old: readonly File[], { files: written, removed }: Save): File[] {
	const paths = written.map(({ path }) => path);
	const wrong = [...paths, ...removed].find(misplaced);
	if (wrong !== undefined)
		return refuse(
			`"${plain(wrong, MOST_PATH)}" can't be written`,
			`Paths go from the app's root, such as ${SOURCE} or workflows/digest.ts. Pi writes ${PACKAGE}.`,
		);
	const twice = paths.find((path, at) => paths.indexOf(path) !== at || removed.includes(path));
	if (twice !== undefined) return refuse(`"${twice}" is in there twice`);
	const missing = removed.find((path) => !old.some((file) => file.path === path));
	if (missing !== undefined) return refuse(`There is no file "${missing}" to remove`);
	const all = [...old.filter(({ path }) => !paths.includes(path) && !removed.includes(path)), ...written];
	if (!all.some(({ path }) => path === SOURCE)) return refuse(`There has to be an ${SOURCE}`);
	pageOf(all);
	return all;
}
/** Writes a new app, or another version of one. When the new one doesn't work, all is as it was before. */
async function save(ask: AskThere, given: Save): Promise<AppThere> {
	const { app: slug, name, revision } = given;
	if (slug === undefined) {
		if (given.files.length === 0) return refuse("There are no files in it");
		const own = together([], given);
		if (!name) return refuse("A new app needs a name");
		const release = await must(ask, "framework.release", {});
		const version = isRecord(release) ? release.version : undefined;
		if (typeof version !== "string") return refuse("Executor didn't say which version of its framework it runs");
		const about = { private: true, type: "module", dependencies: { apps: version } };
		const files = [...own, { path: PACKAGE, content: `${JSON.stringify(about, null, "\t")}\n` }];
		const made = await must(ask, "appManagement.create", { body: { name, files } }, ACT_MS);
		const { id, slug: called } = isRecord(made) ? made : {};
		if (typeof id !== "string" || typeof called !== "string") return refuse("Executor gave no usable answer");
		const app = { id, slug: called, title: name };
		let problem: string;
		try {
			await deploy(ask, id, { commit: (await sourceOf(ask, app)).revision });
			problem = await loads(ask, id);
		} catch (error) {
			if (!(error instanceof NotDone)) throw error;
			problem = error.message;
		}
		if (problem === "" || waitsForAccount(problem)) return app;
		const [gone] = await ask([{ path: "apps.remove", input: { path: { app: id } } }]);
		const left = gone && "value" in gone ? "" : ` The unfinished app "${called}" is still at Executor.`;
		return refuse(`It didn't work, so nothing was made.${left} Executor says: ${problem}`);
	}
	const app = await appCalled(ask, slug);
	const old = await sourceOf(ask, app);
	if (revision !== old.revision)
		return refuse(
			`"${slug}" is another version now than the one you read`,
			"Read it again with app_read and change that one.",
		);
	const files = together(old.files, given);
	let problem: string;
	try {
		await deploy(ask, app.id, { files });
		problem = await loads(ask, app.id);
		if (problem === "" || waitsForAccount(problem))
			await must(ask, "appManagement.commit", {
				path: { app: app.id },
				body: { expected: old.revision, message: "Changed from Pi", files },
			});
	} catch (error) {
		if (!(error instanceof NotDone)) throw error;
		problem = error.message;
	}
	if (problem !== "" && !waitsForAccount(problem)) {
		await deploy(ask, app.id, { commit: old.revision });
		return refuse(`It didn't work, so the version from before runs on. Executor says: ${problem}`);
	}
	return app;
}

/** An app whose files can't be read has no page for Pi. */
const hasPage = async (ask: AskThere, app: AppThere): Promise<boolean> =>
	(await filesAt(ask, app)).some(({ path }) => path === PAGE_FILE);
async function filesAt(ask: AskThere, { id }: AppThere): Promise<File[]> {
	const [source] = await ask([{ path: "appManagement.source", input: { path: { app: id } } }]);
	const there = answerOf(source);
	return filesOf(isRecord(there) ? there.files : []);
}
/** The workflows that the app's own code starts, as in `ctx.workflows.start({ workflow: "deliver", ... })`. */
export function startedIn(files: readonly File[]): ReadonlySet<string> {
	const starts = /\bworkflows\s*\.\s*start\s*\(\s*\{[^;]{0,500}?\bworkflow\s*:\s*["'`]([^"'`]+)["'`]/g;
	return new Set(
		files.flatMap(({ content }) =>
			typeof content === "string" ? [...content.matchAll(starts)].map(([, name = ""]) => name) : [],
		),
	);
}
const needsInput = (schema: Record<string, unknown>): boolean =>
	Array.isArray(schema.required) && schema.required.length > 0;
const nothingIn = ({ slug, title }: AppThere): Flow => ({
	id: slug,
	title,
	workflows: [],
	schedules: [],
	runs: [],
});

/** The page of an app, for the person who opens it, and which of its tools only read. */
export const pageAt = (
	added: Added,
	opens: Opens,
	slug: string,
	signal?: AbortSignal,
): Promise<{ readonly html: string; readonly version: string; readonly reads: ReadonlySet<string> }> =>
	inTeamAt(
		added,
		opens,
		async (ask) => {
			const app = await appCalled(ask, slug);
			const input = { path: { app: app.id } };
			// Asked at once: a person waits for this.
			const [source, index] = await ask([
				{ path: "appManagement.source", input },
				{ path: "tools.index", input },
			]);
			if (source && "problem" in source) refuse(source.problem || "Executor gave no usable answer");
			const { files, revision } = sourceIn(answerOf(source));
			const html = pageOf(files) ?? refuse(`"${slug}" has no page`);
			const there = answerOf(index);
			// As its code has each tool, whatever Executor lists for agents. Without an answer, each may change something.
			const reads = (isRecord(there) && Array.isArray(there.items) ? there.items : []).flatMap((tool) =>
				isRecord(tool) && tool.readOnly === true && typeof tool.name === "string" ? [tool.name] : [],
			);
			return { html, version: revision, reads: new Set(reads) };
		},
		signal,
	);
/** What that page asks of its app. */
export async function pageCall(
	added: Added,
	opens: Opens,
	what: Parameters<typeof askApp>[2],
	signal?: AbortSignal,
): Promise<PageAnswer> {
	const answer = await askApp(added, opens, what, signal);
	if ("value" in answer) return { kind: "done", value: answer.value as JsonValue };
	return { kind: "failed", problem: answer.problem || "Executor gave no usable answer" };
}

/** What a person does from a page, and what an agent's tools do after the rules and the person's yes. */
export const flowsAt = (added: Added, opens: Opens, app?: string, signal?: AbortSignal): Promise<Flow[]> =>
	inTeamAt(
		added,
		opens,
		async (ask) => {
			const all = await appsThere(ask);
			if (app === undefined) return flowsOf(ask, all, MOST_RUNS);
			const one = all.find(({ slug }) => slug === app);
			if (!one) return [];
			const [flow] = await flowsOf(ask, [one], MOST_RUNS);
			const files = await filesAt(ask, one);
			const page = files.some(({ path }) => path === PAGE_FILE);
			if (!flow) return page ? [{ ...nothingIn(one), page }] : [];
			const started = startedIn(files);
			const workflows = flow.workflows.map((each) =>
				started.has(each.name) && needsInput(each.input) ? { ...each, inner: true } : each,
			);
			return [{ ...flow, workflows, page }];
		},
		signal,
	);

export const startFlow = (
	added: Added,
	opens: Opens,
	{ app: slug, input, workflow }: { readonly app: string; readonly workflow: string; readonly input: unknown },
	signal?: AbortSignal,
): Promise<FlowRun> =>
	inTeamAt(
		added,
		opens,
		async (ask) => {
			const app = await appCalled(ask, slug);
			const [flow] = await flowsOf(ask, [app], 1);
			const one = flow?.workflows.find(({ name }) => name === workflow);
			if (!one)
				return refuse(
					flow
						? `"${slug}" has no workflow "${plain(workflow, 200)}", but: ${flow.workflows.map(({ name }) => name).join(", ")}`
						: `"${slug}" has no workflows, or Executor can't load it`,
				);
			const wrong = misfit(one.input, input);
			if (wrong) return refuse(`${wrong}. Nothing was started`);
			const run = await must(ask, "workflows.start", { path: { app: app.id }, body: { workflow, input } });
			return (isRecord(run) ? runOf(run) : [])[0] ?? refuse("Executor gave no usable answer");
		},
		signal,
	);

export const stopFlow = (
	added: Added,
	opens: Opens,
	{ app: slug, run }: { readonly app: string; readonly run: string },
	signal?: AbortSignal,
): Promise<FlowRun> =>
	inTeamAt(
		added,
		opens,
		async (ask) => {
			const { id } = await appCalled(ask, slug);
			const now = await must(ask, "workflows.terminate", { path: { app: id, run } });
			return (isRecord(now) ? runOf(now) : [])[0] ?? refuse("Executor gave no usable answer");
		},
		signal,
	);

interface Timed {
	readonly app: string;
	readonly schedule: string;
	readonly on: boolean;
}
async function setTime(ask: AskThere, app: AppThere, { name, mine }: FlowSchedule, on: boolean): Promise<void> {
	await must(ask, "schedules.configure", {
		path: { app: app.id, name },
		body: { enabled: on, scope: mine ? "user" : "app" },
	});
}
export const timeFlow = (
	added: Added,
	opens: Opens,
	{ app: slug, on, schedule }: Timed,
	signal?: AbortSignal,
): Promise<FlowSchedule> =>
	inTeamAt(
		added,
		opens,
		async (ask) => {
			const app = await appCalled(ask, slug);
			const read = async () =>
				(await flowsOf(ask, [app], 1))[0]?.schedules.find(({ name }) => name === schedule) ??
				refuse(`"${slug}" has no schedule "${plain(schedule, 200)}"`);
			await setTime(ask, app, await read(), on);
			return read();
		},
		signal,
	);

export const removeFlow = (added: Added, opens: Opens, slug: string, signal?: AbortSignal): Promise<string> =>
	inTeamAt(
		added,
		opens,
		async (ask) => {
			const app = await appCalled(ask, slug);
			// Only what agents write: an app from Executor's catalog isn't deleted from here.
			if ((await flowsOf(ask, [app], 1)).length === 0 && !(await hasPage(ask, app)))
				return refuse(
					`"${slug}" has no workflows and no page, or Executor can't load it. Only Executor's own page deletes it`,
				);
			await must(ask, "apps.remove", { path: { app: app.id } });
			return app.title;
		},
		signal,
	);

const APP = {
	type: "string",
	maxLength: 63,
	description: 'The app\'s name as app_list has it, such as "daily-digest".',
};
const tool = (
	name: FlowTool,
	title: string,
	description: string,
	reads: boolean,
	properties: Record<string, JsonValue>,
	required: readonly string[] = [],
): ServiceTool => {
	const inputSchema = { type: "object", properties, required: [...required], additionalProperties: false } as const;
	return {
		name,
		title,
		description,
		inputSchema: inputSchema as unknown as ServiceTool["inputSchema"],
		reads,
		...(reads ? {} : { group: "write" as const }),
		mark: createHash("sha256")
			.update(JSON.stringify([name, title, description, inputSchema, reads]))
			.digest("base64url"),
	};
};

const TOOLS: readonly ServiceTool[] = [
	tool(
		"app_list",
		"List apps and workflows",
		"The person's apps at Executor. For those with workflows, which is work in several steps that goes on there without a chat: the input each takes, the schedules, and how the latest runs went. The others by name.",
		true,
		{},
	),
	tool(
		"app_read",
		"Read an app",
		"One app: its workflows, its files with the revision you need to change it, its schedules, and the latest runs with their results or what went wrong.",
		true,
		{ app: APP },
		["app"],
	),
	tool(
		"app_save",
		"Write an app or workflow",
		"Makes a new app at Executor, or changes one: with a page the person uses inside Pi, with tools and storage, or with workflows that go on by themselves. Read the skill first, executor-pages for an app with a page, executor-workflows for a workflow: it has the form the code needs. Put each part into a file of its own. The person sees all you write before anything happens. If it doesn't load there, nothing changes and you read why. Schedules in the code are off until workflow_schedule switches them on.",
		false,
		{
			name: {
				type: "string",
				minLength: 1,
				maxLength: 80,
				description: "What a new one is called. Left out for a change.",
			},
			app: { ...APP, description: "The app to change, as app_list names it. Left out: a new one." },
			revision: { type: "string", maxLength: 80, description: "For a change: the revision app_read gave you." },
			does: {
				type: "string",
				minLength: 1,
				maxLength: 600,
				description:
					"For the person: what it does and with which apps, or what is different now. Two or three plain sentences without code.",
			},
			files: {
				type: "array",
				minItems: 1,
				maxItems: MOST_FILES,
				description:
					"The files that are new or different, each one whole. For a change, files you leave out stay as they are.",
				items: {
					type: "object",
					properties: {
						path: {
							type: "string",
							minLength: 1,
							maxLength: MOST_PATH,
							description: "From the app's root: index.ts, workflows/digest.ts, page/index.html.",
						},
						content: { type: "string", minLength: 1, maxLength: SOURCE_MAX, description: "All that is in it." },
					},
					required: ["path", "content"],
					additionalProperties: false,
				},
			},
			example: {
				type: "string",
				enum: Object.keys(EXAMPLES),
				description:
					"Start from a ready app. `files` then holds only what is to be different, or nothing. With `app`: brings one made from it to the newest version, and changes made to it since are kept only where `files` has them. inbox: a mail client for Gmail in the manner of Superhuman, with keys for all it does (J, K, Enter, E, N, R, C, Z, /), notes, and sending that can be undone.",
			},
			removed: {
				type: "array",
				maxItems: MOST_FILES,
				items: { type: "string", minLength: 1, maxLength: MOST_PATH },
				description: "For a change: paths of files that go.",
			},
		},
		["does"],
	),
	tool(
		"workflow_start",
		"Start a workflow",
		"Starts a workflow at Executor now. It goes on there by itself: look with app_read how it went.",
		false,
		{
			app: APP,
			workflow: { type: "string", minLength: 1, maxLength: 200, description: "Its name in the app." },
			input: {
				type: "object",
				description: "What it gets, in the form app_list shows.",
				additionalProperties: true,
			},
		},
		["app", "workflow", "input"],
	),
	tool(
		"workflow_stop",
		"Stop a run",
		"Stops one run of a workflow that still goes on. What it did until then stays done.",
		false,
		{ app: APP, run: { type: "string", minLength: 1, maxLength: 200, description: "The run's id." } },
		["app", "run"],
	),
	tool(
		"workflow_schedule",
		"Switch a schedule",
		"Switches a schedule of an app on or off. The times stand in the app's code: change them with app_save.",
		false,
		{
			app: APP,
			schedule: { type: "string", minLength: 1, maxLength: 200, description: "The schedule's name in the app." },
			on: { type: "boolean", description: "Whether it runs from now on." },
		},
		["app", "schedule", "on"],
	),
	tool(
		"app_delete",
		"Delete an app",
		"Deletes an app with a page or workflows at Executor: all of its page, workflows, schedules, runs and data. It can't be undone. Only when the person asked for exactly that.",
		false,
		{ app: APP },
		["app"],
	),
];

const said = (value: unknown): Record<string, unknown> => ({
	content: [{ type: "text", text: JSON.stringify(value) }],
	structuredContent: value,
});
const failed = (text: string): Record<string, unknown> => ({ content: [{ type: "text", text }], isError: true });

async function run(
	added: Added,
	opens: Opens,
	name: string,
	args: Record<string, unknown>,
	signal?: AbortSignal,
): Promise<unknown> {
	const text = (key: string): string => (typeof args[key] === "string" ? args[key] : "");
	const app = text("app");
	switch (name) {
		case "app_list": {
			return inTeamAt(
				added,
				opens,
				async (ask) => {
					const all = await appsThere(ask);
					const apps = await flowsOf(ask, all, MOST_RUNS);
					return {
						// The results are for whoever reads one.
						apps: apps.map((one) => ({
							...one,
							runs: one.runs.slice(0, 5).map(({ result: _, ...run }) => run),
						})),
						others: all
							.filter(({ slug }) => !apps.some(({ id }) => id === slug))
							.map(({ slug, title }) => ({ id: slug, title })),
					};
				},
				signal,
			);
		}
		case "app_read":
			return inTeamAt(
				added,
				opens,
				async (ask) => {
					const there = await appCalled(ask, app);
					const [flow] = await flowsOf(ask, [there], MOST_RUNS);
					const { files, revision } = await sourceOf(ask, there);
					let left = SOURCE_MAX;
					return {
						...(flow ?? { ...nothingIn(there), problem: await loads(ask, there.id) }),
						revision,
						// A file comes whole or as its name alone: half of one would be saved as half.
						files: files
							.toSorted((a, b) => Number(b.path === SOURCE) - Number(a.path === SOURCE))
							.map(({ content, encoding, path }) => {
								if (typeof content !== "string" || encoding !== undefined || content.length > left)
									return { path, note: "Too long or no text: it can't be shown here. Leave it as it is." };
								left -= content.length;
								return { path, content };
							}),
					};
				},
				signal,
			);
		case "app_save": {
			const made = await inTeamAt(
				added,
				opens,
				async (ask) => {
					const at = await save(ask, {
						files: filesOf(args.files).map(({ content, path }) => ({ path, content: String(content) })),
						removed: Array.isArray(args.removed) ? args.removed.map(String) : [],
						...(app ? { app, revision: text("revision") } : { name: text("name") }),
					});
					const problem = await loads(ask, at.id);
					const [flow = nothingIn(at)] = await flowsOf(ask, [at], 1);
					return { flow, page: await hasPage(ask, at), waits: waitsForAccount(problem) };
				},
				signal,
			);
			const show = `Show it with mcp__pi_connections__show_apps and the title alone${made.page ? ": its page is on that card" : ""}.`;
			if (made.waits)
				return {
					id: made.flow.id,
					title: made.flow.title,
					next: `It is saved and waits for an account. Call mcp__pi_connections__connect_app with the app's title. Then look with app_read: only now Executor says whether it loads. ${show}`,
				};
			return {
				...made.flow,
				next: `${made.flow.schedules.length > 0 ? "Schedules are off until workflow_schedule switches them on. " : ""}${show}`,
			};
		}
		case "workflow_start":
			return startFlow(added, opens, { app, workflow: text("workflow"), input: args.input }, signal);
		case "workflow_stop":
			return stopFlow(added, opens, { app, run: text("run") }, signal);
		case "workflow_schedule":
			return timeFlow(added, opens, { app, schedule: text("schedule"), on: args.on === true }, signal);
		case "app_delete":
			return { deleted: await removeFlow(added, opens, app, signal) };
		default:
			return refuse("There is no such tool");
	}
}

export const FLOW_TOOLS: OwnTools = {
	tools: TOOLS,
	run: async (added, opens, name, args, signal) => {
		try {
			return said(await run(added, opens, name, args, signal));
		} catch (error) {
			if (error instanceof NotDone) return failed(`${error.message} ${error.next}`.trim());
			throw error;
		}
	},
};
