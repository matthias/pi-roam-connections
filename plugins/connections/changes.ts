// What the single steps of a change in Google's apps do, in words and cells: Google names them by its API's terms.
import { isRecord } from "./json.ts";
import { at, spoken, visible, type Words } from "./pack.ts";

const w = (en: string, de: string): Words => ({ en, de });
const FORMAT = w("Format cells", "Zellen formatieren");
const FILL = w("Fill in cells", "Zellen ausfüllen");
const CHANGE = w("Change cells", "Zellen ändern");
const EMPTY = w("Empty cells", "Zellen leeren");

/** Those that read badly as Google calls them. Any other stands under its own name, in words. */
const KINDS: Readonly<Record<string, Words>> = {
	addBanding: w("Color rows in turn", "Zeilen abwechselnd färben"),
	addChart: w("Add a chart", "Diagramm einfügen"),
	addConditionalFormatRule: w("Add a rule for colors", "Farbregel hinzufügen"),
	addSheet: w("Add a sheet", "Tabellenblatt hinzufügen"),
	appendCells: w("Add rows", "Zeilen anfügen"),
	autoResizeDimensions: w("Fit widths or heights", "Breiten oder Höhen anpassen"),
	deleteDimension: w("Delete rows or columns", "Zeilen oder Spalten löschen"),
	deleteEmbeddedObject: w("Delete a chart or picture", "Diagramm oder Bild löschen"),
	deleteRange: w("Delete cells", "Zellen löschen"),
	deleteSheet: w("Delete a sheet", "Tabellenblatt löschen"),
	insertDimension: w("Insert rows or columns", "Zeilen oder Spalten einfügen"),
	mergeCells: w("Merge cells", "Zellen verbinden"),
	setBasicFilter: w("Set a filter", "Filter setzen"),
	setDataValidation: w("Limit what cells take", "Eingaben in Zellen begrenzen"),
	sortRange: w("Sort cells", "Zellen sortieren"),
	unmergeCells: w("Split merged cells", "Verbundene Zellen trennen"),
	updateBorders: w("Draw borders", "Rahmen setzen"),
	updateChartSpec: w("Change a chart", "Diagramm ändern"),
	updateDimensionProperties: w("Change rows or columns", "Zeilen oder Spalten ändern"),
	updateSheetProperties: w("Change a sheet's settings", "Einstellungen des Blatts ändern"),
	updateSpreadsheetProperties: w("Change the spreadsheet's settings", "Einstellungen der Tabelle ändern"),
	// Google Docs and Slides.
	createParagraphBullets: w("Make a list", "Liste machen"),
	deleteContentRange: w("Delete text", "Text löschen"),
	deleteObject: w("Delete an element", "Element löschen"),
	insertText: w("Insert text", "Text einfügen"),
	replaceAllText: w("Replace text", "Text ersetzen"),
	updateParagraphStyle: w("Format paragraphs", "Absätze formatieren"),
	updateTextStyle: w("Format text", "Text formatieren"),
};

/** One step: `{ insertText: { … } }` holds everything about it under its only name. */
export function stepOf(value: unknown): { readonly kind: string; readonly of: Record<string, unknown> } | undefined {
	if (!isRecord(value)) return undefined;
	const [only, ...more] = Object.entries(value);
	return only && more.length === 0 && isRecord(only[1]) ? { kind: only[0], of: only[1] } : undefined;
}

/** What a step does. Whatever may change what stands in a cell is never called a format. */
export function doesIn(kind: string, of: Readonly<Record<string, unknown>>): Words {
	if (kind === "repeatCell" || kind === "updateCells") {
		const fields = typeof of.fields === "string" ? of.fields.replace(/\s/g, "") : "";
		if (/^userEnteredFormat(\([^()]*(\([^()]*\)[^()]*)*\)|[.\w]*)(,userEnteredFormat[.\w]*)*$/.test(fields))
			return FORMAT;
		if (valuesIn(of).length > 0) return FILL;
		return kind === "updateCells" && of.rows === undefined ? EMPTY : CHANGE;
	}
	return Object.hasOwn(KINDS, kind) ? KINDS[kind]! : { en: visible(spoken(kind)) };
}
export const takesAway = (kind: string): boolean => /^(delete|clear|remove|trim)/.test(kind);

