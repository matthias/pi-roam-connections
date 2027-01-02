// Pi's own question, and an account's rules and menu on its service's page.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { PersonId } from "@earendil-works/pi-roam/v1";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor, within } from "@testing-library/dom";
import type { AccountId, CallId, Line } from "../activity.ts";
import { BEARER } from "../added.ts";
import type { Connection, ServiceTool } from "../contract.ts";
import { ConsentForm } from "../web/consent-form.tsx";
import type { Manage } from "../web/places.ts";
import { ServicePage } from "../web/service.tsx";
import type { Connecting } from "../web/use-connect.ts";

const RULES = { read: "allow", draft: "ask", send: "never", delete: "never" } as const;
const account = (name: string, more: Partial<Connection> = {}): Connection => ({
	account: name as AccountId,
	service: "gmail",
	name,
	owner: "",
	by: "",
	standard: false,
	status: "connected",
	problem: "",
	tools: [],
	rules: RULES,
	toolRules: {},
	...more,
});
const IDLE = { now: undefined, problem: undefined } as unknown as Connecting;

async function shown(accounts: readonly Connection[], more: Partial<Parameters<typeof ServicePage>[0]> = {}) {
	const page = await componentPage({ as: "editor" });
	const done: unknown[][] = [];
	const manage = Object.fromEntries(
		["setRule", "setToolRule", "setStandard", "disconnect", "reconnect", "refreshApps"].map((name) => [
			name,
			async (args: unknown) => void done.push([name, args]),
		]),
	) as unknown as Manage;
	page.render(
		<ServicePage
			accounts={accounts}
			activity={[]}
			connecting={IDLE}
			landed={undefined}
			manage={manage}
			onAnother={() => {}}
			onBack={() => {}}
			onClient={undefined}
			onSending={() => {}}
			onSetup={() => {}}
			onSignIn={(one) => void done.push(["signIn", one.name])}
			onTakeOver={(one) => void done.push(["takeOver", one.name])}
			place={undefined}
			places={[]}
			service={accounts[0]!.service}
			takeBack={undefined}
			{...more}
		/>,
	);
	return { page, done, screen: page.screen, user: page.user };
}

it("shows the whole call and its account as plain text, and says yes to exactly that", async () => {
	const page = await componentPage({ as: "editor" });
	const input = {
		service: "gmail",
		account: "ada@example.com",
		tool: "create_draft",
		arguments: { to: "a@example.com", body: "**Hello** ![x](https://tracker.example/p.png)" },
		line: "l1",
	};
	const given: unknown[] = [];
	const props = {
		input,
		canAnswer: true,
		pending: false,
		failed: false,
		answer: async (value: unknown) => void given.push(value),
		decline: async () => {},
	};
	page.render(<ConsentForm {...(props as unknown as Parameters<typeof ConsentForm>[0])} />);
	await page.screen.findByText("Gmail · ada@example.com");
	page.screen.getByText("a@example.com");
	page.screen.getByText("**Hello** ![x](https://tracker.example/p.png)");
	await page.user.click(page.screen.getByRole("button", { name: "Allow once" }));
	await waitFor(() => assert.deepEqual(given, [{ yes: input }]));
	assert.equal(document.querySelector('img[src*="tracker.example"]'), null);
});

it("names the conversation a read is about, and says so when only its ID is known", async () => {
	const page = await componentPage({ as: "editor" });
	const about = { what: "thread", title: "Our offer", from: "maria@example.com", date: "2026-12-01" };
	const input = { service: "gmail", tool: "get_thread", arguments: { threadId: "t1" }, line: "l1", about };
	const given: unknown[] = [];
	const shown = (one: object) => {
		const props = { input: one, canAnswer: true, answer: async (value: unknown) => void given.push(value) };
		page.render(<ConsentForm {...(props as unknown as Parameters<typeof ConsentForm>[0])} />);
	};
	shown(input);
	await page.screen.findByText("Our offer");
	page.screen.getByText("maria@example.com");
	page.screen.getByText("December 1, 2026");
	await page.user.click(page.screen.getByRole("button", { name: "Allow once" }));
	await waitFor(() => assert.deepEqual(given, [{ yes: input }]));
	const { about: _about, ...unknown } = input;
	shown(unknown);
	await page.screen.findByText("Pi only has the ID here, not what it is called.");
	assert.equal(page.screen.queryByText("Our offer"), null);
});

