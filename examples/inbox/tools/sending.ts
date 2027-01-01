// Sending with a way back: a mail waits for a few seconds here before the workflow `deliver` sends it.
import { type MutationContext, mutation, object, string } from "apps";
import type { requirements } from "../requirements.js";
import type { Outgoing } from "../services/gmail.js";

type Changes = MutationContext<typeof requirements>;
const One = object({ id: string() });

export const send = mutation(
	{
		description: "Sends a mail after ten seconds. Until then undo_send stops it.",
		input: object({
			to: string({ minLength: 3 }),
			subject: string().default(""),
			text: string({ minLength: 1 }),
			thread: string({ description: "For an answer: the conversation" }).default(""),
			answers: string({ description: "For an answer: the Message-ID it answers" }).default(""),
		}),
	},
	async (ctx: Changes, { answers, subject, text, thread, to }) => {
		const id = crypto.randomUUID();
		ctx.sql.exec(
			"INSERT INTO outbox (id, mailbox, recipient, subject, text, thread, answers, state) VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting')",
			id,
			ctx.user.accounts.gmail.id,
			to,
			subject,
			text,
			thread,
			answers,
		);
		await ctx.workflows.start({ workflow: "deliver", input: { id }, key: id });
		return { id };
	},
);
export const undo_send = mutation(
	{ description: "Stops a mail that wasn't sent yet, and says whether that worked.", input: One },
	async (ctx: Changes, { id }) => {
		const { rowsWritten } = ctx.sql.exec(
			"UPDATE outbox SET state = 'undone' WHERE id = ? AND mailbox = ? AND state = 'waiting'",
			id,
			ctx.user.accounts.gmail.id,
		);
		return { undone: rowsWritten > 0 };
	},
);

/** From here on the mail goes out. Nothing to send when the person took it back. */
export const claim = mutation(
	{ description: "Only for the workflow deliver: takes a waiting mail to send it.", input: One },
	async (ctx: Changes, { id }) =>
		ctx.sql.transaction(() => {
			const mine = ctx.user.accounts.gmail.id;
			ctx.sql.exec(
				"UPDATE outbox SET state = 'sending' WHERE id = ? AND mailbox = ? AND state = 'waiting'",
				id,
				mine,
			);
			const [mail] = ctx.sql
				.exec<Record<keyof Outgoing, string>>(
					"SELECT id, recipient AS 'to', subject, text, thread, answers FROM outbox WHERE id = ? AND mailbox = ? AND state = 'sending'",
					id,
					mine,
				)
				.toArray();
			return { mail: mail ? { ...mail } : null };
		}),
);
export const sent = mutation(
	{ description: "Only for the workflow deliver: forgets a mail that was sent.", input: One },
	async (ctx: Changes, { id }) =>
		ctx.sql.transaction(() => {
			ctx.sql.exec("DELETE FROM outbox WHERE id = ? AND mailbox = ?", id, ctx.user.accounts.gmail.id);
			return { id };
		}),
);
