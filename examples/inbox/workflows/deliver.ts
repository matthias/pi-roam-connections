// Waits ten seconds, then sends a mail unless the person took it back meanwhile.
import { object, string, type WorkflowContext, workflow } from "apps";
import type { requirements } from "../requirements.js";
import { deliverTo } from "../services/gmail.js";
import { claim, sent } from "../tools/sending.js";

export const deliver = workflow(
	{ description: "Sends a mail after ten seconds", input: object({ id: string() }) },
	async ({ step }: WorkflowContext<typeof requirements>, { id }) => {
		await step.sleep("time to undo", "10 seconds");
		const { mail } = await step.runMutation("claim", claim, { id });
		if (!mail) return { sent: false };
		await step.do("send", { retries: { limit: 3, delay: "5 seconds" } }, async ({ fetch, signal, user }) => {
			await deliverTo({ fetch, signal, account: user.accounts.gmail }, mail);
			return null;
		});
		await step.runMutation("forget", sent, { id });
		return { sent: true };
	},
);