it("shows a mail whole, and sends exactly that", async () => {
	const page = await componentPage({ as: "editor" });
	const text = `Dear all,\n${"A line of it.\n".repeat(60)}The very end`;
	const mail = {
		from: "me@example.com",
		to: Array.from({ length: 12 }, (_one, at) => `to${at}@example.com`),
		cc: [],
		bcc: ["hidden@example.com"],
		subject: "**Hi**",
		text,
		attachments: ["list.pdf"],
		reply: true,
	};
	const input = {
		service: "gmail",
		account: "me@example.com",
		tool: "send_message",
		arguments: { draftId: "d1" },
		line: "l1",
		mail,
	};
	const given: unknown[] = [];
	const props = {
		input,
		canAnswer: true,
		pending: false,
		failed: false,
		answer: async (value: unknown) => void given.push(value),
		decline: async () => {},
	};
	page.render(<ConsentForm {...(props as unknown as Parameters<typeof ConsentForm>[0])} />);
	await page.screen.findByText("Gmail · me@example.com");
	page.screen.getByText("Cc: none");
	for (const words of [...mail.to, "hidden@example.com", "**Hi**", "list.pdf"]) page.screen.getByText(words);
	page.screen.getByText(`Goes to ${[...mail.to, ...mail.bcc].join(", ")}`);
	page.screen.getByText("Goes into an existing conversation");
	const body = page.screen.getByRole("region", { name: "Text" });
	assert.equal(body.textContent, text);
	for (let at: HTMLElement | null = body; at && at !== document.body; at = at.parentElement)
		assert.ok(
			at.scrollHeight <= at.clientHeight + 1 || getComputedStyle(at).overflowY === "visible",
			"nothing is cut",
		);
	assert.equal(page.screen.queryByRole("button", { name: /show/i }), null);
	page.screen.getByRole("button", { name: "Don't send" });
	await page.user.click(page.screen.getByRole("button", { name: "Send" }));
	await waitFor(() => assert.deepEqual(given, [{ yes: input }]));
});

it("explains Google's question before sending is on, and never offers to always allow it", async () => {
	const sending: string[] = [];
	const { done, page, screen, user } = await shown([account("ada@example.com", { standard: true })], {
		onSending: (one) => void sending.push(one.name),
	});
	const row = within(await screen.findByRole("group", { name: "Send mail" }));
	assert.equal(row.queryByRole("button", { name: "Allow" }), null);
	await user.click(row.getByRole("button", { name: "Ask first" }));
	await page.screen.findByText("Google asks you once more");
	assert.deepEqual([done, sending], [[], []], "nothing opens or changes before the press");
	await user.click(page.screen.getByRole("button", { name: /Allow at Google/ }));
	assert.deepEqual([done, sending], [[], ["ada@example.com"]]);
});

it("opens the default account, sums the others up, and changes one rule of one account", async () => {
	const { done, screen, user } = await shown([
		account("ada@example.com", { standard: true }),
		account("ada@work.example"),
	]);
	const read = await screen.findByRole("group", { name: "Read mail" });
	screen.getByRole("group", { name: "Write drafts" });
	assert.equal(screen.queryByRole("group", { name: /delete/i }), null);
	const other = screen.getByRole("button", { name: /^ada@work\.example/ });
	assert.match(other.textContent ?? "", /allowed/i);
	await user.click(within(read).getByRole("button", { name: "Never" }));
	await waitFor(() =>
		assert.deepEqual(done, [["setRule", { account: "ada@example.com", kind: "read", rule: "never" }]]),
	);
});

it("makes another account the default, and disconnects only after a second press", async () => {
	const { done, page, screen, user } = await shown([
		account("ada@example.com", { standard: true }),
		account("ada@work.example"),
	]);
	const menu = async (name: string, item: string) => {
		await user.click(await screen.findByRole("button", { name: new RegExp(`^More.*${name}`) }));
		await user.click(await page.screen.findByRole("menuitem", { name: item }));
	};
	await menu("ada@work.example", "Make default");
	await waitFor(() => assert.deepEqual(done, [["setStandard", { account: "ada@work.example" }]]));
	await menu("ada@work.example", "Disconnect");
	const sheet = within(await page.screen.findByRole("dialog"));
	assert.equal(done.length, 1);
	await user.click(sheet.getByRole("button", { name: "Disconnect" }));
	await waitFor(() => assert.deepEqual(done.at(-1), ["disconnect", { account: "ada@work.example" }]));
});