/** What puts text into a document: that is what a person reads before they say yes, so it stands open. */
export const writes = (kind: string): boolean => kind === "insertText" || kind === "replaceAllText";

/** What a step writes into cells, in their order. */
export const valuesIn = (of: unknown): string[] =>
	["rows.values.userEnteredValue", "cell.userEnteredValue"]
		.flatMap((path) => at(of, path))
		.flatMap((one) => (isRecord(one) ? Object.values(one) : []))
		.map((one) => visible(String(one)));

const column = (index: number): string =>
	index < 26
		? String.fromCharCode(65 + index)
		: column(Math.floor(index / 26) - 1) + String.fromCharCode(65 + (index % 26));
const whole = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const EDGES = ["startRowIndex", "endRowIndex", "startColumnIndex", "endColumnIndex"] as const;

/** Cells as a person names them, `A1:F1`, when `value` holds nothing but such a place. Google counts from 0. */
export function cellsIn(value: unknown): { readonly cells: string; readonly sheet: number } | undefined {
	if (!isRecord(value)) return undefined;
	const { sheetId: sheet = 0, ...rest } = value;
	const names = Object.keys(rest);
	if (!whole(sheet) || names.length === 0 || !Object.values(rest).every(whole)) return undefined;
	const all = rest as Record<string, number>;
	if (names.every((name) => name === "rowIndex" || name === "columnIndex"))
		return { cells: `${column(all.columnIndex ?? 0)}${(all.rowIndex ?? 0) + 1}`, sheet };
	if (!names.every((name) => (EDGES as readonly string[]).includes(name))) return undefined;
	const { endColumnIndex: right, endRowIndex: bottom, startColumnIndex: left, startRowIndex: top } = all;
	// Open to a side: only what goes on to the end at the right or the bottom has a short name.
	if ((left ?? 0) >= (right ?? Number.POSITIVE_INFINITY) || (top ?? 0) >= (bottom ?? Number.POSITIVE_INFINITY))
		return undefined;
	const rows = top !== undefined || bottom !== undefined;
	const columns = left !== undefined || right !== undefined;
	if ((rows && bottom === undefined) || (columns && right === undefined)) return undefined;
	const from = `${columns ? column(left ?? 0) : ""}${rows ? (top ?? 0) + 1 : ""}`;
	const to = `${columns ? column(right! - 1) : ""}${rows ? bottom : ""}`;
	return { cells: from === to && rows && columns ? from : `${from}:${to}`, sheet };
}

/** The first cells anywhere in `value`. */
export function firstCells(value: unknown): ReturnType<typeof cellsIn> {
	const here = cellsIn(value);
	if (here) return here;
	for (const inner of Array.isArray(value) ? value : isRecord(value) ? Object.values(value) : []) {
		const found = firstCells(inner);
		if (found) return found;
	}
	return undefined;
}

/** What one step is about, in short: where, and what goes there. */
export function aboutStep(of: Record<string, unknown>, name: string): string {
	const place = name || firstCells(of)?.cells || rowsIn(of.range ?? of.dimensions);
	const all = valuesIn(of);
	const words = all.slice(0, 4).join(", ");
	return [place, words && `${words.length > 80 ? `${words.slice(0, 80)}…` : words}${all.length > 4 ? ", …" : ""}`]
		.filter(Boolean)
		.join(" · ");
}
/** Rows or columns as a whole: `2:5`, `A:C`. */
function rowsIn(value: unknown): string {
	if (!isRecord(value) || !whole(value.startIndex) || !whole(value.endIndex) || value.endIndex <= value.startIndex)
		return "";
	const { dimension, endIndex, startIndex } = value;
	if (dimension === "ROWS") return `${startIndex + 1}:${endIndex}`;
	return dimension === "COLUMNS" ? `${column(startIndex)}:${column(endIndex - 1)}` : "";
}
