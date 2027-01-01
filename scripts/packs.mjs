// Writes plugins/connections/packs/files.ts: every pack's files as text, since a plugin's server can't import a SKILL.md.
// And ready-files.ts: the ready apps in examples/, which agents put at Executor for a person.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = fileURLToPath(new URL("../plugins/connections/packs/", import.meta.url));
const folders = readdirSync(at, { withFileTypes: true })
	.filter((one) => one.isDirectory())
	.map(({ name }) => name)
	.sort();
const packs = folders.map((folder) =>
	readdirSync(at + folder, { recursive: true, withFileTypes: true })
		.filter((one) => one.isFile() && !one.name.startsWith("."))
		.map((one) => `${one.parentPath}/${one.name}`.slice(at.length + folder.length + 1))
		.sort()
		.map(
			(path) =>
				`\t\t${JSON.stringify(path)}:\n\t\t\t${JSON.stringify(readFileSync(`${at}${folder}/${path}`, "utf8"))},\n`,
		)
		.join(""),
);
writeFileSync(
	`${at}files.ts`,
	`// Written by scripts/packs.mjs from the folders beside it: don't edit.\nimport type { PackFiles } from "../server/packs.ts";\n\nexport const PACKS: readonly PackFiles[] = [\n${packs.map((files) => `\t{\n${files}\t},\n`).join("")}];\n`,
);
const examples = fileURLToPath(new URL("../examples/", import.meta.url));
const ready = Object.fromEntries(
	readdirSync(examples, { withFileTypes: true })
		.filter((one) => one.isDirectory())
		.map(({ name }) => [
			name,
			readdirSync(examples + name, { recursive: true, withFileTypes: true })
				.filter((one) => one.isFile() && !one.name.startsWith("."))
				.map((one) => `${one.parentPath}/${one.name}`.slice(examples.length + name.length + 1))
				.sort((a, b) => a.localeCompare(b))
				.map((path) => ({ path, content: readFileSync(`${examples}${name}/${path}`, "utf8") })),
		]),
);
const written = fileURLToPath(new URL("../plugins/connections/ready-files.ts", import.meta.url));
writeFileSync(
	written,
	`// Written by scripts/packs.mjs from examples/: don't edit.\nexport const EXAMPLES: Readonly<Record<string, readonly { readonly path: string; readonly content: string }[]>> = ${JSON.stringify(ready)};\n`,
);
// The other files are formatted by hand first: `npx biome check --write`.
execFileSync(fileURLToPath(new URL("../node_modules/.bin/biome", import.meta.url)), [
	"format",
	"--write",
	`${at}files.ts`,
	written,
]);