it("asks for a new sign-in where one ran out", async () => {
	const { done, screen, user } = await shown([account("ada@example.com", { standard: true, status: "again" })]);
	await user.click(await screen.findByRole("button", { name: "Sign in again" }));
	assert.deepEqual(done, [["signIn", "ada@example.com"]]);
});

it("says which account every line is about", async () => {
	const line = (id: string, of: string, outcome: Line["outcome"]): Line => ({
		line: id as CallId,
		at: 1 as Line["at"],
		who: "agent",
		id: "",
		session: "",
		service: "gmail",
		account: of as AccountId,
		tool: "get_thread",
		kind: "read",
		rule: "allow",
		by: "connection",
		outcome,
	});
	const both = [account("ada@example.com", { standard: true }), account("ada@work.example")];
	const { screen } = await shown(both, {
		activity: [line("1", "ada@work.example", "done"), line("2", "ada@example.com", "refused")],
	});
	const [first, second] = within(await screen.findByRole("region", { name: "Latest" })).getAllByRole("listitem");
	assert.match(first!.textContent ?? "", /ada@work\.example · allowed/);
	assert.match(second!.textContent ?? "", /ada@example\.com · /);
});

it("offers Allow only for tools that just read", async () => {
	const tool = (name: string, reads: boolean): ServiceTool => ({
		name,
		description: "",
		inputSchema: {} as ServiceTool["inputSchema"],
		reads,
		mark: name,
	});
	const added = {
		service: "added-1",
		title: "Notes",
		url: "https://key.example.com/mcp",
		from: "",
		signIn: "key",
		header: BEARER,
	} as const;
	const { done, screen, user } = await shown([
		account("Notes", {
			service: "added-1",
			standard: true,
			added,
			tools: [tool("find", true), tool("list", true), tool("change", false)],
			toolRules: { find: { rule: "allow", mark: "old" }, list: { rule: "allow", mark: "list" } },
		}),
	]);
	const reading = await screen.findByRole("group", { name: "Look things up" });
	screen.getByText(/Mixed/);
	const others = within(screen.getByRole("group", { name: "Everything else" }));
	assert.equal(others.getByRole("button", { name: "Ask first" }).getAttribute("aria-pressed"), "true");
	assert.equal(others.queryByRole("button", { name: "Allow" }), null);
	await user.click(others.getByRole("button", { name: "Never" }));
	await waitFor(() =>
		assert.deepEqual(done, [["setToolRule", { account: "Notes", tools: ["change"], rule: "never" }]]),
	);
	await user.click(within(reading).getByRole("button", { name: "Allow" }));
	await waitFor(() =>
		assert.deepEqual(done.at(-1), ["setToolRule", { account: "Notes", tools: ["find", "list"], rule: "allow" }]),
	);
});

it("has rules for each app behind an account, and says whose account it uses there", async () => {
	const tool = (name: string, reads: boolean): ServiceTool => ({
		name,
		description: "",
		inputSchema: {} as ServiceTool["inputSchema"],
		reads,
		mark: name,
	});
	const added = {
		service: "added-1",
		title: "Executor",
		url: "https://mcp.executor.sh/mcp",
		from: "",
		signIn: "oauth",
		header: BEARER,
	} as const;
	const linear = {
		id: "linear",
		title: "Linear",
		host: "linear.app",
		tools: ["linear_list", "linear_add"],
		accounts: [{ id: "acc_1", for: "linear", name: "ada@example.com", again: false }],
	};
	const notes = {
		id: "notes",
		title: "Notes",
		host: "",
		tools: [],
		accounts: [{ id: "acc_2", for: "notes", name: "Ours", again: true }],
	};
	const { done, screen, user } = await shown([
		account("Executor", {
			service: "added-1",
			standard: true,
			added,
			tools: [tool("linear_list", true), tool("linear_add", false), tool("call", false)],
			apps: { page: "https://app.executor.sh", state: "read", all: [linear, notes] },
		}),
	]);
	const apps = within(await screen.findByRole("list", { name: "Apps at Executor" }));
	apps.getByText("ada@example.com");
	apps.getByText("Sign in again at Executor");
	// An app without rules of its own says so once it is open, not in the list.
	const asks = "Pi asks you each time an agent wants to use it.";
	assert.equal(apps.queryByText(asks), null);
	await user.click(apps.getByRole("button", { name: /Notes/ }));
	await apps.findByText(asks);
	await user.click(apps.getByRole("button", { name: /Linear/ }));
	await user.click(
		within(await apps.findByRole("group", { name: "Look things up" })).getByRole("button", { name: "Allow" }),
	);
	await waitFor(() =>
		assert.deepEqual(done, [["setToolRule", { account: "Executor", tools: ["linear_list"], rule: "allow" }]]),
	);
	const general = within(screen.getByRole("region", { name: "General tools" }));
	await user.click(
		within(general.getByRole("group", { name: "Everything else" })).getByRole("button", { name: "Never" }),
	);
	await waitFor(() =>
		assert.deepEqual(done.at(-1), ["setToolRule", { account: "Executor", tools: ["call"], rule: "never" }]),
	);
	assert.equal(
		screen.getByRole("link", { name: /Manage at Executor/ }).getAttribute("href"),
		"https://app.executor.sh",
	);
	await user.click(screen.getByRole("button", { name: "Refresh" }));
	await waitFor(() => assert.deepEqual(done.at(-1), ["refreshApps", { account: "Executor" }]));
});

