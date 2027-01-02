// What a call passes on, as a person reads it: every field, in its pack's order and words, the ones nobody knows under
// their own names. Several things of a kind stand as a list, each to be opened.
import { Collapsible } from "@earendil-works/elanor-react";
import { codeLanguage, ExpandMoreIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import { aboutStep, cellsIn, doesIn, firstCells, stepOf, takesAway, writes } from "../changes.ts";
import { isRecord } from "../json.ts";
import { messages } from "../messages.ts";
import { at, type Card, spoken, visible, type Words } from "../pack.ts";
import type { ConsentInput } from "../requests.ts";
import { Code, type CodeFile, CodeFiles } from "./code.tsx";
import { Drawn, useWords } from "./drawn.tsx";
import styles from "./styles.module.css";

type Of = { readonly card: Card | undefined };

/** What the thing is called, by the first of its card's names that it has. `words`: for a value the card has words for. */
export function nameOf(value: unknown, card: Card | undefined, words?: (said: Words) => string): string {
	for (const path of card?.names ?? []) {
		const found = at(value, path)[0];
		if (typeof found !== "string" || found.trim() === "") continue;
		const values = card?.fields.find((field) => field.path === path)?.values;
		if (words && values && Object.hasOwn(values, found)) return words(values[found]!);
		return visible(found.replace(/\s+/g, " ").trim());
	}
	return "";
}
const isEmpty = (value: unknown) =>
	value === null ||
	value === undefined ||
	value === "" ||
	(Array.isArray(value) ? value.length === 0 : isRecord(value) && Object.keys(value).length === 0);

/** What fits beside its name. */
const isShort = (value: unknown): boolean =>
	Array.isArray(value) && value.length === 1
		? isShort(value[0])
		: isEmpty(value) ||
			cellsIn(value) !== undefined ||
			typeof value === "number" ||
			typeof value === "boolean" ||
			(typeof value === "string" && value.length <= 200 && !value.trim().includes("\n"));

/** The one list of things in a call, if that is what it is about. */
export const thingsIn = (args: Readonly<Record<string, unknown>>): readonly unknown[] =>
	Object.values(args).find((value): value is unknown[] => Array.isArray(value) && value.some(isRecord)) ?? [];

export function Fields({
	card,
	path = "",
	value,
}: Of & { readonly path?: string; readonly value: Readonly<Record<string, unknown>> }) {
	const words = useWords();
	const fields = card?.fields ?? [];
	const rows = Object.entries(value).map(([name, inner]) => {
		const { here, place, said } = named(path, name);
		return { ...lone({ here, inner, said }), name, place: place < 0 ? fields.length : place };
	});
	function named(from: string, name: string) {
		// A name with a dot in it can't be told from a path: it has no words of a pack.
		const here = name.includes(".") || from === "?" ? "?" : from === "" ? name : `${from}.${name}`;
		const place = fields.findIndex((field) => field.path === here);
		const label = fields[place]?.label;
		return { here, place, said: label ? words(label) : visible(spoken(name)) };
	}
	/** Something that holds one thing alone stands in one row with it, both names before it. */
	function lone(row: { here: string; inner: unknown; said: string }): typeof row {
		const [only, ...more] = isRecord(row.inner) ? Object.entries(row.inner) : [];
		if (!only || more.length > 0) return row;
		const { here, said } = named(row.here, only[0]);
		return lone({ here, inner: only[1], said: `${row.said} · ${said}` });
	}
	rows.sort((a, b) => a.place - b.place);
	const isMinor = ({ inner, place }: (typeof rows)[number]) => fields[place]?.minor === true && isShort(inner);
	const main = rows.find(({ here }) => card?.names.includes(here));
	const draw = (some: typeof rows, className: string | undefined) =>
		some.length === 0 ? null : (
			<dl className={className}>
				{some.map((row) => (
					<div className={isShort(row.inner) ? undefined : styles.long} data-field={row.name} key={row.name}>
						<dt>{row.said}</dt>
						<dd className={row === main ? styles.main : undefined}>
							<Value beside={value} card={card} path={row.here} value={row.inner} />
						</dd>
					</div>
				))}
			</dl>
		);
	return (
		<>
			{draw(
				rows.filter((row) => !isMinor(row)),
				styles.fields,
			)}
			{draw(rows.filter(isMinor), styles.minor)}
		</>
	);
}

/** The files a list is: each thing in it a name and code, and nothing else that would go unseen. */
export function filesIn(value: readonly unknown[], card: Card | undefined, path: string): readonly CodeFile[] {
	const code = card?.fields.find((one) => one.as === "code" && one.path.startsWith(`${path}.`));
	const key = code?.path.slice(path.length + 1) ?? "";
	const files = value.flatMap((one): CodeFile[] => {
		if (!isRecord(one)) return [];
		const { [key]: text, ...more } = one;
		const [name, ...others] = Object.values(more);
		if (typeof text !== "string" || typeof name !== "string" || name.trim() === "" || others.length > 0) return [];
		return [{ path: name, text, language: code?.language }];
	});
	return files.length === value.length ? files : [];
}

/** `beside`: what the value is a field of. */
function Value({
	beside,
	card,
	path,
	value,
}: Of & { readonly beside?: Readonly<Record<string, unknown>>; readonly path: string; readonly value: unknown }) {
	const { t } = useMessages(messages);
	const words = useWords();
	const field = card?.fields.find((one) => one.path === path);
	if (isEmpty(value)) return <span className={styles.none}>{t("empty")}</span>;
	if (typeof value === "boolean") return t(value ? "yes" : "no");
	if (typeof value === "string") {
		const said = field?.values && Object.hasOwn(field.values, value) ? field.values[value] : undefined;
		if (!said) {
			const file = typeof beside?.path === "string" ? beside.path : "";
			const language = field?.language ?? codeLanguage(file);
			// Without a service's card, as for a mail's draft, nobody said that the text could be Markdown.
			return (
				<Drawn as={card?.host ? field?.as : (field?.as ?? "text")} of={{ path: file, language }} text={value} />
			);
		}
		return (
			<>
				{words(said)} <span className={styles.none}>({visible(value)})</span>
			</>
		);
	}
	// Google's apps take their changes as steps; only their cards come without a server's name.
	if (!card?.host && path === "requests" && Array.isArray(value)) {
		const steps = value.flatMap((one) => {
			const step = stepOf(one);
			if (!step) return [];
			const { chart, properties, spec } = step.of;
			const inner = properties ?? spec ?? (isRecord(chart) ? chart.spec : undefined);
			const name = nameOf(one, card) || nameOf(step.of, card) || nameOf(inner, card);
			return [{ ...step, does: words(doesIn(step.kind, step.of)), about: aboutStep(step.of, name) }];
		});
		if (steps.length === value.length) return <Steps card={card} path={path} steps={steps} />;
	}
	if (Array.isArray(value)) {
		if (value.every(Array.isArray)) return <Cells rows={value} />;
		const files = filesIn(value, card, path);
		if (files.length > 0) return <CodeFiles files={files} />;
		if (value.length === 1) return <Value card={card} path={path} value={value[0]} />;
		return (
			<ul className={value.some(isRecord) ? styles.things : styles.values}>
				{value.map((one, place) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: what a call passes on never changes
					<li key={place}>
						{isRecord(one) ? (
							<Thing card={card} number={place + 1} path={path} value={one} />
						) : (
							<Value card={card} path={path} value={one} />
						)}
					</li>
				))}
			</ul>
		);
	}
	const cells = card?.host ? undefined : cellsIn(value);
	if (cells)
		return (
			<>
				{cells.cells} <span className={styles.none}>({t("sheetId", cells.sheet)})</span>
			</>
		);
	if (isRecord(value)) return <Fields card={card} path={path} value={value} />;
	return String(value);
}

