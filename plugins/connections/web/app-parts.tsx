// What a person does with the apps behind an account at Executor, wherever one is shown: on its page, on a card in the
// chat, or as a thing. The press is the person's yes, and signing in happens on Executor's own page, in a tab of its own.
import { Button, ButtonLink } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, ThingsList, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ConfirmSheet,
	ErrorLine,
	OpenInNewIcon,
	PickRow,
	RowSheet,
	SearchField,
	useAction,
	useHeld,
	useHeldEach,
	useHost,
	useLinks,
	useMakeIn,
	useMe,
	useMessages,
	useNames,
	useRolePlaces,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import {
	type AppBehind,
	type AppFound,
	AppKind,
	type AppKindId,
	type Connection,
	ConnectionsKind,
	Mine,
} from "../contract.ts";
import { messages } from "../messages.ts";
import { CableIcon } from "./cable-icon.tsx";
import { appLogo, fileOf } from "./logos.tsx";
import { Tile } from "./parts.tsx";
import { type Manage, type Place, usePlaces } from "./places.ts";
import styles from "./styles.module.css";

/** How often Pi looks whether a sign-in at Executor is through, and for how long: its page is good for half an hour. */
const LOOK_MS = 5_000;
const LOOKS_MS = 30 * 60_000;
/** How long nobody types before the catalog is asked. */
const STILL_MS = 400;
const MAKES_APP = { makes: AppKind } as const;

/** Whether agents can work with it: every account it needs is there and signed in. */
export const isReady = ({ accounts, needs }: AppBehind): boolean =>
	accounts !== undefined && !accounts.some(({ again }) => again) && !needs?.length;

export function AppTile({
	app: { host, id, title },
	large = false,
}: {
	readonly app: Pick<AppBehind, "host" | "id" | "title">;
	readonly large?: boolean;
}) {
	const logo = fileOf(host) ? { service: "added-behind", host } : appLogo(id);
	// One of the person's own making has no logo.
	if (!logo.host && logo.service === "added-behind")
		return (
			<span aria-hidden="true" className={large ? `${styles.tile} ${styles.large}` : styles.tile}>
				<CableIcon />
			</span>
		);
	return <Tile large={large} name={title} service={logo.service} url={`https://${logo.host}/`} />;
}

/** Whether the person signed in to the account: what is changed behind it, is changed in the name of whoever did. */
export function useTheirs(): (one: Connection) => boolean {
	const me = useMe();
	return ({ by, owner }) => me?.kind === "person" && (me.person === owner || me.person === by);
}

/** An app's tile, name and state in a line. */
export function AppWords({ app, by }: { readonly app: AppBehind; readonly by: string }) {
	const { t } = useMessages(messages);
	const names = app.accounts?.map(({ name }) => name).filter(Boolean) ?? [];
	return (
		<>
			<AppTile app={app} />
			<span className={styles.words}>
				<span>{app.title}</span>
				{names.length > 0 ? <span className={styles.quiet}>{names.join(", ")}</span> : null}
				{app.accounts?.some(({ again }) => again) ? (
					<span className={styles.warning}>{t("appAgain", by)}</span>
				) : app.needs?.length ? (
					<span className={styles.warning}>{t("appNeeds")}</span>
				) : null}
			</span>
		</>
	);
}

