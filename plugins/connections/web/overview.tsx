// The first page, the same in a person's settings and in a place's: what is connected, whose it is, and what could be
// added. In a place's it shows of the shared ones those of the place.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	GroupIcon,
	LockIcon,
	SearchField,
	useLinks,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { FEATURED, type PackService } from "../added.ts";
import type { Connection, ConnectionsId } from "../contract.ts";
import { messages } from "../messages.ts";
import { SERVICE_IDS, type ServiceId } from "../services.ts";
import type { Look } from "./add.tsx";
import { useWords } from "./drawn.tsx";
import { going } from "./going.ts";
import { AddYourOwn } from "./own.tsx";
import { featuredLine, Tile, Titled, useServiceWords } from "./parts.tsx";
import type { Place } from "./places.ts";
import styles from "./styles.module.css";
import { lower, useLastUse, useSigner } from "./whose.ts";
import { SuggestSwitch, WrittenConnectors } from "./written.tsx";

export const SECTION = "connections";

/** The accounts of each service together, in the order they came. */
export function byService(connections: readonly Connection[]): readonly (readonly Connection[])[] {
	const found = new Map<ServiceId, Connection[]>();
	for (const one of connections) found.set(one.service, [...(found.get(one.service) ?? []), one]);
	return [...found.values()];
}
/** What is wrong with an account, as a text's name. */
export const troubleOf = ({ added, status }: Connection) =>
	status === "again"
		? ("lapsed" as const)
		: status === "paused"
			? ("paused" as const)
			: status === "failed"
				? ("cantReach" as const)
				: status === "unclaimed"
					? ("isOff" as const)
					: status === "off" && added?.signIn !== "none"
						? ("notSignedIn" as const)
						: undefined;

/** The place whose settings show this page: what is shared there opens on it. */
export interface Here {
	readonly workspace: WorkspaceId;
	/** The connections opened there, which can also come from a place above. */
	readonly list?: { readonly thing: ConnectionsId; readonly connections: readonly Connection[] } | undefined;
	readonly onShared: (thing: ConnectionsId, service: ServiceId) => void;
}

