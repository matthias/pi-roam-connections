// The card of a change in a Google app: what it is about stands above everything that goes out.
import assert from "node:assert/strict";
import { it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor } from "@testing-library/dom";
import { ownCard } from "../plugins/connections/own-cards.ts";
import type { ConsentAnswer } from "../plugins/connections/requests.ts";
import type { BuiltInId } from "../plugins/connections/services.ts";
import { ConsentDescription, ConsentForm } from "../plugins/connections/web/consent-form.tsx";

type Props = Parameters<typeof ConsentForm>[0];

async function show(service: BuiltInId, tool: string, given: Record<string, unknown>, fact: string, ...more: string[]) {
	return shown(service, tool, given, "open", fact, ...more);
}
async function shown(
	service: BuiltInId,
	tool: string,
	given: Record<string, unknown>,
	status: string,
	fact: string,
	...more: string[]
) {
	const page = await componentPage({ as: "editor" });
	const answers: ConsentAnswer[] = [];
	const card = { ...ownCard(service, tool)!, facts: [fact, ...more].map((en) => ({ en })) };
	const input = { service, tool, account: "me@example.com", arguments: given, line: "l1", card };
	const props = {
		input,
		canAnswer: status === "open",
		pending: false,
		failed: false,
		answer: async (value: ConsentAnswer) => void answers.push(value),
		decline: async () => {},
		status,
	} as unknown as Props;
	page.render(
		<section>
			<h2>
				<ConsentDescription input={props.input} />
			</h2>
			<ConsentForm {...props} />
		</section>,
	);
	await page.screen.findByText((words) => words.startsWith(fact));
	return { answers, card, page };
}

it("shows the event's name, the fields in words, and gives the yes with the card", async () => {
	const { answers, card, page } = await show(
		"calendar",
		"update_event",
		{ eventId: "e1", summary: "Kickoff Brook & Sons", startTime: "2027-01-12T10:00:00" },
		"Event: Kickoff",
		"Google may email the guests about this.",
	);
	const [first, second] = [...document.querySelectorAll("[data-facts] li")].map((one) => one.getBoundingClientRect());
	assert.ok(second!.top >= first!.bottom, "each on a line of its own");
	page.screen.getByRole("heading", { name: "Google Calendar: Change an event" });
	page.screen.getByText("Kickoff Brook & Sons");
	const facts = document.querySelector("[data-facts]")!;
	const fields = document.querySelector("dl")!;
	assert.ok(facts.compareDocumentPosition(fields) & Node.DOCUMENT_POSITION_FOLLOWING);
	await page.user.click(page.screen.getByRole("button", { name: "Allow once" }));
	await waitFor(() => assert.equal(answers.length, 1));
	assert.deepEqual((answers[0] as { yes: { card: unknown } }).yes.card, card);
});

it("draws cells as a table, formulas as they are, and says what is cleared", async () => {
	const values = [
		["Design", 12, "=B2*95"],
		["Build", 40, null],
		["", true, "x"],
	];
	const { page } = await show(
		"sheets",
		"append_values",
		{ spreadsheetId: "s1", range: "'2026'!A1", values },
		"Spreadsheet: Budget",
	);
	const cells = [...page.screen.getByRole("table").querySelectorAll("td")].map(({ textContent }) => textContent);
	assert.deepEqual(cells, ["Design", "12", "=B2*95", "Build", "40", "unchanged", "empty", "true", "x"]);
});

it("names each of several changes in a document by what it does", async () => {
	const requests = [
		{ replaceAllText: { containsText: { text: "old street 1" }, replaceText: "New street 2" } },
		{ deleteContentRange: { range: { startIndex: 5, endIndex: 90 } } },
	];
	const { page } = await show("docs", "update_doc", { documentId: "d1", requests }, "Document: Contract");
	page.screen.getByRole("button", { name: /^Replace text New street 2/ });
	page.screen.getByRole("button", { name: /^Delete text/ });
});

