// Reading the inbox, and taking conversations out of it and back.
import { type MutationContext, mutation, object, type QueryContext, query, string } from "apps";
import type { requirements } from "../requirements.js";
import { label, rows, thread } from "../services/gmail.js";

type Reads = QueryContext<typeof requirements>;
type Changes = MutationContext<typeof requirements>;
const One = object({ id: string({ description: "The conversation's id from list" }) });
const gmailOf = ({ fetch, signal, user }: Reads | Changes) => ({ fetch, signal, account: user.accounts.gmail });

export const list = query(
	{
		description: "The newest conversations in the inbox with the notes on them, or what a Gmail search finds.",
		input: object({
			search: string().default(""),
			page: string().default(""),
			known: string({
				description:
					"For the page: `id:version` of each row it has, with spaces. Of those it gets no more than that.",
			}).default(""),
		}),
	},
	async (ctx: Reads, { known, page, search }) => {
		const found = await rows(gmailOf(ctx), search, page, known);
		const notes = new Map(
			ctx.sql
				.exec<{ thread: string; text: string }>(
					"SELECT thread, text FROM notes WHERE mailbox = ?",
					ctx.user.accounts.gmail.id,
				)
				.toArray()
				.map((one) => [one.thread, one.text]),
		);
		return { ...found, rows: found.rows.map((row) => ({ ...row, note: notes.get(row.id) ?? "" })) };
	},
);
export const open = query(
	{ description: "One conversation with its messages as text.", input: One },
	(ctx: Reads, { id }) => thread(gmailOf(ctx), id),
);
export const seen = mutation(
	{ description: "Marks a conversation as read.", input: One },
	async (ctx: Changes, { id }) => {
		await label(gmailOf(ctx), id, { removeLabelIds: ["UNREAD"] });
		return { id };
	},
);
export const archive = mutation(
	{ description: "Archives a conversation: it leaves the inbox and stays in Gmail.", input: One },
	async (ctx: Changes, { id }) => {
		await label(gmailOf(ctx), id, { removeLabelIds: ["INBOX"] });
		return { id };
	},
);
export const restore = mutation(
	{ description: "Puts an archived conversation back into the inbox.", input: One },
	async (ctx: Changes, { id }) => {
		await label(gmailOf(ctx), id, { addLabelIds: ["INBOX"] });
		return { id };
	},
);