export function Overview({
	connections,
	here,
	looking,
	onAdd,
	onConnect,
	onLook,
	onOpen,
	onPack,
	onSignIn,
	places,
	problem,
	services = [],
}: {
	/** The person's own. */
	readonly connections: readonly Connection[];
	/** The place whose settings this is in, `undefined` in the person's own. */
	readonly here: Here | undefined;
	readonly places: readonly Place[] | undefined;
	readonly looking: Look;
	readonly onAdd: (words: string) => void;
	readonly onConnect: (service: ServiceId) => void;
	readonly onLook: (one: (typeof FEATURED)[number]) => void;
	readonly onOpen: (service: ServiceId) => void;
	readonly onPack: (one: PackService) => void;
	readonly onSignIn: (one: Connection) => void;
	readonly problem: React.ReactNode;
	/** Those a pack brings. */
	readonly services?: readonly PackService[];
}) {
	const { t } = useMessages(messages);
	const words = useServiceWords();
	const say = useWords();
	const links = useLinks();
	const signer = useSigner();
	const lastUse = useLastUse();
	const list = here?.list;
	/** What the place is called and whether the person may change it. */
	const known = list && (places ?? []).find(({ thing }) => thing === list.thing);
	const shared = [
		...(here && list
			? [{ ...list, name: "", mayShare: false, ...known, workspace: here.workspace, connections: list.connections }]
			: []),
		...(places ?? []).filter(
			({ thing, workspace }) => !here || (here.workspace === workspace && thing !== list?.thing),
		),
	].filter((one) => one.connections.length > 0);
	/** Nobody knows whose an unclaimed one is, so it waits in its place. */
	const needs = (one: Connection) => (troubleOf(one) !== undefined && one.status !== "unclaimed") || one.away === true;
	const own = byService(connections.filter((one) => troubleOf(one) === undefined));
	const mine = connections.filter((one) => troubleOf(one) !== undefined);
	const others = shared.flatMap((place) =>
		place.mayShare ? place.connections.filter(needs).map((one) => ({ one, place })) : [],
	);
	const has = (url: string) => connections.some(({ added }) => added?.url === url);
	const offered = services.filter(
		({ pack, url, written }) => !written && !has(url) && !connections.some(({ added }) => added?.pack === pack),
	);
	const used = (accounts: readonly Connection[]) =>
		lastUse(
			accounts
				.map(({ used }) => used ?? "")
				.sort()
				.at(-1),
		);
	const rows = own.map((accounts) => {
		const [first] = accounts as [Connection];
		const { title } = words(first.service, first.added);
		const count = accounts.length > 1 ? t("accounts", accounts.length) : "";
		const use = used(accounts);
		return (
			<li className={styles.item} data-service={first.service} key={first.service}>
				<button className={styles.row} onClick={() => onOpen(first.service)} type="button">
					<Tile name={title} service={first.service} url={first.added?.url} />
					<span className={styles.words}>
						<span>{title}</span>
						<Addresses accounts={accounts} title={title} />
					</span>
					<End always={count} wide={use} />
					<ChevronRightIcon />
				</button>
			</li>
		);
	});
	type At = Pick<(typeof shared)[number], "thing" | "workspace">;
	/** The row of something shared: it opens the place's page, here or there. */
	const opening = ({ thing, workspace }: At, service: ServiceId, row: React.ReactNode) =>
		here ? (
			<button className={styles.row} onClick={() => here.onShared(thing!, service)} type="button">
				{row}
			</button>
		) : (
			<a
				className={styles.row}
				onClick={() => going.to(thing!, service)}
				href={links.href({ kind: "thing", workspace, thing: thing! }, { kind: "settings" })}
			>
				{row}
			</a>
		);
	const named = (one: Connection, title: string) => (one.name !== "" && one.name !== title ? one.name : "");
	const attention = [
		...mine.map((one) => {
			const { title } = words(one.service, one.added);
			const what = t(troubleOf(one)!);
			const where = named(one, title);
			return (
				<Attention
					act={t(one.status === "failed" ? "retry" : "signInAgain")}
					key={one.account}
					line={where ? t("troubleAt", where, what) : what}
					one={one}
					onAct={() => onSignIn(one)}
					opens={(row) => (
						<button className={styles.row} onClick={() => onOpen(one.service)} type="button">
							{row}
						</button>
					)}
					short={what}
					title={title}
				/>
			);
		}),
		...others.map(({ one, place }) => {
			const { title } = words(one.service, one.added);
			const trouble = troubleOf(one);
			const paused = one.status === "paused";
			const takes = paused || !trouble;
			// A sentence about who it was names the place itself.
			const full = trouble ? t(paused ? "pausedLeft" : trouble) : signer.away(one, place.name);
			const said = !trouble && one.signer !== undefined;
			const open = () => {
				const { thing, workspace } = place;
				if (here) return here.onShared(thing!, one.service);
				going.to(thing!, one.service);
				links.open({ kind: "thing", workspace, thing: thing! }, { kind: "settings" });
			};
			return (
				<Attention
					act={t(takes ? "takeOver" : one.status === "failed" ? "retry" : "signInAgain")}
					key={one.account}
					line={
						said || (here && !named(one, title))
							? full
							: t("troubleAt", here ? named(one, title) : t("atPlace", place.name), full)
					}
					one={one}
					onAct={open}
					opens={(row) => opening(place, one.service, row)}
					short={t(paused ? "pausedShort" : (trouble ?? "awayShort"))}
					title={title}
				/>
			);
		}),
	];
	const sharedRows = shared.flatMap((place) =>
		byService(place.connections.filter((one) => !place.mayShare || !needs(one))).map((accounts) => {
			const [first] = accounts as [Connection];
			const { title } = words(first.service, first.added);
			const broken = accounts.find((one) => troubleOf(one) !== undefined);
			const trouble = broken && troubleOf(broken);
			const asks = trouble === "lapsed" || trouble === "paused" || trouble === "notSignedIn";
			const signers = [...new Set(accounts.map(signer.by))];
			const use = trouble ? "" : used(accounts);
			return (
				<li className={styles.item} key={`${place.thing} ${first.service}`}>
					{opening(
						place,
						first.service,
						<>
							<Tile name={title} service={first.service} url={first.added?.url} />
							<span className={styles.words}>
								<span>{title}</span>
								{trouble ? (
									<span className={styles.warning}>
										{t(trouble)}
										{asks && !place.mayShare ? ` · ${t("askEditor")}` : null}
									</span>
								) : (
									<Addresses
										accounts={accounts}
										signer={signers.length === 1 ? signers[0] : undefined}
										title={title}
									/>
								)}
							</span>
							<End always={here ? "" : t("inPlace", place.name)} wide={use} />
							<ChevronRightIcon />
						</>,
					)}
				</li>
			);
		}),
	);
	return (
		<div className={styles.page}>
			<SearchField
				autoFocus={false}
				clearLabel={t("clearSearch")}
				onChange={onAdd}
				placeholder={t("findPlaceholder")}
				value=""
			/>
			{problem}
			{attention.length > 0 ? (
				<Titled icon={<WarningIcon />} title={t("needsYou")}>
					<ul className={styles.box}>{attention}</ul>
				</Titled>
			) : null}
			{rows.length > 0 ? (
				<Titled icon={<LockIcon />} quiet={t("onlyYouLine")} title={t("onlyYou")}>
					<ul className={styles.box}>{rows}</ul>
				</Titled>
			) : null}
			{sharedRows.length > 0 ? (
				<Titled icon={<GroupIcon />} quiet={t("withTeamLine")} title={t("withTeam")}>
					<ul className={styles.box}>{sharedRows}</ul>
				</Titled>
			) : null}
			<WrittenConnectors onPack={onPack} services={services} />
			{connections.length === 0 && shared.length === 0 ? <p className={styles.quiet}>{t("friendly")}</p> : null}
			<Titled end={<AddYourOwn looking={looking} />} title={t("addHeading")}>
				<ul className={styles.two}>
					{SERVICE_IDS.filter((service) => !connections.some((one) => one.service === service)).map((service) => (
						<Offered key={service} onConnect={() => onConnect(service)} service={service} {...words(service)} />
					))}
					{offered.map((one) => (
						<Offered
							key={one.pack}
							line={one.line ? say(one.line) : t(one.url ? "withOwnApp" : "ownAddressLine")}
							onConnect={() => onPack(one)}
							service=""
							title={one.title}
							url={one.url}
						/>
					))}
					{FEATURED.filter(({ url }) => !has(url)).map((one) => (
						<Offered
							key={one.url}
							line={t(featuredLine(one.name))}
							onConnect={() => onLook(one)}
							service=""
							title={one.name}
							url={one.url}
						/>
					))}
				</ul>
			</Titled>
			<SuggestSwitch />
			{here || shared.length === 0 ? <p className={styles.quiet}>{t(here ? "toMineAll" : "toShared")}</p> : null}
		</div>
	);
}

