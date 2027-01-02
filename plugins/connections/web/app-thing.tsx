// An app at Executor as a thing: its page when it has one that Pi can show, and behind a button whether the reader's own
// account works, what agents may do with it, and a chat about it. The page an app has at Executor itself opens beside,
// since Executor lets nobody frame it.
import { Button, Notice } from "@earendil-works/elanor-react";
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { mentionPart, thingMentionType } from "@earendil-works/pi-roam/v1/mentions";
import {
	type MakeProps,
	type ThingViewProps,
	useMakeState,
	useMessages,
	useRolePlaces,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { type AppBehind, AppKind, type AppRef } from "../contract.ts";
import { messages } from "../messages.ts";
import { AppPage, hadPage, Opening } from "./app-page.tsx";
import {
	AddAppSheet,
	AppSignIn,
	type AppsAccount,
	AppTile,
	AppWords,
	isReady,
	OpenPage,
	refOf,
	useAppsAccounts,
	useManage,
	useTheirs,
} from "./app-parts.tsx";
import { DeleteApp, FlowsOf, useFlow } from "./flows.tsx";
import { Titled } from "./parts.tsx";
import { openMine } from "./settings.tsx";
import { MAKES_SESSION, StartSession } from "./start-session.tsx";
import styles from "./styles.module.css";
import { AddedRules } from "./tool-rules.tsx";

const NO_APP: AppBehind = { id: "", title: "", host: "", tools: [] };
export const APP_READ = ["ref"] as const;

export function AppScreen({ held, thing, workspace }: ThingViewProps<typeof AppKind, typeof APP_READ>) {
	const { ref } = held.data;
	const accounts = useAppsAccounts();
	if (!accounts) return null;
	const has = ({ one }: AppsAccount) => one.apps?.all.some(({ id }) => id === ref.id) === true;
	// The reader's own first, then what is shared here, then elsewhere.
	const shared = accounts.filter(({ place }) => place);
	const at =
		accounts.find((each) => !each.place && has(each)) ??
		shared.find((each) => each.place?.workspace === workspace && has(each)) ??
		shared.find(has);
	if (at)
		return (
			<Mine at={at} appRef={ref} key={ref.id}>
				<Ask appRef={ref} thing={thing} workspace={workspace} />
			</Mine>
		);
	// Pi has just started and reads the apps: one with a page doesn't look like one without until then.
	const reading = accounts.some(({ one }) => one.apps?.state === "reading" || one.status === "connecting");
	if (reading && hadPage(ref.id))
		return (
			<Full line={ref.title}>
				<Opening name={ref.title} />
			</Full>
		);
	return (
		<div className={styles.screen}>
			<div className={styles.page}>
				<Missing accounts={accounts} appRef={ref} />
			</div>
		</div>
	);
}

/** A page over all there is, under one line that says whose it is. */
function Full({
	children,
	end,
	hidden,
	line,
}: {
	readonly children: ReactNode;
	readonly end?: ReactNode;
	readonly hidden?: boolean;
	readonly line: string;
}) {
	return (
		<div className={styles.appFull} hidden={hidden}>
			<div className={styles.bar}>
				<span>{line}</span>
				{end}
			</div>
			<div className={styles.appPage}>{children}</div>
		</div>
	);
}

function Mine({
	appRef,
	at,
	children,
}: {
	readonly appRef: AppRef;
	readonly at: AppsAccount;
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const manage = useManage(at);
	const theirs = useTheirs();
	const { one, place } = at;
	const by = one.added?.title ?? "";
	const app = one.apps?.all.find(({ id }) => id === appRef.id);
	const seen = useFlow({ account: one.account, app: app ?? NO_APP, manage });
	const [about, setAbout] = useState(false);
	if (!app) return null;
	// While nobody knows yet whether it has a page, it opens like one: most apps that agents write have one.
	const paged = isReady(app) && theirs(one) && seen.page !== false;
	const names = app.accounts?.map(({ name }) => name).filter(Boolean) ?? [];
	const whose = place ? t("inPlace", place.name) : t("onlyYou");
	const hero = (
		<div className={styles.hero}>
			<AppTile app={app} large />
			<span className={styles.words}>
				<strong>{app.title}</strong>
				<span className={styles.quiet}>{[by, ...names, whose].join(" · ")}</span>
			</span>
			<OpenPage app={app} />
			{paged ? (
				<span className={styles.end}>
					<Button hierarchy="secondary" onClick={() => setAbout(false)}>
						{t("pageShow")}
					</Button>
				</span>
			) : null}
		</div>
	);
	return (
		<>
			{paged ? (
				// It stays as it is while the settings show.
				<Full
					end={
						<>
							<OpenPage app={app} />
							<button className={styles.linkButton} onClick={() => setAbout(true)} type="button">
								{t("pageAbout")}
							</button>
						</>
					}
					hidden={about}
					line={[app.title, ...names, whose].join(" · ")}
				>
					{manage ? (
						<AppPage account={one.account} app={app} focused={!about} manage={manage} sure={seen.page === true} />
					) : (
						<Opening name={app.title} />
					)}
				</Full>
			) : null}
			{!paged || about ? (
				<div className={styles.screen}>
					<div className={styles.page}>
						{hero}
						{!isReady(app) && app.accounts ? (
							<ul className={styles.box}>
								<li className={styles.item}>
									<div className={styles.row}>
										<AppWords app={app} by={by} />
									</div>
									{manage && theirs(one) ? (
										<AppSignIn account={one.account} app={app} by={by} manage={manage} />
									) : null}
								</li>
							</ul>
						) : null}
						{manage ? (
							<FlowsOf account={one.account} app={app} changes={theirs(one)} manage={manage} seen={seen} />
						) : null}
						<Titled title={t("appRules")}>
							{app.tools.length > 0 ? (
								<div className={styles.box}>
									<div className={styles.rules}>
										<AddedRules app={app} manage={manage} one={one} />
									</div>
								</div>
							) : (
								<p className={styles.quiet}>
									{t(one.toolRules.call?.rule === "never" ? "appGeneralNever" : "appGeneral")}
								</p>
							)}
						</Titled>
						{children}
						{manage && theirs(one) ? (
							<DeleteApp account={one.account} app={app} manage={manage} seen={seen} />
						) : null}
					</div>
				</div>
			) : null}
		</>
	);
}

/** The reader has no such app: the thing gives them none, it says how to get it. */
function Missing({ accounts, appRef }: { readonly accounts: readonly AppsAccount[]; readonly appRef: AppRef }) {
	const { t } = useMessages(messages);
	const theirs = useTheirs();
	const [adding, setAdding] = useState(false);
	const own = accounts.find(({ one }) => theirs(one) && one.apps?.state === "read");
	const manage = useManage(own);
	const by = own?.one.added?.title ?? "Executor";
	const reading = accounts.some(({ one }) => one.apps?.state === "reading" || one.status === "connecting");
	return (
		<>
			<div className={styles.hero}>
				<AppTile app={appRef} large />
				<span className={styles.words}>
					<strong>{appRef.title}</strong>
					<span className={styles.quiet}>{by}</span>
				</span>
			</div>
			{reading ? (
				<p className={styles.quiet}>{t("appsReading")}</p>
			) : (
				<Notice.Root live={false} semantic="information">
					<Notice.Icon />
					<Notice.Title>{t(own ? "appNotMine" : "appNoExecutor", appRef.title, by)}</Notice.Title>
				</Notice.Root>
			)}
			{own && manage ? (
				<div className={styles.inline}>
					<Button hierarchy="primary" onClick={() => setAdding(true)}>
						{t("appAddName", appRef.title)}
					</Button>
				</div>
			) : reading ? null : (
				<div className={styles.inline}>
					<Button hierarchy="primary" onClick={() => openMine({ kind: "start", name: "executor" })}>
						{t("connectName", "Executor")}
					</Button>
				</div>
			)}
			{adding && own && manage ? (
				<AddAppSheet from={appRef.title} manage={manage} onClose={() => setAdding(false)} one={own.one} />
			) : null}
		</>
	);
}

/** A chat of the reader's own that starts with this app. */
function Ask({
	appRef: { title },
	thing,
	workspace,
}: {
	readonly appRef: AppRef;
} & Pick<ThingViewProps<typeof AppKind>, "thing" | "workspace">) {
	const { t } = useMessages(messages);
	const places = useRolePlaces(PI_WORKSPACE, MAKES_SESSION);
	const place = places.kind === "ready" ? places.rows.find((one) => one.workspace === workspace) : undefined;
	if (!place) return null;
	const mention = mentionPart(thingMentionType(AppKind), { workspace, thing }, title);
	return (
		<StartSession
			act={t("appAskStart")}
			example={t("appAskHint", title)}
			label={t("appAsk")}
			name={title}
			note={t("appAskNote")}
			partsOf={(wish) => [mention, ` ${wish}`]}
			place={place.workspace}
		/>
	);
}

/** The step of making one: which of the reader's apps. */
export function AppMake({ blocked, onState }: MakeProps<AppRef>) {
	const { t } = useMessages(messages);
	const accounts = useAppsAccounts();
	const [chosen, setChosen] = useState("");
	const apps = [
		...new Map((accounts ?? []).flatMap(({ one }) => one.apps?.all ?? []).map((app) => [app.id, app])).values(),
	].filter(({ id }) => id !== "executor");
	const app = apps.find(({ id }) => id === chosen);
	const loading = accounts === undefined;
	// biome-ignore lint/correctness/useExhaustiveDependencies: what is read of them, since each render makes the list anew.
	useMakeState(
		onState,
		() =>
			app
				? { kind: "ready", input: refOf(app), name: app.title }
				: loading
					? { kind: "waiting" }
					: { kind: "missing", line: t(apps.length > 0 ? "appChoose" : "appChooseNone") },
		[app?.id, app?.title, app?.host, loading, apps.length],
	);
	return (
		<div aria-label={t("appChoose")} className={styles.page} role="radiogroup">
			<ul className={styles.box}>
				{apps.map((one) => (
					<li className={styles.item} key={one.id}>
						<label className={styles.row}>
							<AppTile app={one} />
							<span className={styles.words}>{one.title}</span>
							<input
								checked={one.id === chosen}
								disabled={blocked}
								name="app"
								onChange={() => setChosen(one.id)}
								type="radio"
							/>
						</label>
					</li>
				))}
			</ul>
		</div>
	);
}