/** Signs in to what an app needs, one after the other. Nothing where nothing is missing. */
export function AppSignIn({
	account,
	app,
	by,
	manage,
	onDone,
}: {
	readonly account: Connection["account"];
	readonly app: AppBehind;
	readonly by: string;
	readonly manage: Manage;
	readonly onDone?: () => void;
}) {
	const { t } = useMessages(messages);
	const starting = useAction(manage);
	const looking = useAction(manage);
	const [out, setOut] = useState<{ readonly id: string; readonly url: string; readonly since: number }>();
	const [over, setOver] = useState(false);
	const busy = useRef(false);
	const look = useEffectEvent(async () => {
		if (!out || busy.current) return;
		busy.current = true;
		const result = await looking.overlap((ctx) => manage.appSignedIn({ account, id: out.id }, ctx));
		busy.current = false;
		// A look that failed says nothing about the sign-in: the next one may work.
		const how = result.kind === "done" ? result.value : "waiting";
		if (how === "waiting" && Date.now() < out.since + LOOKS_MS) return;
		setOut(undefined);
		if (how === "done") onDone?.();
		else setOver(true);
	});
	useEffect(() => {
		if (!out) return;
		const timer = setInterval(() => void look(), LOOK_MS);
		const back = () => void look();
		window.addEventListener("focus", back);
		return () => {
			clearInterval(timer);
			window.removeEventListener("focus", back);
		};
	}, [out]);
	const lapsed = app.accounts?.find(({ again }) => again);
	const missing = app.needs?.[0];
	const need = lapsed ? { for: lapsed.for, again: lapsed.id } : missing !== undefined ? { for: missing } : undefined;
	if (!need || !app.app) return null;
	const start = async () => {
		setOver(false);
		// In the press itself, or the browser won't open it. Executor's page gets no handle on this one.
		const tab = window.open("about:blank", "_blank");
		if (tab) tab.opener = null;
		const result = await starting.run((ctx) => manage.signInApp({ account, app: app.id, ...need }, ctx));
		if (result.kind !== "done") return tab?.close();
		if (tab && !tab.closed) tab.location.href = result.value.url;
		setOut({ ...result.value, since: Date.now() });
	};
	return (
		<div className={styles.progress}>
			{out ? (
				<>
					<p aria-live="polite" className={styles.quiet}>
						{t("appWaiting", by)}{" "}
						<a className={styles.link} href={out.url} rel="noopener noreferrer" target="_blank">
							{t("openAgain")} <OpenInNewIcon />
						</a>
					</p>
					<Button hierarchy="secondary" onClick={() => setOut(undefined)}>
						{t("cancel")}
					</Button>
				</>
			) : (
				<>
					{over ? <ErrorLine text={t("appOver")} /> : null}
					{starting.error ? <ErrorLine text={starting.error} /> : null}
					<Button
						aria-label={lapsed ? `${t("appSignInAgain")}: ${app.title}` : t("appConnectName", app.title)}
						hierarchy="secondary"
						onClick={() => void start()}
						pending={starting.pending}
					>
						{t(lapsed ? "appSignInAgain" : "appConnect")}
					</Button>
				</>
			)}
		</div>
	);
}

/** Its own page at Executor, for an app that has one. */
export function OpenPage({ app: { page } }: { readonly app: AppBehind }) {
	const { t } = useMessages(messages);
	return page ? (
		<ButtonLink hierarchy="secondary" href={page} rel="noopener noreferrer" target="_blank">
			{t("appOpenPage")} <OpenInNewIcon />
		</ButtonLink>
	) : null;
}

type Kept = { readonly workspace: WorkspaceId; readonly thing: AppKindId };
const PLACES = { containers: true } as const;
const LIST = ["list"] as const;
const REF = ["ref"] as const;
/** Where an app stands as a thing, by its `AppBehind.id`: Pi itself before a project. `undefined` while Pi looks. */
export function useKept(): ReadonlyMap<string, Kept> | undefined {
	const seen = useRolePlaces(PI_WORKSPACE, PLACES);
	const rows = seen.kind === "ready" ? [...seen.rows].sort((a, b) => a.path.length - b.path.length) : [];
	const lists = useHeldEach(
		ThingsList,
		rows.map(({ workspace }) => ({ workspace, kind: AppKind.name, from: "here" as const })),
		LIST,
	);
	const things = rows.flatMap(({ workspace }, at): Kept[] => {
		const hold = lists[at];
		return (hold?.kind === "ready" ? hold.held.data.list.rows : [])
			.filter(({ letIn }) => letIn)
			.map(({ thing }) => ({ workspace, thing: thing as AppKindId }));
	});
	const holds = useHeldEach(AppKind.contract, things, REF);
	if (seen.kind === "loading" || [...lists, ...holds].some(({ kind }) => kind === "loading")) return undefined;
	const kept = new Map<string, Kept>();
	for (const [at, one] of things.entries()) {
		const hold = holds[at];
		if (hold?.kind === "ready" && !kept.has(hold.held.data.ref.id)) kept.set(hold.held.data.ref.id, one);
	}
	return kept;
}

