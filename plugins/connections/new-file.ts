// A new Google Doc, Sheet or presentation, as an agent asks for it and a person sees it before it is there. Google's own
// tool takes any file in any form: what a person couldn't read on the card isn't taken here.
import { invalid, type JsonObject } from "@earendil-works/pi-roam/v1";

export const NEW_FILE = "create_file";

const KINDS = ["document", "spreadsheet", "presentation"] as const;
type Kind = (typeof KINDS)[number];
const isKind = (value: unknown): value is Kind => KINDS.some((kind) => kind === value);

/** What agents may give `create_file`. */
export const NEW_FILE_TOOL = {
	description:
		"Creates one new Google Doc, Google Sheet or Google Slides presentation in the person's Google Drive. The person sees it whole and decides; the call waits for them. A document can come with its text, a spreadsheet with its rows. A presentation starts empty: fill it with the tools of Google Slides. The answer has the file's ID and its link. It never changes a file that is there.",
	schema: {
		type: "object",
		additionalProperties: false,
		required: ["title", "kind"],
		properties: {
			title: { type: "string", description: "The file's name" },
			kind: { type: "string", enum: [...KINDS] },
			text: {
				type: "string",
				description: "For a document: its text in Markdown. Google makes headings, lists, tables and links of it",
			},
			rows: {
				type: "array",
				items: { type: "array", items: { type: ["string", "number", "boolean", "null"] } },
				description:
					"For a spreadsheet: the rows of its first sheet, headings first. Text that starts with = is a formula",
			},
			folderId: {
				type: "string",
				description:
					"The ID of the folder it goes into. Left out: My Drive. Only where the person named the folder",
			},
		},
	} as JsonObject,
} as const;

const no = (why: string) => invalid("args", `connections: ${why}. Nothing was created`);

const cell = (value: unknown): string => {
	if (value === null) return "";
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	if (typeof value !== "string") throw no("a cell is text, a number, true, false or null");
	return /[",\r\n]|^\s|\s$/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
};

/** The same for Google's own `create_file`. Throws where it isn't what a person can be shown. */
export function forGoogle(args: Readonly<Record<string, unknown>>): Record<string, unknown> {
	const { folderId, kind, rows, text, title, ...others } = args;
	if (Object.keys(others).length > 0) throw no("only title, kind, text, rows and folderId can be given");
	if (typeof title !== "string" || title.trim() === "") throw no("the file needs a title");
	if (!isKind(kind)) throw no("kind is document, spreadsheet or presentation");
	if (folderId !== undefined && (typeof folderId !== "string" || folderId === "")) throw no("folderId must be an ID");
	if (text !== undefined && (kind !== "document" || typeof text !== "string")) throw no("only a document takes text");
	if (rows !== undefined && (kind !== "spreadsheet" || !Array.isArray(rows) || !rows.every(Array.isArray)))
		throw no("only a spreadsheet takes rows, a list of lists");
	const file = { title, ...(folderId === undefined ? {} : { parentId: folderId }) };
	// Google makes its own kind of file of these two.
	if (text) return { ...file, contentMimeType: "text/markdown", textContent: text };
	if (Array.isArray(rows) && rows.length > 0) {
		const textContent = rows.map((row: unknown[]) => row.map(cell).join(",")).join("\r\n");
		return { ...file, contentMimeType: "text/csv", textContent };
	}
	return { ...file, contentMimeType: `application/vnd.google-apps.${kind}` };
}
