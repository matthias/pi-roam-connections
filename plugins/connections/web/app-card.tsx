// Apps at Executor in the chat: the card an agent shows, and the one it waits for when it needs an app. Both keep names
// only. What is there is looked up anew for whoever reads it, and only their own press adds or signs in.
import { Button } from "@earendil-works/elanor-react";
import { CheckIcon, type RequestFormProps, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { findApp } from "../apps.ts";
import type { AppBehind, Flow } from "../contract.ts";
import { messages } from "../messages.ts";
import { visible } from "../pack.ts";
import type { AppAnswer, AppInput } from "../requests.ts";
import {
	AddAppSheet,
	AppOpen,
	AppRow,
	AppSignIn,
	type AppsAccount,
	AppTile,
	AppWords,
	FindApps,
	isReady,
	useAppsAccounts,
	useKept,
	useManage,
	useTheirs,
} from "./app-parts.tsx";
import { FlowsInChat, useFlowsIn, useSummary } from "./flows.tsx";
import type { Manage } from "./places.ts";
import { openMine } from "./settings.tsx";
import styles from "./styles.module.css";

export function AppsEntry({ entry }: EntryRendererProps<{ readonly apps: string[] }>) {
	const me = useMe();
	return me?.kind === "person" ? <Cards names={entry.data.apps} /> : null;
}

function Cards({ names }: { readonly names: readonly string[] }) {
	const { t } = useMessages(messages);
	const accounts = useAppsAccounts();
	if (!accounts) return null;
	if (accounts.length === 0)
		return (
			<section className={styles.page}>
				<div className={styles.news}>
					<span>{t("appChooseNone")}</span>
					<Button hierarchy="primary" onClick={() => openMine({ kind: "start", name: "executor" })}>
						{t("connectName", "Executor")}
					</Button>
				</div>
			</section>
		);
	return accounts.map((at) => <Card at={at} key={at.one.account} names={names} />);
}

function Card({ at, names }: { readonly at: AppsAccount; readonly names: readonly string[] }) {
	const { t } = useMessages(messages);
	const manage = useManage(at);
	const theirs = useTheirs();
	/** What is looked for in the open sheet. */
	const [adding, setAdding] = useState<string>();
	const { one, place } = at;
	const by = one.added?.title ?? "";
	const apps = one.apps?.all ?? [];
	const changes = theirs(one) && one.apps?.state === "read" ? manage : undefined;
	const rows =
		names.length > 0
			? names.map((name) => ({ name, app: findApp(name, apps) }))
			: apps.map((app) => ({ name: app.title, app }));
	const own = useKept();
	const shown = rows.filter(({ app }, index) => !app || rows.findIndex((row) => row.app === app) === index);
	// Asked for one alone, the card is about it. A list stays short: what is in an app opens with a press.
	const alone = shown.length === 1 && names.length > 0;
	const flows = useFlowsIn(one.account, alone ? undefined : manage);
	const title = place ? `${t("appsTitle", by)} · ${t("inPlace", place.name)}` : t("appsTitle", by);
	return (
		<section aria-label={title} className={styles.page}>
			{alone && !place ? null : (
				<div className={styles.behind}>
					<strong>{title}</strong>
					{changes && names.length === 0 ? (
						<Button hierarchy="secondary" onClick={() => setAdding("")}>
							{t("appAdd")}
						</Button>
					) : null}
				</div>
			)}
			{shown.length > 0 ? (
				<ul className={styles.box}>
					{shown.map(({ app, name }) =>
						app ? (
							<Listed
								flow={flows.find(({ id }) => id === app.id)}
								kept={own}
								key={app.id}
								named={names.length > 0}
								{...{ app, by }}
								account={one.account}
								manage={changes}
							>
								{alone && isReady(app) ? (
									<FlowsInChat account={one.account} app={app} changes={theirs(one)} manage={manage} />
								) : null}
							</Listed>
						) : (
							<li className={styles.item} key={name}>
								<div className={styles.row}>
									<AppTile app={{ host: "", id: name, title: visible(name) }} />
									<span className={styles.words}>
										<span>{visible(name)}</span>
										<span className={styles.quiet}>{t("appUnknown")}</span>
									</span>
									{changes ? (
										<Button
											aria-label={t("appAddName", visible(name))}
											hierarchy="secondary"
											onClick={() => setAdding(name)}
										>
											{t("search")}
										</Button>
									) : null}
								</div>
							</li>
						),
					)}
				</ul>
			) : (
				<p className={styles.quiet}>{t(one.apps?.state === "reading" ? "appsReading" : "appsNone")}</p>
			)}
			{adding !== undefined && changes ? (
				<AddAppSheet from={adding} manage={changes} onClose={() => setAdding(undefined)} one={one} />
			) : null}
		</section>
	);
}

/** One app in a line: what it does by itself, and the way to it. */
function Listed({
	account,
	app,
	by,
	children,
	flow,
	kept,
	manage,
	named,
}: {
	readonly account: AppsAccount["one"]["account"];
	readonly app: AppBehind;
	readonly by: string;
	readonly children: ReactNode;
	readonly flow: Flow | undefined;
	readonly kept: ReturnType<typeof useKept>;
	readonly manage: Manage | undefined;
	/** Whether it was asked for by its name. */
	readonly named: boolean;
}) {
	const summary = useSummary();
	const ready = isReady(app);
	const { failed, text } = flow ? summary(flow) : { failed: false, text: "" };
	return (
		<li className={styles.item}>
			<div className={styles.row}>
				{text && ready ? (
					<>
						<AppTile app={app} />
						<span className={styles.words}>
							<span>{app.title}</span>
							<span className={failed ? styles.warning : styles.quiet}>{text}</span>
						</span>
					</>
				) : (
					<AppWords app={app} by={by} />
				)}
				{ready && (named || flow || kept?.has(app.id)) ? <AppOpen app={app} kept={kept} /> : null}
			</div>
			{manage ? <AppSignIn account={account} app={app} by={by} manage={manage} /> : null}
			{children}
		</li>
	);
}

type Props = RequestFormProps<AppInput, AppAnswer>;

export function AppAskDescription({ input: { app, name } }: Pick<Props, "input">) {
	const { t } = useMessages(messages);
	return t(app ? "appRequestAgain" : "appRequestAdd", visible(name));
}

export function AppAskForm(form: Props) {
	const { t } = useMessages(messages);
	const { canAnswer, input, status } = form;
	if (canAnswer) return <Asking {...form} />;
	const name = visible(input.name);
	return (
		<span className={styles.whose}>
			{status === "resolved" ? <CheckIcon /> : null}
			<span className={styles.quiet}>
				{status === "open" ? t("connectWaits") : t(status === "resolved" ? "appCardDone" : "appCardNot", name)}
			</span>
		</span>
	);
}

function Asking({ answer, decline, input, pending }: Props) {
	const { t } = useMessages(messages);
	const accounts = useAppsAccounts();
	const theirs = useTheirs();
	const at = accounts?.find(({ one }) => one.account === input.account);
	const manage = useManage(at);
	const [added, setAdded] = useState("");
	const apps = at?.one.apps?.all ?? [];
	const wanted = input.app ?? added;
	// One of that name that came since is the one: an app the agent just wrote, for instance.
	const app = apps.find(({ id }) => id === wanted) ?? (wanted === "" ? findApp(input.name, apps) : undefined);
	const ready = app !== undefined && isReady(app);
	/** Whether it wasn't there when the card came: then what the person did here is the answer. */
	const missed = useRef(false);
	const sent = useRef(false);
	const go = () => {
		if (!app || sent.current) return;
		sent.current = true;
		void answer({ app: app.id });
	};
	const step = useEffectEvent(() => {
		if (accounts === undefined) return;
		if (!ready) missed.current = true;
		else if (missed.current) go();
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: looked at each time the app changes.
	useEffect(() => step(), [accounts === undefined, ready]);
	if (!accounts) return null;
	const by = at?.one.added?.title ?? "";
	const may = at && theirs(at.one) ? manage : undefined;
	return (
		<div className={`${styles.page} ${styles.section}`}>
			{!at || (!may && !ready) ? (
				<p className={styles.quiet}>{t("connectCant")}</p>
			) : app ? (
				<ul className={styles.box}>
					<AppRow account={at.one.account} app={app} by={by} manage={may} />
				</ul>
			) : may && !input.app ? (
				<>
					<p className={styles.quiet}>{t("appRequestLine", by)}</p>
					<FindApps
						account={at.one.account}
						by={by}
						from={input.name}
						manage={may}
						onAdded={setAdded}
						page={at.one.apps?.page ?? ""}
					/>
				</>
			) : (
				<p className={styles.quiet}>{t("connectCant")}</p>
			)}
			<div className={styles.actions}>
				<Button disabled={pending} hierarchy="secondary" onClick={() => void decline()}>
					{t("notNow")}
				</Button>
				{ready ? (
					<Button hierarchy="primary" onClick={go} pending={pending}>
						{t("goOn")}
					</Button>
				) : null}
			</div>
		</div>
	);
}