/** Opens it where it stands, or puts it in a place first. */
export function AppOpen({
	app,
	kept,
}: {
	readonly app: AppBehind;
	readonly kept: ReadonlyMap<string, Kept> | undefined;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const [keeping, setKeeping] = useState(false);
	const there = kept?.get(app.id);
	if (!kept) return null;
	return there ? (
		<Button
			aria-label={t("appOpenName", app.title)}
			hierarchy="secondary"
			onClick={() => links.open({ kind: "thing", ...there })}
		>
			{t("pageShow")}
		</Button>
	) : (
		<>
			<Button aria-label={t("appKeepTitle", app.title)} hierarchy="secondary" onClick={() => setKeeping(true)}>
				{t("appKeep")}
			</Button>
			{keeping ? <Keep app={app} onClose={() => setKeeping(false)} /> : null}
		</>
	);
}

/** Its own page, and its place in Pi. */
export function AppActions({ app }: { readonly app: AppBehind }) {
	return (
		<div className={styles.inline}>
			<OpenPage app={app} />
			<AppOpen app={app} kept={useKept()} />
		</div>
	);
}

export const refOf = ({ host, id, title }: AppBehind) => ({ host: host.slice(0, 200), id, title });

/** Makes a thing of it in a place the person chooses. */
function Keep({ app, onClose }: { readonly app: AppBehind; readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const names = useNames();
	const links = useLinks();
	const host = useHost();
	const makeIn = useMakeIn();
	const seen = useRolePlaces(PI_WORKSPACE, MAKES_APP);
	const [chosen, setChosen] = useState<WorkspaceId>();
	if (seen.kind === "loading") return null;
	// Chats hold things too, but nobody looks for an app in one later.
	const places = (seen.kind === "ready" ? [...seen.rows] : [])
		.filter(({ kind }) => kind !== SessionWorkspace.name)
		.sort((a, b) => a.path.length - b.path.length);
	// A project before Pi itself: that is where people work together.
	const place = chosen ?? (places[1] ?? places[0])?.workspace;
	return (
		<ConfirmSheet
			act={t(place ? "appKeepAct" : "back")}
			danger={false}
			onClose={onClose}
			onConfirm={async (context) => {
				if (!place) return;
				const { thing } = await host.root(
					(ctx) => makeIn(place, AppKind, { name: app.title, input: refOf(app) }, ctx),
					context,
				);
				links.open({ kind: "thing", workspace: place, thing });
			}}
			text={t(place ? "appKeepText" : "appKeepNone")}
			title={t("appKeepTitle", app.title)}
		>
			{place ? (
				<ul className={styles.place}>
					<PickRow
						label={t("place")}
						onPick={(key) => setChosen(key as WorkspaceId)}
						options={places.map(({ kind, name, workspace }) => ({
							value: workspace,
							label: names.place(kind, name),
						}))}
						presentation="dropdown"
						value={place}
					/>
				</ul>
			) : null}
		</ConfirmSheet>
	);
}

/** Executor's catalog: what is found is text by others, and nothing is added before a press on it. */
export function FindApps({
	account,
	by,
	from = "",
	manage,
	onAdded,
	page,
}: {
	readonly account: Connection["account"];
	readonly by: string;
	/** What is looked for at first. */
	readonly from?: string;
	readonly manage: Manage;
	/** `id`: its `AppBehind.id`. */
	readonly onAdded: (id: string) => void;
	/** Where people manage their apps there. */
	readonly page: string;
}) {
	const { t } = useMessages(messages);
	const searching = useAction(manage);
	const adding = useAction(manage);
	const [words, setWords] = useState(from);
	const [found, setFound] = useState<{ readonly words: string; readonly all: readonly AppFound[] }>();
	const [entry, setEntry] = useState("");
	const wanted = words.trim().slice(0, 100);
	const latest = useRef("");
	latest.current = wanted;
	const search = useEffectEvent(async () => {
		const result = await searching.overlap((ctx) => manage.findApps({ account, words: wanted }, ctx));
		if (latest.current === wanted && result.kind === "done") setFound({ words: wanted, all: result.value });
	});
	useEffect(() => {
		if (wanted.length < 2) return;
		const timer = setTimeout(() => void search(), STILL_MS);
		return () => clearTimeout(timer);
	}, [wanted]);
	const all = wanted.length >= 2 && found?.words === wanted ? found.all : undefined;
	const add = async ({ id, title }: AppFound) => {
		setEntry(id);
		const result = await adding.run((ctx) => manage.addApp({ account, entry: id, name: title }, ctx));
		if (result.kind === "done") onAdded(result.value);
	};
	return (
		<div className={styles.section}>
			<SearchField
				clearLabel={t("clearSearch")}
				onChange={setWords}
				placeholder={t("appSearch", by)}
				value={words}
			/>
			{searching.error ? <ErrorLine text={searching.error} /> : null}
			{adding.error ? <ErrorLine text={adding.error} /> : null}
			{all && all.length > 0 ? (
				<ul aria-label={t("appSearch", by)} className={styles.box}>
					{all.map((one) => (
						<li className={styles.item} key={one.id}>
							<div className={styles.row}>
								<AppTile app={{ host: "", id: one.id.split("/").at(-1) ?? "", title: one.title }} />
								<span className={styles.words}>
									<span>{one.title}</span>
									<span className={styles.quiet}>
										{adding.pending && entry === one.id ? t("appAdding") : one.about}
									</span>
								</span>
								<Button
									aria-label={t("appAddName", one.title)}
									disabled={adding.pending && entry !== one.id}
									hierarchy="secondary"
									onClick={() => void add(one)}
									pending={adding.pending && entry === one.id}
								>
									{t("add")}
								</Button>
							</div>
						</li>
					))}
				</ul>
			) : null}
			{all?.length === 0 ? <p className={styles.quiet}>{t("appFoundNone")}</p> : null}
			{page ? (
				<p>
					<a className={styles.link} href={page} rel="noopener noreferrer" target="_blank">
						{t("appAddOwn", by)} <OpenInNewIcon />
					</a>
				</p>
			) : null}
		</div>
	);
}

/** Finds an app, adds it, and signs in to it, in one sheet. */
export function AddAppSheet({
	from,
	manage,
	onClose,
	one,
}: {
	readonly from?: string;
	readonly manage: Manage;
	readonly onClose: () => void;
	readonly one: Connection;
}) {
	const { t } = useMessages(messages);
	const [added, setAdded] = useState("");
	const by = one.added?.title ?? "";
	const app = one.apps?.all.find(({ id }) => id === added);
	return (
		<RowSheet Icon={CableIcon} line={t("appAddLine", by)} onClose={onClose} title={t("appAddTitle", by)}>
			{({ close }) => (
				<div className={`${styles.page} ${styles.section}`}>
					{app ? (
						<ul className={styles.box}>
							<AppRow account={one.account} app={app} by={by} manage={manage} />
						</ul>
					) : (
						<FindApps
							account={one.account}
							by={by}
							{...(from ? { from } : {})}
							manage={manage}
							onAdded={setAdded}
							page={one.apps?.page ?? ""}
						/>
					)}
					<div className={styles.actions}>
						<Button hierarchy="secondary" onClick={close}>
							{t(app ? "ownDone" : "cancel")}
						</Button>
					</div>
				</div>
			)}
		</RowSheet>
	);
}

/** One app with what a person can do about it. */
export function AppRow({
	account,
	app,
	by,
	children,
	manage,
}: {
	readonly account: Connection["account"];
	readonly app: AppBehind;
	readonly by: string;
	readonly children?: ReactNode;
	readonly manage: Manage | undefined;
}) {
	const { t } = useMessages(messages);
	return (
		<li className={styles.item}>
			<div className={styles.row}>
				<AppWords app={app} by={by} />
				{isReady(app) ? <span className={styles.count}>{t("appReady")}</span> : null}
			</div>
			{manage ? <AppSignIn account={account} app={app} by={by} manage={manage} /> : null}
			{children}
		</li>
	);
}

/** An account with apps behind it. `place`: whose connections it belongs to, `undefined` for the person's own. */
export interface AppsAccount {
	readonly one: Connection;
	readonly place: Place | undefined;
}
/** All of them this person sees, their own first. `undefined` while they load. */
export function useAppsAccounts(): readonly AppsAccount[] | undefined {
	const mine = useHeld(Mine, {}, ["connections"]);
	const places = usePlaces();
	if (mine.kind === "loading" || !places) return undefined;
	const has = ({ apps }: Connection) => apps !== undefined;
	return [
		...(mine.kind === "ready" ? mine.held.data.connections : [])
			.filter(has)
			.map((one) => ({ one, place: undefined })),
		...places.flatMap((place) => place.connections.filter(has).map((one) => ({ one, place }))),
	];
}

/** What the person may do with the account. */
export function useManage(at: AppsAccount | undefined): Manage | undefined {
	const place = at?.place;
	const mine = useHeld(Mine, at && !place ? {} : undefined, []);
	const theirs = useHeld(
		ConnectionsKind.contract,
		place?.thing ? { workspace: place.workspace, thing: place.thing } : undefined,
		[],
	);
	if (!at) return undefined;
	if (!place) return mine.kind === "ready" ? mine.held.plain : undefined;
	return theirs.kind === "ready" ? theirs.held.can.edit : undefined;
}
