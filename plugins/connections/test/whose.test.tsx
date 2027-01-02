// Accounts that wait for a person, and what Connect and Disconnect say beforehand.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { PersonId, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor, within } from "@testing-library/dom";
import type { AccountId, Line } from "../activity.ts";
import { dayOf } from "../activity.ts";
import type { Connection, ConnectionsId } from "../contract.ts";
import { START_RULES } from "../rules.ts";
import { type BuiltInId, kindsOf, SERVICE_IDS } from "../services.ts";
import { ConnectPage } from "../web/connect.tsx";
import { Overview } from "../web/overview.tsx";
import type { Manage, Place } from "../web/places.ts";
import { ServicePage } from "../web/service.tsx";
import type { Connecting } from "../web/use-connect.ts";

const DAY = 24 * 3600e3;
const IDLE = { now: undefined, problem: undefined, services: [] } as unknown as Connecting;
const nothing = () => {};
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
	rules: START_RULES.gmail!,
	toolRules: {},
	...more,
});

async function overview(own: readonly Connection[], shared: readonly Connection[], mayShare = true) {
	const page = await componentPage({ as: "editor" });
	const pressed: string[] = [];
	const thing = "t1" as ThingId as unknown as ConnectionsId;
	const places: readonly Place[] = [
		{ workspace: page.team as WorkspaceId, name: "Marketing", thing, mayShare, connections: shared },
	];
	page.render(
		<Overview
			connections={own}
			here={{
				workspace: page.team as WorkspaceId,
				list: { thing, connections: shared },
				onShared: (_thing, service) => void pressed.push(`shared ${service}`),
			}}
			looking={{ at: "", failed: undefined, look: async () => {} }}
			onAdd={nothing}
			onConnect={nothing}
			onLook={nothing}
			onOpen={(service) => void pressed.push(`open ${service}`)}
			onPack={nothing}
			onSignIn={({ name }) => void pressed.push(`sign in ${name}`)}
			places={places}
			problem={null}
		/>,
	);
	await page.screen.findByText("Shared with the team");
	return { ...page, pressed };
}

it("puts what waits for the person on top, once, with the button that helps", async () => {
	const { pressed, screen, user } = await overview(
		[account("ada@example.com", { service: "calendar", status: "again" }), account("ada@example.com")],
		[
			account("office@example.com", { signer: "Ruth", used: dayOf(Date.now()) }),
			account("jonas@example.com", { service: "drive", status: "paused" }),
			account("tom@example.com", { service: "docs", signer: "Tom", away: true }),
		],
	);
	const list = within(screen.getByText("Needs you").closest("section")!);
	assert.equal(list.getAllByRole("listitem").length, 3);
	list.getByText("ada@example.com: sign-in expired");
	list.getByText("jonas@example.com: paused, signed in by someone who left");
	list.getByText("Signed in by Tom, who no longer has access to Marketing");
	await user.click(screen.getByRole("button", { name: "Google Calendar: Sign in again" }));
	await user.click(screen.getByRole("button", { name: "Google Drive: Take over" }));
	assert.deepEqual(pressed, ["sign in ada@example.com", "shared drive"]);
	const team = screen.getByText("Shared with the team").closest("section")!;
	assert.match(team.textContent, /office@example\.com, signed in by Ruth.*Used today/);
	assert.doesNotMatch(team.textContent, /Drive|Docs/);
});

it("has no such group while everything works, or for somebody who can't change it", async () => {
	const fine = await overview([account("ada@example.com")], [account("office@example.com")]);
	assert.equal(fine.screen.queryByText("Needs you"), null);
});

it("tells those who can't change a shared account whom to ask", async () => {
	const { screen } = await overview([], [account("jonas@example.com", { status: "paused" })], false);
	assert.equal(screen.queryByText("Needs you"), null);
	screen.getByText("Paused · Ask an Editor");
	assert.equal(screen.queryByRole("button", { name: /Take over/ }), null);
});