it("doesn't say there are no apps when it couldn't read them", async () => {
	const url = "https://mcp.executor.sh/mcp";
	const added = { service: "added-1", title: "Executor", url, from: "", signIn: "oauth", header: BEARER } as const;
	const apps = { page: "https://app.executor.sh", state: "unread", all: [] } as const;
	const inputSchema = {} as ServiceTool["inputSchema"];
	const call = { name: "call", description: "", inputSchema, reads: false, mark: "call" };
	const { screen } = await shown([
		account("Executor", { service: "added-1", standard: true, added, tools: [call], apps: { ...apps, all: [] } }),
	]);
	await screen.findByText("Pi can't see your apps at Executor");
	screen.getByText(/If its account needs a sign-in/);
	assert.equal(screen.queryByText("No apps yet."), null);
});

it("says that it couldn't read the accounts where it knows the apps from their tools", async () => {
	const url = "https://mcp.executor.sh/mcp";
	const added = { service: "added-1", title: "Executor", url, from: "", signIn: "oauth", header: BEARER } as const;
	const inputSchema = {} as ServiceTool["inputSchema"];
	const tools = ["gmail_list", "call"].map((name) => ({
		name,
		description: "",
		inputSchema,
		reads: false,
		mark: name,
	}));
	const all = [{ id: "gmail", title: "Gmail", host: "", tools: ["gmail_list"] }];
	const apps = { page: "https://app.executor.sh", state: "unread", all } as const;
	const { screen } = await shown([account("Executor", { service: "added-1", standard: true, added, tools, apps })]);
	await screen.findByText("Pi can't see which accounts your apps use at Executor");
	screen.getByText(/If its account needs a sign-in/);
	screen.getByText("Gmail");
});

it("offers new files in Drive, and asks for Google's permission only once they are wanted", async () => {
	const { done, screen, user } = await shown([
		account("me@example.com", { service: "drive", standard: true, owner: "me" as PersonId }),
	]);
	const row = (await screen.findByText("Create new Google Docs, Sheets and Slides")).closest("li")!;
	within(row).getByText("You see each file before it is created.");
	assert.deepEqual(
		within(row)
			.getAllByRole("button")
			.map(({ textContent }) => textContent),
		["Ask first", "Never"],
	);
	screen.getByText("Save files here from Pi");
	await user.click(within(row).getByText("Ask first"));
	await waitFor(() =>
		assert.deepEqual(done, [["setRule", { account: "me@example.com", kind: "write", rule: "ask" }]]),
	);
});

it("says what is missing while agents may create files in Drive and Google hasn't allowed it", async () => {
	const asks: string[] = [];
	const one = account("me@example.com", {
		service: "drive",
		standard: true,
		rules: { read: "allow", write: "ask" },
		sends: false,
	});
	const { screen, user } = await shown([one], { onSending: ({ account }) => void asks.push(account) });
	await screen.findByText("Google hasn't allowed new files yet, so agents can't create any.");
	assert.ok(!screen.queryByText("Save files here from Pi"));
	await user.click(screen.getByRole("button", { name: /Allow at Google/ }));
	assert.deepEqual(asks, ["me@example.com"]);
});
