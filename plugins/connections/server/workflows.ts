// Workflows at Executor: work in several steps that goes on there by itself. Each lives in an app of the person's, so
// making one means writing an app. Agents get these as tools of the account, under its rules and cards like any other;
// a person does the same from a page. What Executor calls each thing is in its https://app.executor.sh/openapi.json.
import { createHash } from "node:crypto";
import type { JsonValue } from "@earendil-works/pi-roam/v1";
import type { Added } from "../added.ts";
import type { Flow, FlowRun, FlowSchedule, ServiceTool } from "../contract.ts";
import type { FlowTool } from "../flows.ts";
import { isRecord } from "../json.ts";
import type { Opens, OwnTools } from "./added.ts";
import { plain } from "./directory.ts";
import { ACT_MS, type Answer, type AskThere, type FlowPath, inTeamAt, list, MANAGER, SLUG } from "./executor.ts";

const MOST_APPS = 50;
const MOST_RUNS = 20;
/** Characters of a result, and of an app's source, that are passed on. */
const MOST_RESULT = 20_000;
const MOST_SOURCE = 200_000;
const SOURCE = "index.ts";
const PACKAGE = "package.json";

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
	return found ?? refuse(`There is no app "${plain(slug, 63)}" at Executor`, "workflow_list has the names.");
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
			...(known === "done" ? { result: textOf(output).slice(0, most) } : {}),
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
const filesOf = (value: unknown): File[] => list(value).filter((one): one is File => typeof one.path === "string");

async function sourceOf(ask: AskThere, app: AppThere): Promise<{ readonly revision: string; readonly files: File[] }> {
	const source = await must(ask, "appManagement.source", { path: { app: app.id } });
	const { files, revision } = isRecord(source) ? source : {};
	const commit = isRecord(revision) ? revision.commit : undefined;
	if (typeof commit !== "string") return refuse("Executor gave no usable answer");
	return { revision: commit, files: filesOf(files) };
}
const deploy = (ask: AskThere, app: string, body: object) =>
	must(ask, "appManagement.deploy", { path: { app }, body }, ACT_MS);

/** An app counts only when Executor can load it: it also takes one that can't, and says nothing. */
async function loads(ask: AskThere, app: string): Promise<string> {
	const [flows, times] = await ask([
		{ path: FLOWS, input: { path: { app } } },
		{ path: TIMES, input: { path: { app } } },
	]);
	for (const one of [flows, times]) if (!one || "problem" in one) return one?.problem || "Executor can't load it";
	return list(answerOf(flows)).length > 0 ? "" : "There is no workflow in it";
}

interface Save {
	readonly app?: string;
	readonly revision?: string;
	readonly name?: string;
	readonly code: string;
}
/** Writes a new app, or another version of one. When the new one doesn't work, all is as it was before. */
async function save(ask: AskThere, { app: slug, code, name, revision }: Save): Promise<AppThere> {
	if (slug === undefined) {
		if (!name) return refuse("A new workflow needs a name");
		const release = await must(ask, "framework.release", {});
		const version = isRecord(release) ? release.version : undefined;
		if (typeof version !== "string") return refuse("Executor didn't say which version of its framework it runs");
		const about = { private: true, type: "module", dependencies: { apps: version } };
		const files = [
			{ path: SOURCE, content: code },
			{ path: PACKAGE, content: `${JSON.stringify(about, null, "\t")}\n` },
		];
		const made = await must(ask, "appManagement.create", { body: { name, files } }, ACT_MS);
		const { id, slug: own } = isRecord(made) ? made : {};
		if (typeof id !== "string" || typeof own !== "string") return refuse("Executor gave no usable answer");
		const app = { id, slug: own, title: name };
		let problem: string;
		try {
			await deploy(ask, id, { commit: (await sourceOf(ask, app)).revision });
			problem = await loads(ask, id);
		} catch (error) {
			if (!(error instanceof NotDone)) throw error;
			problem = error.message;
		}
		if (problem === "") return app;
		const [gone] = await ask([{ path: "apps.remove", input: { path: { app: id } } }]);
		const left = gone && "value" in gone ? "" : ` The unfinished app "${own}" is still at Executor.`;
		return refuse(`It didn't work, so nothing was made.${left} Executor says: ${problem}`);
	}
	const app = await appCalled(ask, slug);
	const old = await sourceOf(ask, app);
	if (revision !== old.revision)
		return refuse(
			`"${slug}" is another version now than the one you read`,
			"Read it again with workflow_read and change that one.",
		);
	const files = [...old.files.filter(({ path }) => path !== SOURCE), { path: SOURCE, content: code }];
	let problem: string;
	try {
		await deploy(ask, app.id, { files });
		problem = await loads(ask, app.id);
		if (problem === "")
			await must(ask, "appManagement.commit", {
				path: { app: app.id },
				body: { expected: old.revision, message: "Changed from Pi", files },
			});
	} catch (error) {
		if (!(error instanceof NotDone)) throw error;
		problem = error.message;
	}
	if (problem !== "") {
		await deploy(ask, app.id, { commit: old.revision });
		return refuse(`It didn't work, so the version from before runs on. Executor says: ${problem}`);
	}
	return app;
}