/** What stands at the end of a row: in a narrow panel only what always does. */
function End({ always, wide }: { readonly always: string; readonly wide: string }) {
	if (!always && !wide) return null;
	return (
		<span className={always ? styles.count : `${styles.count} ${styles.wide}`}>
			{always}
			{wide ? <span className={styles.wide}>{always ? `, ${lower(wide)}` : wide}</span> : null}
		</span>
	);
}

/** An account that waits for the person, with the button that helps. */
function Attention({
	act,
	line,
	onAct,
	one,
	opens,
	short,
	title,
}: {
	readonly act: string;
	readonly line: string;
	readonly onAct: () => void;
	readonly one: Connection;
	readonly opens: (row: React.ReactNode) => React.ReactNode;
	/** The line for a narrow panel. */
	readonly short: string;
	readonly title: string;
}) {
	return (
		<li className={styles.item} data-service={one.service}>
			{opens(
				<>
					<Tile name={title} service={one.service} url={one.added?.url} />
					<span className={styles.words}>
						<span>{title}</span>
						<span className={styles.warning}>
							<span className={styles.wide}>{line}</span>
							<span className={styles.narrow}>{short}</span>
						</span>
					</span>
					<span className={styles.room} data-act={act} />
					<ChevronRightIcon />
				</>,
			)}
			<span className={styles.over}>
				<Button aria-label={`${title}: ${act}`} hierarchy="secondary" onClick={onAct}>
					{act}
				</Button>
			</span>
		</li>
	);
}

/** An added service's accounts have names Pi gave them: one alone says nothing its title doesn't. */
function Addresses({
	accounts,
	signer,
	title,
}: {
	readonly accounts: readonly Connection[];
	/** Who signed in to them all. */
	readonly signer?: string | undefined;
	readonly title: string;
}) {
	const { t } = useMessages(messages);
	const names = accounts.map(({ name }) => name).filter((name) => name !== "" && name !== title);
	return (
		<span className={styles.address}>
			{names.length > 0 ? names.join(", ") : t("connected")}
			{signer ? <span className={styles.wide}>, {signer}</span> : null}
		</span>
	);
}

function Offered({
	line,
	onConnect,
	service,
	title,
	url,
}: {
	readonly line: string;
	readonly onConnect: () => void;
	readonly service: ServiceId;
	readonly title: string;
	readonly url?: string;
}) {
	const { t } = useMessages(messages);
	return (
		<li className={styles.offered}>
			<Tile name={title} service={service} url={url} />
			<span className={styles.words}>
				<span>{title}</span>
				<span className={styles.quiet}>{line}</span>
			</span>
			<Button aria-label={t("connectName", title)} hierarchy="secondary" onClick={onConnect}>
				{t("connect")}
			</Button>
		</li>
	);
}