async function opened(one: Connection, lines: readonly Partial<Line>[] = [], may = true) {
	const page = await componentPage({ as: "editor" });
	const done: string[] = [];
	const manage = { disconnect: async () => void done.push("disconnect") } as unknown as Manage;
	page.render(
		<ServicePage
			accounts={[one]}
			activity={lines.map(
				(line) => ({ account: one.account, outcome: "done", tool: "get_thread", ...line }) as Line,
			)}
			connecting={IDLE}
			landed={undefined}
			manage={may ? manage : undefined}
			onAnother={nothing}
			onBack={nothing}
			onClient={undefined}
			onSending={nothing}
			onSetup={nothing}
			onSignIn={nothing}
			onTakeOver={({ name }) => void done.push(`take over ${name}`)}
			place="Marketing"
			places={[]}
			service={one.service}
			takeBack={undefined}
		/>,
	);
	await page.screen.findByText(one.name);
	return { ...page, done };
}

it("offers to take over a paused account, and whoever can't only reads why it waits", async () => {
	const paused = account("jonas@example.com", { status: "paused" });
	const { done, screen, user } = await opened(paused);
	screen.getByText("Paused: signed in by someone who left this Pi");
	await user.click(screen.getByRole("button", { name: "Take over" }));
	assert.deepEqual(done, ["take over jonas@example.com"]);
});

it("shows a paused account without buttons to somebody who can't change it", async () => {
	const { screen } = await opened(account("jonas@example.com", { status: "paused" }), [], false);
	screen.getByText("Paused: signed in by someone who left this Pi");
	assert.equal(screen.queryByRole("button", { name: "Take over" }), null);
	assert.equal(screen.queryByRole("button", { name: "Disconnect" }), null);
});

it("lets somebody else take over an account in time, and not whoever signed in", async () => {
	const { done, screen, user } = await opened(account("office@example.com", { by: "p9" as PersonId, signer: "Ruth" }));
	await user.click(screen.getByRole("button", { name: "More for office@example.com" }));
	await user.click(await screen.findByRole("menuitem", { name: "Take over" }));
	assert.deepEqual(done, ["take over office@example.com"]);
});

it("says before it disconnects which chats used the account in the last 7 days", async () => {
	const now = Date.now();
	const page = await opened(account("office@example.com", { status: "paused" }), [
		{ at: now as Line["at"], session: "gone-1" },
		{ at: (now - DAY) as Line["at"], session: "gone-1" },
		{ at: (now - 2 * DAY) as Line["at"], session: "gone-2" },
		{ at: (now - 3 * DAY) as Line["at"], session: "gone-3", outcome: "declined" },
		{ at: (now - 9 * DAY) as Line["at"], session: "gone-4" },
	]);
	await page.user.click(page.screen.getByRole("button", { name: "Disconnect" }));
	const dialog = within(await page.screen.findByRole("dialog"));
	await dialog.findByText("2 chats you can't open");
	dialog.getByText(/Agents in Marketing can't use it any more.*In the last 7 days it was used in:/);
	await page.user.click(dialog.getByRole("button", { name: "Disconnect" }));
	assert.deepEqual(page.done, ["disconnect"]);
});

it("says before every sign-in what agents may do at first, as the rules then are", async () => {
	const page = await componentPage({ as: "editor" });
	const WORDS = { allow: "Allowed", ask: "Asks you first", never: "Off at first" };
	for (const service of SERVICE_IDS as readonly BuiltInId[]) {
		page.render(
			<div data-shown={service} key={service}>
				<ConnectPage
					added={undefined}
					another={false}
					connecting={IDLE}
					mine={[]}
					onBack={nothing}
					onConnect={nothing}
					onSetup={nothing}
					over={undefined}
					places={[]}
					service={service}
					start={undefined}
					straight={() => true}
				/>
			</div>,
		);
		const section = await waitFor(() => {
			const shown = document.querySelector(`[data-shown="${service}"]`);
			assert.ok(shown, service);
			return within(shown as HTMLElement)
				.getByText("What agents may do at first")
				.closest("section")!;
		});
		const said = [...section.querySelectorAll("li")].map((row) => row.lastElementChild!.textContent);
		const kinds = kindsOf(service).map((kind) => WORDS[START_RULES[service]?.[kind] ?? "never"]);
		assert.deepEqual(said.slice(0, -1), kinds, service);
		assert.equal(said.at(-1), "Never", service);
	}
});
