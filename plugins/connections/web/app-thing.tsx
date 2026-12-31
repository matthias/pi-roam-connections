// An app at Executor as a thing: what it is, whether the reader's own account works, what agents may do with it, and a
// chat about it a press away. Its own page can't be shown in here, since Executor lets nobody frame it: it opens beside.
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
import { useState } from "react";
import { AppKind, type AppRef } from "../contract.ts";
import { messages } from "../messages.ts";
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
import { Flows } from "./flows.tsx";
import { Titled } from "./parts.tsx";
import { openMine } from "./settings.tsx";
import { MAKES_SESSION, StartSession } from "./start-session.tsx";
import styles from "./styles.module.css";
import { AddedRules } from "./tool-rules.tsx";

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
	return (
		<div className={styles.screen}>
			<div className={styles.page}>
				{at ? <Mine at={at} appRef={ref} /> : <Missing accounts={accounts} appRef={ref} />}
				{at ? <Ask appRef={ref} thing={thing} workspace={workspace} /> : null}
			</div>
		</div>
	);
}

function Mine({ appRef, at }: { readonly appRef: AppRef; readonly at: AppsAccount }) {
	const { t } = useMessages(messages);
	const manage = useManage(at);
	const theirs = useTheirs();
	const { one, place } = at;
	const by = one.added?.title ?? "";
	const app = one.apps?.all.find(({ id }) => id === appRef.id);
	if (!app) return null;
	const names = app.accounts?.map(({ name }) => name).filter(Boolean) ?? [];
	const whose = place ? t("inPlace", place.name) : t("onlyYou");
	return (
		<>
			<div className={styles.hero}>
				<AppTile app={app} large />
				<span className={styles.words}>
					<strong>{app.title}</strong>
					<span className={styles.quiet}>
						{[by, ...names, whose, ...(isReady(app) ? [t("appReady")] : [])].join(" · ")}
					</span>
				</span>
				<OpenPage app={app} />
			</div>
			{!isReady(app) && app.accounts ? (
				<ul className={styles.box}>
					<li className={styles.item}>
						<div className={styles.row}>
							<AppWords app={app} by={by} />
						</div>
						{manage && theirs(one) ? <AppSignIn account={one.account} app={app} by={by} manage={manage} /> : null}
					</li>
				</ul>
			) : null}
			<Flows account={one.account} app={app} changes={theirs(one)} manage={manage} />
			<Titled title={t("appRules")}>
				{app.tools.length > 0 ? (
					<div className={styles.box}>
						<div className={styles.rules}>
							<AddedRules app={app} manage={manage} one={one} />
						</div>
					</div>
				) : (
					<p className={styles.quiet}>{t("appGeneral")}</p>
				)}
			</Titled>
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
