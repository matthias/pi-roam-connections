// The part of Executor that manages apps, as its `call` tool answers: its catalog, what is there, and its sign-ins. The
// names and shapes are those of its hosted service, https://app.executor.sh/openapi.json. Its local version has others.
import type { FakeWeb } from "./fake-web.ts";
import { tool } from "./fake-web.ts";

type Input = { path?: Record<string, string>; query?: Record<string, string>; body?: Record<string, unknown> };
type File = { path: string; content: string };
export interface App {
	readonly id: string;
	readonly slug: string;
	readonly name: string;
	readonly scope: "user" | "app";
	account?: { id: string; label: string; again: boolean };
	page?: string;
	/** Made here: every version of its files, and the one that runs. */
	commits?: { commit: string; files: readonly File[] }[];
	runs?: readonly File[];
	on?: boolean;
	/** Left out for an app that needs an account. */
	needs?: false;
	workflowRuns?: Record<string, unknown>[];
}
/** What runs in an app whose code declares a workflow, as the real one answers for `daily-digest`. */
/** Of the ready inbox, which starts it itself. */
const DELIVER = {
	name: "deliver",
	description: "Sends a mail after ten seconds",
	inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
};
const WORKFLOW = {
	name: "digest",
	description: "Collects what is open",
	inputSchema: {
		type: "object",
		properties: { client: { type: "string" } },
		required: ["client"],
		additionalProperties: true,
	},
	outputSchema: {},
};
const SCHEDULE = {
	name: "weekdays",
	tool: "start_digest",
	input: { client: "Miller" },
	timing: { kind: "cron", calendar: { expression: "0 8 * * MON-FRI", timezone: "Europe/Vienna" } },
};
const HOSTS: Record<string, string> = { linear: "*.linear.app", notion: "api.notion.com", github: "api.github.com" };

export class FakeExecutor {
	readonly apps: App[] = [];
	/** Every path asked for, in order. */
	readonly asked: string[] = [];
	/** What a sign-in is at: a test ends it. */
	readonly sessions = new Map<string, { app: App; state: string }>();
	catalog = [
		{ id: "linear", name: "Linear", description: "Issues, projects and cycles" },
		{ id: "linear-insights", name: "Linear Insights", description: "Numbers about your issues" },
		{ id: "notion", name: "Notion", description: "Pages and databases" },
	];
	/** Where a sign-in is sent. */
	origin = "https://app.executor.sh";
	refuses = "";
	/** What the tools of an app answer, by its slug, where a test gives them: those that start with `list` or `open` read. */
	readonly tools: Record<string, Record<string, (input: Record<string, unknown>) => unknown>> = {};
	#count = 0;

	readonly #web: FakeWeb;
	constructor(web: FakeWeb) {
		this.#web = web;
		web.scopes = ["mcp"];
		web.structured.call = ({ calls }) => ({
			status: "completed",
			execution: {
				ok: true,
				value: (calls as { path: string; input: Input }[]).map(({ input, path }) => {
					this.asked.push(path.replace("tools.executor.", ""));
					try {
						const [, slug = "", name = ""] = /^tools\["([^"]+)"\]\.(\w+)$/.exec(path) ?? [];
						if (slug) {
							const own = this.tools[slug]?.[name];
							if (!own) throw new Error(`No tool at ${path}`);
							return { path, ok: true, value: own(input as Record<string, unknown>) };
						}
						return { path, ok: true, value: this.#answer(path.replace("tools.executor.", ""), input) };
					} catch (error) {
						return { path, ok: false, error: { kind: "ToolError", message: (error as Error).message } };
					}
				}),
			},
		});
		this.#tools();
	}

