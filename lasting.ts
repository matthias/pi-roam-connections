// A yes that lasts: to an app's reading, for the rest of a chat or for good. Only what the service says just reads, as
// its tools are now, and never what a person set to Never.
import { obj, oneOf, type Static, str, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { AccountId } from "./activity.ts";
import type { Connection, ServiceTool } from "./contract.ts";
import { decideTool } from "./rules.ts";
import { builtIn } from "./services.ts";

/** What a lasting yes would be about, for the card. `thing` and `workspace`: where a shared account is, else `""`. */
export const Lasting = obj({
	account: AccountId,
	/** The app or service whose reading it is. */
	title: str(),
	thing: str(),
	workspace: str<WorkspaceId | "">(),
});
export type Lasting = Static<typeof Lasting>;

/** `title`: what the person read, so that their yes is to nothing else. */
export const Kept = obj({ how: oneOf("chat", "always"), title: str() });
export type Kept = Static<typeof Kept>;

/** The reading a tool belongs to: its app's at a service such as Executor, else its service's. */
export function readingWith(
	{ added, apps, service, toolRules, tools }: Pick<Connection, "added" | "apps" | "service" | "toolRules" | "tools">,
	name: string,
): { readonly title: string; readonly tools: readonly ServiceTool[] } | undefined {
	if (builtIn(service) || !added) return undefined;
	const app = apps?.all.find((one) => one.tools.includes(name));
	// The service's general tools reach into every app.
	if (apps && !app) return undefined;
	const reading = tools.filter(
		(tool) =>
			tool.reads &&
			tool.mark !== "" &&
			(!app || app.tools.includes(tool.name)) &&
			decideTool({ [service]: toolRules }, service, tool).rule !== "never",
	);
	return reading.some((tool) => tool.name === name) ? { title: app?.title ?? added.title, tools: reading } : undefined;
}
