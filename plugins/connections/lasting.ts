// A yes that lasts: to an app's reading, for the rest of a chat or for good. Only what the service says just reads, as
// its tools are now, and never what a person set to Never.
import { obj, oneOf, type Static, str, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { AccountId } from "./activity.ts";
import type { Connection, ServiceTool } from "./contract.ts";
import { isFlowTool } from "./flows.ts";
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

/**
 * The reading a tool belongs to: its app's at a service such as Executor, that of workflows there, else its service's. `general`: looking up what
 * the apps there can do. The pack takes `reads` from the general tools that reach into them.
 */
export function readingWith(
	{ added, apps, service, toolRules, tools }: Pick<Connection, "added" | "apps" | "service" | "toolRules" | "tools">,
	name: string,
): { readonly general: boolean; readonly title: string; readonly tools: readonly ServiceTool[] } | undefined {
	if (builtIn(service) || !added) return undefined;
	const app = apps?.all.find((one) => one.tools.includes(name));
	const flow = !app && apps !== undefined && isFlowTool(name);
	const general = apps !== undefined && !app && !flow;
	const inside = ({ name }: ServiceTool) =>
		app ? app.tools.includes(name) : isFlowTool(name) === flow && !apps?.all.some((one) => one.tools.includes(name));
	const reading = tools.filter(
		(tool) =>
			tool.reads &&
			tool.mark !== "" &&
			inside(tool) &&
			decideTool({ [service]: toolRules }, service, tool).rule !== "never",
	);
	if (!reading.some((tool) => tool.name === name)) return undefined;
	return { general, title: app?.title ?? (flow ? "Workflows" : added.title), tools: reading };
}
