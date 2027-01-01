// The workflows in an app at Executor, where a person starts, switches, stops and deletes them: each a press of theirs.
// Names, descriptions and results are the app's own words: they stand as plain text.
import { Button, Checkbox, Input, TextArea } from "@earendil-works/elanor-react";
import { formatTime } from "@earendil-works/pi-roam/v1";
import { ConfirmSheet, ErrorLine, RowList, SwitchRow, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { AppBehind, Connection, Flow, FlowRun, FlowSchedule } from "../contract.ts";
import { isRecord } from "../json.ts";
import { messages } from "../messages.ts";
import { visible } from "../pack.ts";
import { AppPage } from "./app-page.tsx";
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
	readonly error: string | undefined;
	readonly look: () => Promise<void>;
	/** It was deleted. */
	readonly gone: () => void;
}
export function useFlow({ account, app, manage }: Omit<At, "manage"> & { readonly manage: Manage | undefined }): Seen {
	const looking = useAction(manage);
	const [flow, setFlow] = useState<Flow>();
	const busy = useRef(false);
	const there = manage !== undefined && app.app !== undefined;
	const look = useEffectEvent(async () => {
		if (busy.current || !manage || !there) return;
		busy.current = true;
		const result = await looking.overlap((ctx) => manage.flows({ account, app: app.id }, ctx));
		busy.current = false;
		if (result.kind === "done") setFlow(result.value[0]);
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
	return { flow, error: looking.error, look: () => look(), gone: () => setFlow(undefined) };
}

/** Nothing for an app without workflows or a page. `showsPage`: only the page where it has one, as on a card in the chat. */
export function Flows({
	showsPage = false,
	...at
}: Omit<At, "manage"> & {
	/** Whether the person may change something there. */
	readonly changes: boolean;
	readonly manage: Manage | undefined;
	readonly showsPage?: boolean;
}) {
	const seen = useFlow(at);
	const { account, app, changes, manage } = at;
	if (!manage) return null;
	// The page is what the app is for: how it works inside stands in its settings.
	return showsPage && changes && seen.flow?.page ? (
		<div className={styles.appInChat}>
			<AppPage account={account} app={app} manage={manage} />
		</div>
	) : (
		<FlowsOf {...at} manage={manage} seen={seen} />
	);
}

export function FlowsOf({
	account,
	app,
	changes,
	manage,
	seen: { error, flow, gone, look },
}: At & { readonly changes: boolean; readonly seen: Seen }) {
	const { t } = useMessages(messages);
	const [deleting, setDeleting] = useState(false);
	const [whole, setWhole] = useState(false);
	if (!flow) return error ? <ErrorLine text={error} /> : null;
	const at = { account, app, manage };
	const { runs, schedules, workflows } = flow;
	return (
		<>
			{workflows.length > 0 ? (
				<Titled title={t("flowsRules")}>
					<ul className={styles.box}>
						{workflows.map((one) => (
							<Workflow {...at} changes={changes} key={one.name} one={one} onStarted={look} />
						))}
					</ul>
				</Titled>
			) : null}
			{schedules.length > 0 ? (
				<Titled title={t("flowTimes")}>
					<RowList>
						{schedules.map((one) => (
							<Schedule {...at} changes={changes} key={one.name} one={one} onDone={look} />
						))}
					</RowList>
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
						<ul className={`${styles.box} ${styles.activity}`}>
							{runs.slice(0, whole ? runs.length : FIRST).map((run) => (
								<Run {...at} changes={changes} key={run.id} onDone={look} run={run} />
							))}
						</ul>
					)}
				</Titled>
			) : null}
			{changes ? (
				<div className={styles.inline}>
					<button className={styles.textButton} onClick={() => setDeleting(true)} type="button">
						{t("flowDelete")}
					</button>
				</div>
			) : null}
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
		</>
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
					<span>{visible(name)}</span>
					{about ? <span className={styles.about}>{visible(about)}</span> : null}
					{inner ? <span className={styles.about}>{t("flowInner")}</span> : null}
				</span>
				{changes && !inner && !open ? (
					<Button
						aria-label={t("flowStartName", visible(name))}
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
	const label = visible(name);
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

/** The usual cron lines in words, any other as it is. */
function useTimes() {
	const { t } = useMessages(messages);
	return ({ cron, every, zone }: FlowSchedule): string => {
		if (!cron) return t("flowEvery", Math.round(every / 60_000));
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
		return `${words} (${visible(zone)})`;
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
		...(one.on && !Number.isNaN(next)
			? [
					t(
						"flowNext",
						formatTime(next, {
							weekday: "short",
							dateStyle: undefined,
							day: "numeric",
							month: "short",
							hour: "2-digit",
							minute: "2-digit",
						}),
					),
				]
			: []),
	];
	return (
		<>
			<SwitchRow
				checked={one.on}
				description={lines.join(" · ")}
				disabled={!changes || action.pending}
				label={visible(one.name)}
				onChange={async (on) => {
					await action.run((ctx) => manage.timeFlow({ account, app: app.id, schedule: one.name, on }, ctx));
					await onDone();
				}}
			/>
			{action.error ? <ErrorLine text={action.error} /> : null}
		</>
	);
}

/** A result of one text is that text. */
function Result({ text }: { readonly text: string }) {
	let value: unknown = text;
	try {
		value = JSON.parse(text);
	} catch {
		// A text, or one that was cut.
	}
	if (value === null) return null;
	const all = isRecord(value) ? Object.values(value) : [value];
	if (all.length === 0) return null;
	const [only] = all;
	return (
		<div className={styles.given}>
			{isRecord(value) && (all.length > 1 || typeof only !== "string") ? (
				<Fields card={undefined} value={value} />
			) : (
				<span className={styles.plainText}>{visible(typeof only === "string" ? only : JSON.stringify(value))}</span>
			)}
		</div>
	);
}

function Run({
	account,
	app,
	changes,
	manage,
	onDone,
	run,
}: At & { readonly changes: boolean; readonly onDone: () => Promise<void>; readonly run: FlowRun }) {
	const { t } = useMessages(messages);
	const action = useAction(manage);
	const at = Date.parse(run.at);
	const today = new Date(at).toDateString() === new Date().toDateString();
	return (
		<li data-status={run.status}>
			<span>{visible(run.workflow)}</span>
			<span className={run.status === "failed" ? styles.warning : styles.quiet}>
				{t(STATUS[run.status])}
				{Number.isNaN(at) ? null : (
					<>
						{" · "}
						<time dateTime={new Date(at).toISOString()}>
							{formatTime(at, today ? { timeStyle: "short" } : { dateStyle: "medium", timeStyle: "short" })}
						</time>
					</>
				)}
			</span>
			{run.status === "done" && run.result ? <Result text={run.result} /> : null}
			{run.status === "failed" ? (
				<span className={styles.quiet}>
					{run.step ? t("flowStep", visible(run.step)) : null}
					{visible(run.error ?? "")}
				</span>
			) : null}
			{changes && goesOn(run) ? (
				<span>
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
				</span>
			) : null}
			{action.error ? <ErrorLine text={action.error} /> : null}
		</li>
	);
}
