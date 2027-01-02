// The workflows in an app at Executor, where a person starts, switches, stops and deletes them: each a press of theirs.
// Names, descriptions and results are the app's own words: they stand as plain text.
import { Button, Checkbox, Collapsible, Input, TextArea } from "@earendil-works/elanor-react";
import { formatTime } from "@earendil-works/pi-roam/v1";
import {
	ConfirmSheet,
	ErrorLine,
	ExpandMoreIcon,
	SwitchRow,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { AppBehind, Connection, Flow, FlowRun, FlowSchedule } from "../contract.ts";
import { isRecord } from "../json.ts";
import { messages } from "../messages.ts";
import { type Card, spoken, visible } from "../pack.ts";
import { AppPage, hadPage, keepPage } from "./app-page.tsx";
import { Fields } from "./given.tsx";
import { Titled } from "./parts.tsx";
import type { Manage } from "./places.ts";
import styles from "./styles.module.css";

/** How often Pi looks how a run goes on, while one does. */
const LOOK_MS = 4_000;
const FIRST = 3;
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const STATUS = {
	waiting: "flowIsWaiting",
	running: "flowIsRunning",
	done: "flowIsDone",
	failed: "flowIsFailed",
	stopped: "flowIsStopped",
} as const satisfies Record<FlowRun["status"], string>;
const goesOn = ({ status }: FlowRun) => status === "running" || status === "waiting";

type At = {
	readonly account: Connection["account"];
	readonly app: AppBehind;
	readonly manage: Manage;
};

/** What is in an app: `flow` is `undefined` while Pi looks, and for one with neither workflows nor a page. */
export interface Seen {
	readonly flow: Flow | undefined;
	/** Whether it has a page: as this browser remembers it until Executor says, `undefined` when neither does. */
	readonly page: boolean | undefined;
	readonly error: string | undefined;
	readonly look: () => Promise<void>;
	/** It was deleted. */
	readonly gone: () => void;
}
export function useFlow({ account, app, manage }: Omit<At, "manage"> & { readonly manage: Manage | undefined }): Seen {
	const looking = useAction(manage);
	const [flow, setFlow] = useState<Flow>();
	const [page, setPage] = useState<boolean>();
	const busy = useRef(false);
	const there = manage !== undefined && app.app !== undefined;
	const look = useEffectEvent(async () => {
		if (busy.current || !manage || !there) return;
		busy.current = true;
		const result = await looking.overlap((ctx) => manage.flows({ account, app: app.id }, ctx));
		busy.current = false;
		if (result.kind !== "done") return;
		const [found] = result.value;
		setFlow(found);
		setPage(found?.page === true);
		keepPage(app.id, found?.page === true);
	});
	const running = flow?.runs.some(goesOn) ?? false;
	// biome-ignore lint/correctness/useExhaustiveDependencies: looked at anew for another app.
	useEffect(() => {
		void look();
		const back = () => void look();
		window.addEventListener("focus", back);
		return () => window.removeEventListener("focus", back);
	}, [account, app.id, there]);
	useEffect(() => {
		if (!running) return;
		const timer = setInterval(() => void look(), LOOK_MS);
		return () => clearInterval(timer);
	}, [running]);
	const known = page ?? (app.app === undefined ? false : (hadPage(app.id) ?? (looking.error ? false : undefined)));
	return {
		flow,
		page: known,
		error: looking.error,
		look: () => look(),
		gone: () => {
			setFlow(undefined);
			setPage(false);
			keepPage(app.id, false);
		},
	};
}

/** What is in all the apps of an account. An app with nothing but tools isn't among them. */
export function useFlowsIn(account: Connection["account"], manage: Manage | undefined): readonly Flow[] {
	const looking = useAction(manage);
	const [flows, setFlows] = useState<readonly Flow[]>([]);
	const there = manage !== undefined;
	const look = useEffectEvent(async () => {
		if (!manage) return;
		const result = await looking.overlap((ctx) => manage.flows({ account }, ctx));
		if (result.kind !== "done") return;
		setFlows(result.value);
		// Asked about all of them, Executor is only asked for what runs: `page` isn't said.
		for (const { id, page } of result.value) if (page !== undefined) keepPage(id, page);
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: looked at anew for another account.
	useEffect(() => void look(), [account, there]);
	return flows;
}

/** When it runs and how it went last, for one line. `""` for an app that does nothing by itself. */
export function useSummary() {
	const { t } = useMessages(messages);
	const times = useTimes();
	return ({ runs, schedules }: Flow): { readonly text: string; readonly failed: boolean } => {
		const [last] = runs;
		const on = schedules.filter((one) => one.on);
		if (schedules.length === 0) return { text: "", failed: false };
		const failed = last?.status === "failed";
		const words = on.length > 0 ? on.map(times) : [t("flowTimesOff")];
		if (last) words.push(failed ? t("flowLastFailed") : t("flowLast", timeOf(Date.parse(last.at))));
		return { text: words.join(" · "), failed };
	};
}

/** In the chat, for the one app it is about: its page, or its workflows with the last time they ran. */
/** Holds what is in it back until the person gets to it: a long chat may have the same page on many cards. */
function Near({ children, className }: { readonly children: ReactNode; readonly className: string | undefined }) {
	const box = useRef<HTMLDivElement>(null);
	const [near, setNear] = useState(false);
	useEffect(() => {
		if (!box.current) return;
		const watch = new IntersectionObserver((seen) => {
			if (!seen.some(({ isIntersecting }) => isIntersecting)) return;
			setNear(true);
			watch.disconnect();
		});
		watch.observe(box.current);
		return () => watch.disconnect();
	}, []);
	return (
		<div className={className} ref={box}>
			{near ? children : null}
		</div>
	);
}

export function FlowsInChat({
	manage,
	...at
}: Omit<At, "manage"> & {
	/** Whether the person may change something there. */
	readonly changes: boolean;
	readonly manage: Manage | undefined;
}) {
	const seen = useFlow({ ...at, manage });
	const { account, app, changes } = at;
	if (!manage) return null;
	if (changes && seen.page)
		return (
			<Near className={styles.appInChat}>
				<AppPage account={account} app={app} manage={manage} />
			</Near>
		);
	return seen.flow || seen.error ? (
		<div className={styles.rules}>
			<FlowsOf {...at} flat={1} manage={manage} seen={seen} />
		</div>
	) : null;
}

export function FlowsOf({
	account,
	app,
	flat,
	changes,
	manage,
	seen: { error, flow, look },
}: At & {
	/** Inside another box: lines without headings, with this many runs. */
	readonly flat?: number;
	readonly changes: boolean;
	readonly seen: Seen;
}) {
	const { t } = useMessages(messages);
	const [whole, setWhole] = useState(false);
	if (!flow) return error ? <ErrorLine text={error} /> : null;
	const at = { account, app, manage };
	const { schedules, workflows } = flow;
	const { runs } = flow;
	const works = workflows.map((one) => (
		<Workflow {...at} changes={changes} key={one.name} one={one} onStarted={look} />
	));
	const planned = schedules.map((one) => (
		<Schedule {...at} changes={changes} key={`at ${one.name}`} one={one} onDone={look} />
	));
	const ran = runs
		.slice(0, flat ?? (whole ? runs.length : FIRST))
		.map((run) => (
			<Run {...at} changes={changes} key={run.id} named={workflows.length > 1} onDone={look} run={run} />
		));
	if (flat !== undefined)
		return workflows.length > 0 ? (
			<ul className={styles.flat}>
				{works}
				{planned}
				{ran}
			</ul>
		) : null;
	return (
		<>
			{workflows.length > 0 ? (
				<Titled title={t("flowsRules")}>
					<ul className={styles.box}>{works}</ul>
				</Titled>
			) : null}
			{schedules.length > 0 ? (
				<Titled title={t("flowTimes")}>
					<ul className={`${styles.box} ${styles.planned}`}>{planned}</ul>
				</Titled>
			) : null}
			{workflows.length > 0 ? (
				<Titled
					end={
						runs.length > FIRST ? (
							<button className={styles.linkButton} onClick={() => setWhole(!whole)} type="button">
								{t(whole ? "showFewer" : "showAllLines")}
							</button>
						) : undefined
					}
					title={t("flowRuns")}
				>
					{runs.length === 0 ? (
						<p className={styles.quiet}>{t("flowRunsNone")}</p>
					) : (
						<ul className={styles.box}>{ran}</ul>
					)}
				</Titled>
			) : null}
		</>
	);
}

/** Apart from all else, at the end of a page. Only for an app that an agent wrote. */
export function DeleteApp({ account, app, manage, seen: { flow, gone } }: At & { readonly seen: Seen }) {
	const { t } = useMessages(messages);
	const [deleting, setDeleting] = useState(false);
	if (!flow) return null;
	return (
		<div className={styles.inline}>
			<button className={styles.textButton} onClick={() => setDeleting(true)} type="button">
				{t("flowDelete")}
			</button>
			{deleting ? (
				<ConfirmSheet
					act={t("flowDelete")}
					onClose={() => setDeleting(false)}
					onConfirm={async (ctx) => {
						await manage.removeFlow({ account, app: app.id }, ctx);
						gone();
					}}
					text={t("flowDeleteText")}
					title={t("flowDeleteTitle", app.title)}
				/>
			) : null}
		</div>
	);
}

interface Asked {
	readonly name: string;
	readonly about: string;
	readonly needed: boolean;
	readonly type: string;
}
/** What a workflow asks for, from its own schema. */
function askedBy(schema: Flow["workflows"][number]["input"]): Asked[] {
	const needed = Array.isArray(schema.required) ? schema.required : [];
	return Object.entries(isRecord(schema.properties) ? schema.properties : {}).map(([name, one]) => {
		const { description, title, type } = isRecord(one) ? one : {};
		return {
			name,
			about: [title, description].find((text): text is string => typeof text === "string") ?? "",
			needed: needed.includes(name),
			type: typeof type === "string" ? type : "",
		};
	});
}

function Workflow({
	account,
	app,
	changes,
	manage,
	one: { about, inner, input, name },
	onStarted,
}: At & {
	readonly changes: boolean;
	readonly one: Flow["workflows"][number];
	readonly onStarted: () => Promise<void>;
}) {
	const { t } = useMessages(messages);
	const action = useAction(manage);
	const [open, setOpen] = useState(false);
	const [given, setGiven] = useState<Readonly<Record<string, string | boolean>>>({});
	const [wrong, setWrong] = useState("");
	const asked = askedBy(input);
	const start = async () => {
		const values: Record<string, never> = {};
		for (const { name, type } of asked) {
			const value = given[name] ?? (type === "boolean" ? false : "");
			if (value === "") continue;
			if (type === "string" || type === "boolean") values[name] = value as never;
			else
				try {
					values[name] = JSON.parse(String(value)) as never;
				} catch {
					return setWrong(t("flowNotJson", visible(name)));
				}
		}
		setWrong("");
		const result = await action.run((ctx) =>
			manage.startFlow({ account, app: app.id, workflow: name, input: values }, ctx),
		);
		if (result.kind !== "done") return;
		setOpen(false);
		await onStarted();
	};
	return (
		<li className={styles.item}>
			<div className={styles.row}>
				<span className={styles.words}>
					<span>{visible(spoken(name))}</span>
					{about ? <span className={styles.about}>{visible(about)}</span> : null}
					{inner ? <span className={styles.about}>{t("flowInner")}</span> : null}
				</span>
				{changes && !inner && !open ? (
					<Button
						aria-label={t("flowStartName", visible(spoken(name)))}
						hierarchy="secondary"
						onClick={() => (asked.length > 0 ? setOpen(true) : void start())}
						pending={action.pending}
					>
						{t("flowStart")}
					</Button>
				) : null}
			</div>
			{action.error || wrong ? <ErrorLine text={wrong || (action.error ?? "")} /> : null}
			{open ? (
				<form
					className={`${styles.asking} ${styles.section}`}
					onSubmit={(event) => {
						event.preventDefault();
						void start();
					}}
				>
					{asked.map((field) => (
						<Field
							field={field}
							key={field.name}
							onChange={(value) => setGiven({ ...given, [field.name]: value })}
							value={given[field.name]}
						/>
					))}
					<div className={styles.actions}>
						<Button hierarchy="tertiary" onClick={() => setOpen(false)}>
							{t("cancel")}
						</Button>
						<Button
							disabled={asked.some(({ name, needed, type }) => needed && type !== "boolean" && !given[name])}
							hierarchy="primary"
							pending={action.pending}
							type="submit"
						>
							{t("flowStart")}
						</Button>
					</div>
				</form>
			) : null}
		</li>
	);
}

function Field({
	field: { about, name, type },
	onChange,
	value,
}: {
	readonly field: Asked;
	readonly onChange: (value: string | boolean) => void;
	readonly value: string | boolean | undefined;
}) {
	const { t } = useMessages(messages);
	const id = useId();
	const label = visible(spoken(name));
	if (type === "boolean")
		return (
			<label className={styles.plain} htmlFor={id}>
				<Checkbox.Root checked={value === true} id={id} onCheckedChange={(on) => onChange(on === true)}>
					<Checkbox.Indicator />
				</Checkbox.Root>
				{label}
			</label>
		);
	const text = typeof value === "string" ? value : "";
	const simple = type === "string" || type === "number" || type === "integer";
	return (
		<div className={styles.labelled}>
			<label htmlFor={id}>{simple ? label : t("flowJson", label)}</label>
			{simple ? (
				<Input
					autoComplete="off"
					id={id}
					inputMode={type === "string" ? "text" : "decimal"}
					onChange={(event) => onChange(event.currentTarget.value)}
					value={text}
				/>
			) : (
				<TextArea id={id} onChange={(event) => onChange(event.currentTarget.value)} rows={3} value={text} />
			)}
			{about ? <span className={styles.quiet}>{visible(about)}</span> : null}
		</div>
	);
}

const DAY_MS = 24 * 60 * 60_000;
/** The time alone for what is less than a day away. */
const timeOf = (at: number): string =>
	formatTime(
		at,
		Math.abs(at - Date.now()) < DAY_MS
			? { timeStyle: "short" }
			: { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" },
	);

/** The usual cron lines in words, any other as it is. */
function useTimes() {
	const { t } = useMessages(messages);
	return ({ cron, every, zone }: FlowSchedule): string => {
		const often = (minutes: number) => (minutes === 60 ? t("flowHourly") : t("flowEvery", minutes));
		if (!cron) return often(Math.round(every / 60_000));
		const [, past, step] = /^(?:(\d{1,2})|\*(?:\/(\d{1,2}))?) \* \* \* \*$/.exec(cron) ?? [];
		if (past !== undefined) return +past === 0 ? t("flowHourly") : t("flowHourlyAt", past.padStart(2, "0"));
		if (/^\*(?:\/\d{1,2})? \* \* \* \*$/.test(cron)) return often(+(step ?? 1));
		const [, minute = "", hour = "", rest = ""] = /^(\d{1,2}) (\d{1,2}) \* \* (\S+)$/.exec(cron) ?? [];
		const at = formatTime(Date.UTC(1970, 0, 4, +hour, +minute), { timeStyle: "short", timeZone: "UTC" });
		const day = DAYS.includes(rest.toUpperCase())
			? DAYS.indexOf(rest.toUpperCase())
			: /^[0-7]$/.test(rest)
				? +rest % 7
				: -1;
		const words =
			rest === "*"
				? t("flowDaily", at)
				: /^(?:MON-FRI|1-5)$/i.test(rest)
					? t("flowWeekdays", at)
					: day >= 0
						? // The fourth of January 1970 was a Sunday.
							t(
								"flowWeekly",
								formatTime(Date.UTC(1970, 0, 4 + day, 12), { weekday: "long", timeZone: "UTC" }),
								at,
							)
						: cron;
		// Where the person is, nobody has to say which clock is meant.
		return zone === Intl.DateTimeFormat().resolvedOptions().timeZone ? words : `${words} (${visible(zone)})`;
	};
}

function Schedule({
	account,
	app,
	changes,
	manage,
	one,
	onDone,
}: At & {
	readonly changes: boolean;
	readonly one: FlowSchedule;
	readonly onDone: () => Promise<void>;
}) {
	const { t } = useMessages(messages);
	const action = useAction(manage);
	const times = useTimes();
	const next = Date.parse(one.next);
	const lines = [
		times(one),
		...(one.mine ? [] : [t("flowForAll")]),
		...(one.on && !Number.isNaN(next) ? [t("flowNext", timeOf(next))] : []),
	];
	return (
		<>
			<SwitchRow
				checked={one.on}
				description={lines.join(" · ")}
				disabled={!changes || action.pending}
				label={visible(spoken(one.name))}
				onChange={async (on) => {
					await action.run((ctx) => manage.timeFlow({ account, app: app.id, schedule: one.name, on }, ctx));
					await onDone();
				}}
			/>
			{action.error ? <ErrorLine text={action.error} /> : null}
		</>
	);
}

/** How things in a result are mostly called: no service says it for an app that an agent wrote. */
const NAMED: Card = {
	...{ title: "", host: "", heading: { en: "" }, fields: [] },
	names: ["title", "subject", "name", "label", "from", "email", "id"],
};
const parsed = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		// A text, or one that was cut.
		return text;
	}
};
/** A result in a few words: its text, or its numbers and short words. */
function gistOf(value: unknown): string {
	const all = isRecord(value) ? Object.entries(value) : [];
	const text = all.length === 1 ? all[0]![1] : value;
	if (typeof text === "string") return visible(text.replace(/\s+/g, " ").trim().slice(0, 200));
	return all
		.filter(([, one]) => typeof one === "number" || (typeof one === "string" && one !== "" && one.length <= 40))
		.slice(0, 3)
		.map(([name, one]) => `${visible(spoken(name))} ${visible(String(one))}`)
		.join(" · ");
}

function Run({
	account,
	app,
	changes,
	manage,
	named,
	onDone,
	run,
}: At & {
	readonly changes: boolean;
	/** Whether it has to say which workflow ran. */
	readonly named: boolean;
	readonly onDone: () => Promise<void>;
	readonly run: FlowRun;
}) {
	const { t } = useMessages(messages);
	const action = useAction(manage);
	const at = Date.parse(run.at);
	const value = run.status === "done" && run.result ? parsed(run.result) : undefined;
	const failed = run.status === "failed";
	const problem = failed ? `${run.step ? t("flowStep", visible(run.step)) : ""}${visible(run.error ?? "")}` : "";
	const gist = problem || gistOf(value);
	const name = visible(spoken(run.workflow));
	const line = (
		<>
			<span className={styles.words}>
				{named || !gist ? <span>{name}</span> : null}
				{gist ? <span className={named ? `${styles.gist} ${styles.quiet}` : styles.gist}>{gist}</span> : null}
			</span>
			<span className={failed ? `${styles.ran} ${styles.warning}` : styles.ran}>
				{t(STATUS[run.status])}
				{Number.isNaN(at) ? null : (
					<>
						{" · "}
						<time dateTime={new Date(at).toISOString()}>{timeOf(at)}</time>
					</>
				)}
			</span>
		</>
	);
	const more = problem !== "" || (value !== undefined && value !== null && value !== "");
	return (
		<Collapsible.Root className={styles.item} data-status={run.status} render={<li />}>
			{more ? (
				<Collapsible.Trigger className={`${styles.row} ${styles.run}`}>
					{line}
					<ExpandMoreIcon />
				</Collapsible.Trigger>
			) : (
				<div className={`${styles.row} ${styles.run}`}>
					{line}
					{changes && goesOn(run) ? (
						<Button
							hierarchy="tertiary"
							onClick={async () => {
								await action.run((ctx) => manage.stopFlow({ account, app: app.id, run: run.id }, ctx));
								await onDone();
							}}
							pending={action.pending}
						>
							{t("flowStop")}
						</Button>
					) : null}
				</div>
			)}
			{action.error ? <ErrorLine text={action.error} /> : null}
			{more ? (
				<Collapsible.Panel>
					<div className={`${styles.given} ${styles.ranWith}`}>
						{isRecord(value) &&
						!(Object.keys(value).length === 1 && typeof Object.values(value)[0] === "string") ? (
							<Fields card={NAMED} value={value} />
						) : (
							<span className={styles.plainText}>
								{problem ||
									visible(
										isRecord(value)
											? String(Object.values(value)[0])
											: typeof value === "string"
												? value
												: JSON.stringify(value),
									)}
							</span>
						)}
						{run.cut ? <p className={styles.quiet}>{t("flowCut")}</p> : null}
					</div>
				</Collapsible.Panel>
			) : null}
		</Collapsible.Root>
	);
}