	add(name: string, more: Partial<App> = {}): App {
		const slug = name.toLowerCase().replaceAll(" ", "-");
		const app: App = { id: `app_${++this.#count}`, slug, name, scope: "user", ...more };
		this.apps.push(app);
		this.#tools();
		return app;
	}
	/** An account is there for an app made here. */
	link(app: App, label: string) {
		app.account = { id: `acc_${++this.#count}`, label, again: false };
		this.#tools();
	}
	/** The person is through on Executor's page. */
	finish(label = "ada@example.com") {
		for (const one of this.sessions.values()) {
			if (one.state !== "pending") continue;
			one.state = "completed";
			one.app.account = { id: one.app.account?.id ?? `acc_${++this.#count}`, label, again: false };
		}
		this.#tools();
	}
	/** An app has tools once its account is there. */
	#tools() {
		this.#web.tools = [
			...this.apps
				.filter(({ account }) => account)
				.flatMap(({ name, slug }) =>
					Object.keys(this.tools[slug] ?? { list: 0, create: 0 }).map((what) => {
						const readOnlyHint = /^(?:list|open)/.test(what);
						return tool(`${slug.replaceAll("-", "_")}_${what}`, {
							description: `Live ${name} (${slug}). ${readOnlyHint ? "Lists what is there" : "Makes a new one"}`,
							annotations: { readOnlyHint },
						});
					}),
				),
			tool("search", { annotations: { readOnlyHint: true } }),
			tool("call"),
		];
	}
	#answer(path: string, { body = {}, path: at = {}, query = {} }: Input): unknown {
		const app = () => {
			const found = this.apps.find(({ id }) => id === at.app);
			if (!found) throw new Error("App not found");
			return found;
		};
		const links = (scope: App["scope"]) => {
			const { account, scope: own, slug } = app();
			if (!account || own !== scope) return [];
			const signIn = account.again ? { state: "reconnect" } : { state: "saved", reconnectAt: null };
			return [{ requirement: slug, account: { id: account.id, label: account.label }, createdAt: "", signIn }];
		};
		const described = ({ id, name, needs, scope, slug }: App) => ({
			id,
			name,
			slug,
			requirements: {
				accounts:
					needs === false
						? {}
						: { [slug]: { scope, definition: { name, hosts: [HOSTS[slug] ?? "api.example.com"] } } },
			},
		});
		const connect = (scope: App["scope"]) => {
			const found = app();
			if (found.scope !== scope || at.requirement !== found.slug) throw new Error("RequirementMismatch");
			const id = `con_${++this.#count}`;
			this.sessions.set(id, { app: found, state: "pending" });
			return { id, state: { status: "pending" }, url: `${this.origin}/org/ada/connections/${id}` };
		};
		if (this.refuses && /install|Connect|catalog/.test(path)) throw new Error(this.refuses);
		if (path === "context.get") return { organization: "org_1", slug: "ada", role: "owner" };
		if (at.organization !== "org_1") throw new Error("path.organization is missing");
		const codeOf = (files: readonly File[] | undefined) =>
			files?.find((file) => file.path === "index.ts")?.content ?? "";
		/** Executor takes an app it can't load, and says so only to whoever asks what is in it. */
		const evaluated = () => {
			const code = codeOf(app().runs);
			if (code.includes("broken"))
				throw new Error("AppEvaluationFailed (HTTP 422): broken is not defined. Recovery: x");
			if (code.includes("defineProvider") && !app().account)
				throw new Error("AccountRequired (HTTP 409): This app needs an account that is not linked to it yet.");
			return code.includes("workflow(");
		};
		const runOf = () => {
			const run = app().workflowRuns?.find(({ id }) => id === at.run);
			if (!run) throw new Error("WorkflowRunNotFound (HTTP 404): There is no such run");
			return run;
		};
		switch (path) {
			case "framework.release":
				return { name: "apps", version: "0.0.1-beta.167" };
			case "appManagement.create": {
				const files = body.files as File[];
				const kept = files.find((file) => file.path === "package.json");
				if (!JSON.parse(kept?.content ?? "{}").dependencies?.apps) throw new Error("MissingAppsDependency");
				return described(this.add(String(body.name), { commits: [{ commit: "c1", files }], workflowRuns: [] }));
			}
			case "appManagement.source": {
				const { commit, files } = app().commits!.at(-1)!;
				return { revision: { code: "main", commit }, files };
			}
			case "appManagement.deploy":
				app().runs = (body.files as File[]) ?? app().commits!.find(({ commit }) => commit === body.commit)!.files;
				return { id: at.app };
			case "appManagement.commit": {
				const commits = app().commits!;
				if (body.expected !== commits.at(-1)!.commit) throw new Error("SourceChanged (HTTP 409)");
				commits.push({ commit: `c${commits.length + 1}`, files: body.files as File[] });
				return { commit: commits.at(-1)!.commit };
			}
			case "apps.remove":
				this.apps.splice(this.apps.indexOf(app()), 1);
				this.#tools();
				return null;
			case "workflows.definitions":
				return [
					...(evaluated() ? [WORKFLOW] : []),
					...(app().runs?.some((file) => file.path === "workflows/deliver.ts") ? [DELIVER] : []),
				];
			case "tools.index":
				return {
					items: Object.keys(this.tools[app().slug] ?? {}).map((name) => ({
						name,
						readOnly: /^(?:list|open)/.test(name),
					})),
				};
			case "schedules.definitions":
				return evaluated()
					? [
							{
								...SCHEDULE,
								app: at.app,
								settings: {
									enabled: app().on === true,
									nextAt: app().on ? "2027-01-01T07:00:00.000Z" : null,
								},
							},
						]
					: [];
			case "schedules.configure":
				if (at.name !== SCHEDULE.name || body.scope !== "user") throw new Error("ScheduleNotFound (HTTP 404)");
				app().on = body.enabled === true;
				return { name: at.name, enabled: app().on };
			case "workflows.start": {
				const run = {
					id: `wfr_${++this.#count}`,
					workflow: body.workflow,
					status: "running",
					createdAt: "2026-12-31T08:00:00.000Z",
				};
				app().workflowRuns!.unshift(run);
				return run;
			}
			case "workflows.get":
				return runOf();
			case "workflows.terminate":
				return Object.assign(runOf(), { status: "terminated" });
			case "workflows.list":
				return { items: app().workflowRuns ?? [] };
			case "appManagement.list":
				return [...this.apps.map(described), { id: "app_0", slug: "executor", name: "Executor", requirements: {} }];
			case "appAccounts.userList":
				return links("user");
			case "appAccounts.appList":
				return links("app");
			case "appUi.location": {
				const { page } = app();
				return page ? { status: "ready", url: page } : { status: "unavailable", url: null, reason: "no_ui" };
			}
			case "organization.catalog":
				return this.catalog
					.filter(({ id, name }) => `${id} ${name}`.toLowerCase().includes((query.search ?? "").toLowerCase()))
					.slice(0, Number(query.limit));
			case "apps.install": {
				if (!this.catalog.some(({ id }) => id === body.entry)) throw new Error("entry_missing");
				return described(this.add(String(body.name)));
			}
			case "appAccounts.userConnect":
				return connect("user");
			case "appAccounts.appConnect":
				return connect("app");
			case "accounts.connection": {
				const one = this.sessions.get(String(at.connection));
				if (!one) throw new Error("not found");
				return { id: at.connection, state: { status: one.state } };
			}
			default:
				throw new Error(`Unknown tool ${path}`);
		}
	}
}
