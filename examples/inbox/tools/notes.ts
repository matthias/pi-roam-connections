// The person's own notes on conversations. They stay in this app: nobody they write with sees them.
import { type MutationContext, mutation, object, string } from "apps";
import type { requirements } from "../requirements.js";

export const note = mutation(
	{
		description: "Writes the person's own note on a conversation, or takes it away with an empty text.",
		input: object({ id: string(), text: string() }),
	},
	async (ctx: MutationContext<typeof requirements>, { id, text }) => {
		const mailbox = ctx.user.accounts.gmail.id;
		if (text.trim() === "") ctx.sql.exec("DELETE FROM notes WHERE mailbox = ? AND thread = ?", mailbox, id);
		else
			ctx.sql.exec(
				"INSERT INTO notes (mailbox, thread, text) VALUES (?, ?, ?) ON CONFLICT (mailbox, thread) DO UPDATE SET text = excluded.text",
				mailbox,
				id,
				text.trim(),
			);
		return { id };
	},
);