/** Rows of cells, as they go into a spreadsheet: `null` leaves a cell alone, an empty text clears it. */
function Cells({ rows }: { readonly rows: readonly (readonly unknown[])[] }) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.cells}>
			<table>
				<tbody>
					{rows.map((row, at) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: what a call passes on never changes
						<tr key={at}>
							{row.map((cell, place) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: as above
								<td key={place}>
									{isEmpty(cell) ? (
										<span className={styles.none}>{t(cell === "" ? "empty" : "unchanged")}</span>
									) : (
										visible(typeof cell === "string" ? cell : JSON.stringify(cell))
									)}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

type Step = NonNullable<ReturnType<typeof stepOf>> & { readonly does: string; readonly about: string };

/** The steps of a change, those of one kind in one row. What takes something away stands on top. */
function Steps({ card, path, steps }: Of & { readonly path: string; readonly steps: readonly Step[] }) {
	const kinds = [...Map.groupBy(steps, ({ does }) => does)].map(([does, all]) => ({ does, all }));
	const gone = ({ all }: (typeof kinds)[number]) => all.some(({ kind }) => takesAway(kind));
	const inner = ({ kind, of }: Step) => <Fields card={card} path={`${path}.${kind}`} value={of} />;
	return (
		<ul className={styles.things}>
			{[...kinds.filter(gone), ...kinds.filter((one) => !gone(one))].map(({ all, does }) => (
				<li key={does}>
					<Opens
						about={joined(all.map(({ about }) => about))}
						count={all.length}
						name={does}
						open={all.length < 6 && all.every(({ kind }) => writes(kind))}
					>
						{all.length === 1 ? (
							inner(all[0]!)
						) : (
							<div>
								<ul className={styles.things}>
									{all.map((step, place) => (
										// biome-ignore lint/suspicious/noArrayIndexKey: what a call passes on never changes
										<li key={place}>
											<Opens name={step.about || `${does} ${place + 1}`}>{inner(step)}</Opens>
										</li>
									))}
								</ul>
							</div>
						)}
					</Opens>
				</li>
			))}
		</ul>
	);
}
const joined = (all: readonly string[]) =>
	[...new Set(all.filter(Boolean))].join(all.some((one) => one.includes(" · ")) ? "; " : ", ");

/** One row that opens. `about`: what stands beside its name, on one line until it is open. */
function Opens({
	about,
	children,
	count = 1,
	name,
	open = false,
}: {
	readonly about?: string;
	readonly children: ReactNode;
	readonly count?: number;
	readonly name: string;
	readonly open?: boolean;
}) {
	return (
		<Collapsible.Root defaultOpen={open}>
			<Collapsible.Trigger className={styles.thing}>
				<span className={about ? styles.stepName : styles.thingName}>{name}</span>
				{about ? <span className={styles.stepAbout}>{about}</span> : null}
				{count > 1 ? <span className={styles.codeLong}>{count}×</span> : null}
				<ExpandMoreIcon />
			</Collapsible.Trigger>
			<Collapsible.Panel className={styles.thingOpen}>{children}</Collapsible.Panel>
		</Collapsible.Root>
	);
}

/** What a thing without a name is about, for a service of our own: its cells, or the first word in it. */
function hintIn(value: Record<string, unknown>): string {
	const cells = firstCells(value)?.cells;
	if (cells) return cells;
	const word = Object.values(value).find((one) => typeof one === "string" && one.trim() !== "" && one.length <= 60);
	return typeof word === "string" ? visible(/^[A-Z_]+$/.test(word) ? spoken(word) : word) : "";
}

function Thing({
	card,
	number,
	path,
	value,
}: Of & { readonly number: number; readonly path: string; readonly value: Record<string, unknown> }) {
	const { t } = useMessages(messages);
	return (
		<Opens name={nameOf(value, card) || (card?.host ? "" : hintIn(value)) || t("item", number)}>
			<Fields card={card} path={path} value={value} />
		</Opens>
	);
}

/** The call as it goes out, to the letter, under its button and the ones that answer (`children`). */
export function Exact({ call, children }: { readonly call: ConsentInput; readonly children?: ReactNode }) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(false);
	const id = useId();
	// What can't be seen is written as JSON writes it.
	const code = () =>
		JSON.stringify(call.arguments, null, 2).replace(/[^\P{C}\n]|\p{Zl}|\p{Zp}/gu, (one) =>
			one
				.split("")
				.map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`)
				.join(""),
		);
	return (
		<div>
			<div className={styles.actions}>
				<button
					aria-controls={open ? id : undefined}
					aria-expanded={open}
					className={styles.advanced}
					onClick={() => setOpen(!open)}
					type="button"
				>
					{t("details")} <ExpandMoreIcon />
				</button>
				{children ? <div className={styles.actions}>{children}</div> : null}
			</div>
			{open ? (
				<div className={styles.exactly} id={id}>
					<p className={styles.quiet}>{[call.tool, call.card?.host ?? call.host].filter(Boolean).join(" · ")}</p>
					<Code language="json" path="" text={code()} />
				</div>
			) : null}
		</div>
	);
}