it("keeps a change of a spreadsheet to one row for each kind, with its cells, and hides nothing", async () => {
	const range = (top: number, bottom: number, left: number, right: number) => ({
		...{ sheetId: 0, startRowIndex: top, endRowIndex: bottom, startColumnIndex: left, endColumnIndex: right },
	});
	const bold = (at: object) => ({
		repeatCell: {
			range: at,
			cell: { userEnteredFormat: { textFormat: { bold: true } } },
			fields: "userEnteredFormat(textFormat.bold,backgroundColor)",
		},
	});
	const fill = (row: number, ...texts: string[]) => ({
		updateCells: {
			start: { sheetId: 0, rowIndex: row, columnIndex: 0 },
			rows: [{ values: texts.map((stringValue) => ({ userEnteredValue: { stringValue } })) }],
			fields: "userEnteredValue",
		},
	});
	const clears = { repeatCell: { range: range(0, 9, 0, 9), cell: {}, fields: "userEnteredFormat,userEnteredValue" } };
	const requests = [
		{ updateSheetProperties: { properties: { sheetId: 0, title: "Overview" }, fields: "title" } },
		fill(0, "Month", "Revenue"),
		fill(1, "January", "1200"),
		...[0, 1, 2, 3, 4, 5, 6].map((at) => bold(range(at, at + 1, 0, 28))),
		clears,
		{ deleteDimension: { range: { sheetId: 0, dimension: "ROWS", startIndex: 19, endIndex: 30 } } },
	];
	const { page } = await show("sheets", "update_spreadsheet", { spreadsheetId: "s1", requests }, "Spreadsheet: Sales");
	const rows = () => page.screen.getAllByRole("button").map(({ textContent }) => textContent);
	assert.deepEqual(rows().slice(0, 5), [
		"Delete rows or columns20:30",
		"Change a sheet's settingsOverview",
		"Fill in cellsA1 · Month, Revenue; A2 · January, 12002×",
		"Format cellsA1:AB1, A2:AB2, A3:AB3, A4:AB4, A5:AB5, A6:AB6, A7:AB77×",
		"Change cellsA1:I9",
	]);
	await page.user.click(page.screen.getByRole("button", { name: /^Format cells/ }));
	await page.user.click(await page.screen.findByRole("button", { name: "A3:AB3" }));
	await page.screen.findByText(/Text format · Bold/);
	page.screen.getByText("(sheet ID 0)");
});

it("names a single change by its title, and the parts of a chart by their cells", async () => {
	const column = (at: number) => ({
		sourceRange: {
			sources: [{ sheetId: 0, startRowIndex: 3, endRowIndex: 16, startColumnIndex: at, endColumnIndex: at + 1 }],
		},
	});
	const basicChart = {
		chartType: "COMBO",
		axis: [{ position: "BOTTOM_AXIS" }, { position: "LEFT_AXIS" }],
		series: [{ series: column(1) }, { series: column(2) }],
	};
	const spec = { title: "Revenue by month", basicChart };
	const requests = [{ updateChartSpec: { chartId: 16, spec } }];
	const { page } = await show("sheets", "update_spreadsheet", { spreadsheetId: "s1", requests }, "Spreadsheet: Sales");
	assert.equal(page.screen.queryByText("COMBO"), null);
	await page.user.click(page.screen.getByRole("button", { name: /^Change a chart Revenue by month/ }));
	await page.screen.findByText("COMBO");
	for (const name of ["Bottom axis", "Left axis", "B4:B16", "C4:C16"]) page.screen.getByRole("button", { name });
});

it("names an answered change by its file, and a new chart by its title", async () => {
	const spec = { title: "Revenue by month", basicChart: { chartType: "COLUMN" } };
	const requests = [{ addChart: { chart: { spec } } }, { addChart: { chart: { spec } } }];
	const given = { spreadsheetId: "s1", requests };
	const { page } = await shown("sheets", "update_spreadsheet", given, "resolved", "Spreadsheet: Sales");
	await page.user.click(page.screen.getByRole("button", { name: /^Spreadsheet: Sales.*Allow once$/ }));
	await page.screen.findByRole("button", { name: /^Add a chart Revenue by month/ });
});
