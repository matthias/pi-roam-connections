// The part of Executor that manages apps, as its `call` tool answers: its catalog, what is there, and its sign-ins. The
// names and shapes are those of its hosted service, https://app.executor.sh/openapi.json. Its local version has others.
import type { FakeWeb } from "./fake-web.ts";
import { tool } from "./fake-web.ts";

type Input = { path?: Record<string, string>; query?: Record<string, string>; body?: Record<string, string> };
interface App {
	readonly id: string;
	readonly slug: string;
	readonly name: string;
	readonly scope: "user" | "app";
	account?: { id: string; label: string; again: boolean };
	page?: string;
}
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
					[true, false].map((readOnlyHint) =>
						tool(`${slug.replaceAll("-", "_")}_${readOnlyHint ? "list" : "create"}`, {
							description: `Live ${name} (${slug}). ${readOnlyHint ? "Lists what is there" : "Makes a new one"}`,
							annotations: { readOnlyHint },
						}),
					),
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
		const described = ({ id, name, scope, slug }: App) => ({
			id,
			name,
			slug,
			requirements: {
				accounts: { [slug]: { scope, definition: { name, hosts: [HOSTS[slug] ?? "api.example.com"] } } },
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
		switch (path) {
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