/** What a person does from a page, and what an agent's tools do after the rules and the person's yes. */
export const flowsAt = (added: Added, opens: Opens, app?: string, signal?: AbortSignal): Promise<Flow[]> =>
	inTeamAt(
		added,
		opens,
		async (ask) => {
			const all = await appsThere(ask);
			return flowsOf(ask, app === undefined ? all : all.filter(({ slug }) => slug === app), MOST_RUNS);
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
			// Only what this is about: an app without workflows isn't deleted from here.
			if ((await flowsOf(ask, [app], 1)).length === 0)
				return refuse(`"${slug}" has no workflows, or Executor can't load it. Only Executor's own page deletes it`);
			await must(ask, "apps.remove", { path: { app: app.id } });
			return app.title;
		},
		signal,
	);

const APP = {
	type: "string",
	maxLength: 63,
	description: 'The app\'s name as workflow_list has it, such as "daily-digest".',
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
		"workflow_list",
		"List workflows",
		"The person's workflows at Executor: work in several steps that goes on there without a chat. For each app its workflows with the input they take, its schedules, and how the latest runs went.",
		true,
		{},
	),
	tool(
		"workflow_read",
		"Read a workflow",
		"One app: its workflows, its code with the revision you need to change it, its schedules, and the latest runs with their results or what went wrong.",
		true,
		{ app: APP },
		["app"],
	),
	tool(
		"workflow_save",
		"Write a workflow",
		"Makes a new workflow at Executor, or changes one. Read the skill on workflows first: it has the form the code needs. The person sees all of the code before anything happens. If it doesn't load there, nothing changes and you read why. Schedules in the code are off until workflow_schedule switches them on.",
		false,
		{
			name: {
				type: "string",
				minLength: 1,
				maxLength: 80,
				description: "What a new one is called. Left out for a change.",
			},
			app: { ...APP, description: "The app to change, as workflow_list names it. Left out: a new one." },
			revision: { type: "string", maxLength: 80, description: "For a change: the revision workflow_read gave you." },
			does: {
				type: "string",
				minLength: 1,
				maxLength: 600,
				description:
					"For the person: what it does and with which apps, or what is different now. Two or three plain sentences without code.",
			},
			code: {
				type: "string",
				minLength: 1,
				maxLength: MOST_SOURCE,
				description: "The whole index.ts of the app, in TypeScript.",
			},
		},
		["does", "code"],
	),
	tool(
		"workflow_start",
		"Start a workflow",
		"Starts a workflow at Executor now. It goes on there by itself: look with workflow_read how it went.",
		false,
		{
			app: APP,
			workflow: { type: "string", minLength: 1, maxLength: 200, description: "Its name in the app." },
			input: {
				type: "object",
				description: "What it gets, in the form workflow_list shows.",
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
		"Switches a schedule of an app on or off. The times stand in the app's code: change them with workflow_save.",
		false,
		{
			app: APP,
			schedule: { type: "string", minLength: 1, maxLength: 200, description: "The schedule's name in the app." },
			on: { type: "boolean", description: "Whether it runs from now on." },
		},
		["app", "schedule", "on"],
	),
	tool(
		"workflow_delete",
		"Delete a workflow",
		"Deletes an app with workflows at Executor: all of its workflows, schedules, runs and data. It can't be undone. Only when the person asked for exactly that.",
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
		case "workflow_list": {
			const apps = await flowsAt(added, opens, undefined, signal);
			// The results are for whoever reads one.
			return {
				apps: apps.map((one) => ({ ...one, runs: one.runs.slice(0, 5).map(({ result: _, ...run }) => run) })),
			};
		}
		case "workflow_read":
			return inTeamAt(
				added,
				opens,
				async (ask) => {
					const there = await appCalled(ask, app);
					const [flow] = await flowsOf(ask, [there], MOST_RUNS);
					const { files, revision } = await sourceOf(ask, there);
					const code = files.find(({ path }) => path === SOURCE)?.content;
					// Half a file would be saved as half a file.
					if (typeof code !== "string" || code.length > MOST_SOURCE)
						return refuse(
							`The code of "${app}" can't be shown here. The person changes it on Executor's own page`,
						);
					return {
						...(flow ?? { id: there.slug, title: there.title, workflows: [], schedules: [], runs: [] }),
						revision,
						code,
						otherFiles: files
							.filter(({ path }) => path !== SOURCE)
							.map(({ content, path }) => ({
								path,
								...(typeof content === "string" && content.length <= MOST_RESULT ? { content } : {}),
							})),
					};
				},
				signal,
			);
		case "workflow_save": {
			const made = await inTeamAt(
				added,
				opens,
				async (ask) => {
					const at = await save(ask, {
						code: text("code"),
						...(app ? { app, revision: text("revision") } : { name: text("name") }),
					});
					return (await flowsOf(ask, [at], 1))[0];
				},
				signal,
			);
			return {
				...made,
				next: "Accounts it needs: mcp__pi_connections__connect_app with the app's title. Schedules are off until workflow_schedule switches them on.",
			};
		}
		case "workflow_start":
			return startFlow(added, opens, { app, workflow: text("workflow"), input: args.input }, signal);
		case "workflow_stop":
			return stopFlow(added, opens, { app, run: text("run") }, signal);
		case "workflow_schedule":
			return timeFlow(added, opens, { app, schedule: text("schedule"), on: args.on === true }, signal);
		case "workflow_delete":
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
