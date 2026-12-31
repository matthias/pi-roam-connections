// The tools Pi itself gives an account at Executor for the person's workflows there (`server/workflows.ts`).
export const FLOW_TOOL_NAMES = [
	"workflow_list",
	"workflow_read",
	"workflow_save",
	"workflow_start",
	"workflow_stop",
	"workflow_schedule",
	"workflow_delete",
] as const;
export type FlowTool = (typeof FLOW_TOOL_NAMES)[number];
export const isFlowTool = (name: string): name is FlowTool => FLOW_TOOL_NAMES.some((one) => one === name);
