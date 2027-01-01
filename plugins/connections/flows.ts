// The tools Pi itself gives an account at Executor for the apps and workflows agents write there (`server/workflows.ts`).
export const FLOW_TOOL_NAMES = [
	"app_list",
	"app_read",
	"app_save",
	"workflow_start",
	"workflow_stop",
	"workflow_schedule",
	"app_delete",
] as const;
export type FlowTool = (typeof FLOW_TOOL_NAMES)[number];
export const isFlowTool = (name: string): name is FlowTool => FLOW_TOOL_NAMES.some((one) => one === name);

/** What the page of such an app and the view around it say to each other carries this. */
export const PAGE_CHANNEL = "wizards.connections.page";

/** The most text an app's files may have: a person sees all of it before they say yes. */
export const SOURCE_MAX = 200_000;
