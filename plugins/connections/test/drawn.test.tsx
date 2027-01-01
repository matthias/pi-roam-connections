// Long texts in a question: folded with a button. Code has a box with all of it, and opens large.
import assert from "node:assert/strict";
import { it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor, within } from "@testing-library/dom";
import { CodeFiles } from "../web/code.tsx";
import { Drawn } from "../web/drawn.tsx";

const LONG = `${Array.from({ length: 60 }, (_, line) => `const line${line} = ${line};`).join("\n")}\nawait removeAll();`;

it("shows all of the code, however long it is", async () => {
	const { render, screen, user } = await componentPage({ as: "editor" });
	render(<Drawn as="code" text={LONG} />);
	await screen.findByText(/await removeAll\(\);/);
	screen.getByText("Code · 61 lines");
	assert.equal(screen.queryByRole("button", { name: /show all/i }), null);
	await user.click(screen.getByRole("button", { name: "Open large" }));
	const dialog = await screen.findByRole("dialog");
	assert.match(dialog.textContent ?? "", /await removeAll\(\);/);
	assert.equal(screen.queryByRole("tree"), null, "one file needs no tree");
	await user.click(screen.getByRole("button", { name: "Close" }));
	await waitFor(() => assert.equal(screen.queryByRole("dialog"), null));
});

it("shows several files by name, and large beside a tree of their folders", async () => {
	const { render, screen, user } = await componentPage({ as: "editor" });
	const files = [
		{ path: "index.ts", text: "first" },
		{ path: "workflows/digest.ts", text: "second\u200b" },
		{ path: "workflows/digest.ts", text: "third" },
	];
	render(<CodeFiles files={files} />);
	await screen.findByText("first");
	assert.equal(screen.getAllByText("workflows/digest.ts").length, 2, "a name that is there twice shows twice");
	await user.click(screen.getByRole("button", { name: "Open all 3 files large" }));
	const dialog = within(await screen.findByRole("dialog"));
	const rows = dialog.getAllByRole("treeitem").map((row) => row.textContent);
	assert.deepEqual(rows, ["workflows", "digest.ts", "digest.ts", "index.ts"]);
	await user.click(dialog.getAllByRole("treeitem")[1]!);
	await dialog.findByText(/^second/);
	assert.doesNotMatch(document.body.textContent ?? "", /\u200b/, "nothing hides in code");
});

it("still folds another long text", async () => {
	const { render, screen } = await componentPage({ as: "editor" });
	render(<Drawn as="text" text={LONG} />);
	assert.equal((await screen.findByRole("button")).getAttribute("aria-expanded"), "false");
});
