// One service: its accounts, what agents may do with each, and what happened last.
import { Button, Collapsible, CopyButton, IconButton } from "@earendil-works/elanor-react";
import type { PersonId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ChatBubbleIcon,
	CheckIcon,
	ConfirmSheet,
	ErrorLine,
	ExpandMoreIcon,
	GroupIcon,
	LockIcon,
	Menu,
	MoreHorizIcon,
	OpenInNewIcon,
	useAction,
	useHost,
	useMe,
	useMessages,
	useTargetNames,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import { type AccountId, dayOf, daysSince, isUse, type Line } from "../activity.ts";
import type { Connection } from "../contract.ts";
import { Mine } from "../contract.ts";
import { messages } from "../messages.ts";
import { decideTool, offWhenShared, type Rule } from "../rules.ts";
import { builtIn, kindsOf, PROVIDER_TITLES, SAVED_ANSWERS, SERVICES, type ServiceId } from "../services.ts";
import { Activity } from "./activity.tsx";
import { useWords } from "./drawn.tsx";
import { troubleOf } from "./overview.tsx";
import { Back, Progress, Tile, Titled, useServiceWords } from "./parts.tsx";
import { PlaceChoice } from "./place-choice.tsx";
import { atPlace, type Edit, type Manage, type Place, settled } from "./places.ts";
import styles from "./styles.module.css";
import { AddedRules, BuiltInRules } from "./tool-rules.tsx";
import type { Connecting } from "./use-connect.ts";
import { lower, useDayName, useLastUse, useSigner } from "./whose.ts";

const SUMS = { allow: "sumAllow", ask: "sumAsk", never: "sumNever" } as const satisfies Record<Rule, string>;
const DONE = { read: "sumRead", draft: "sumDraft", write: "sumWrite", send: "sumSend" } as const;

export function ServicePage({
	accounts,
	activity,
	connecting,
	landed,
	manage,
	onAnother,
	onBack,
	onClient,
	onSending,
	onSetup,
	onSignIn,
	onTakeOver,
	place,
	places,
	service,
	takeBack,
}: {
	readonly accounts: readonly Connection[];
	readonly activity: readonly Line[] | undefined;
	readonly connecting: Connecting;
	/** The account a sign-in just brought. */
	readonly landed: AccountId | undefined;
	/** `undefined` where the person may only look. */
	readonly manage: Manage | undefined;
	readonly onAnother: () => void;
	readonly onBack: () => void;
	/** Another client of the provider for all accounts; `there`: Pi has one. */
	readonly onClient: { readonly there: boolean; readonly press: () => void } | undefined;
	/** A new client for one account. */
	readonly onSetup: (one: Connection) => void;
	/** The same, asking to send as well. */
	readonly onSending: (one: Connection) => void;
	readonly onSignIn: (one: Connection) => void;
	/** Signs in to a shared one in someone else's place. */
	readonly onTakeOver: (one: Connection) => void;
	/** The place these are shared with, `undefined` for the person's own. */
	readonly place: string | undefined;
	readonly places: readonly Place[] | undefined;
	readonly service: ServiceId;
	readonly takeBack: Edit["takeBack"] | undefined;
}) {
	const { t } = useMessages(messages);
	const words = useServiceWords();
	const known = builtIn(service);
	const { line, title } = words(service, accounts[0]?.added);
	const say = useWords();
	const prompts = accounts.find(({ status }) => status === "connected")?.pack?.prompts ?? [];
	const saved = known ? SAVED_ANSWERS[SERVICES[known].provider] : undefined;
	return (
		<div className={styles.page}>
			<Back onBack={onBack} />
			<div className={styles.hero}>
				<Tile large name={title} service={service} url={accounts[0]?.added?.url} />
				<span className={styles.words}>
					<strong>{title}</strong>
					<span className={styles.quiet}>{line}</span>
				</span>
			</div>
			<Titled
				icon={place === undefined ? <LockIcon /> : <GroupIcon />}
				title={t(place === undefined ? "yourAccounts" : "sharedAccounts")}
			>
				<ul className={styles.box}>
					{accounts.map((one) => (
						<AccountRow
							activity={activity}
							connecting={connecting}
							// Opened anew for the one just connected.
							key={`${one.account} ${one.account === landed}`}
							landed={one.account === landed}
							manage={manage}
							one={one}
							onSending={() => onSending(one)}
							onSetup={() => onSetup(one)}
							onSignIn={() => onSignIn(one)}
							onTakeOver={() => onTakeOver(one)}
							place={place}
							places={places}
							takeBack={takeBack}
							title={title}
						/>
					))}
					{manage && accounts[0]?.added?.signIn !== "none" ? (
						<li className={styles.item}>
							<button className={styles.row} onClick={onAnother} type="button">
								<span className={styles.initial}>
									<AddIcon />
								</span>
								<span className={styles.words}>{t("anotherAccount")}</span>
							</button>
						</li>
					) : null}
				</ul>
			</Titled>
			{prompts.length > 0 ? (
				<Titled icon={<ChatBubbleIcon />} title={t("tryThis")}>
					<ul className={styles.box}>
						{prompts.map((prompt) => (
							<li className={`${styles.item} ${styles.plain}`} key={prompt.en}>
								<span className={styles.words}>{say(prompt)}</span>
								<CopyButton aria-label={t("copy")} copiedLabel={t("copied")} value={say(prompt)} />
							</li>
						))}
					</ul>
				</Titled>
			) : null}
			{activity ? <Activity accounts={accounts} lines={activity} service={service} /> : null}
			{manage && known && (onClient || saved) ? (
				<Collapsible.Root>
					<Collapsible.Trigger className={styles.advanced}>
						{t("advanced")} <ExpandMoreIcon />
					</Collapsible.Trigger>
					<Collapsible.Panel>
						{onClient ? (
							<div className={styles.plain}>
								<span className={styles.words}>
									<span>{t("client", PROVIDER_TITLES[SERVICES[known].provider])}</span>
									<span className={styles.quiet}>
										{t(SERVICES[known].provider === "microsoft" ? "clientLineAll" : "clientLine")}
									</span>
								</span>
								<Button hierarchy="secondary" onClick={onClient.press}>
									{t(onClient.there ? "replace" : "setUp")}
								</Button>
							</div>
						) : null}
						{saved ? (
							<p className={styles.plain}>
								<a className={styles.link} href={saved} rel="noopener noreferrer" target="_blank">
									{t("googleAnswers", PROVIDER_TITLES[SERVICES[known].provider])} <OpenInNewIcon />
								</a>
							</p>
						) : null}
					</Collapsible.Panel>
				</Collapsible.Root>
			) : null}
		</div>
	);
}

function useSummary() {
	const { t } = useMessages(messages);
	return ({ rules, service, toolRules, tools }: Connection) => {
		const known = builtIn(service);
		if (known) {
			const parts = kindsOf(known).map((kind) => t(SUMS[rules[kind] ?? "never"], t(DONE[kind])));
			const said = parts.join(", ");
			return said.slice(0, 1).toUpperCase() + said.slice(1);
		}
		const all = tools.map((tool) => decideTool({ [service]: toolRules }, service, tool).rule);
		const count = (rule: Rule) => all.filter((one) => one === rule).length;
		return t("sumTools", all.length, count("allow"), count("never"));
	};
}

function AccountRow({
	activity,
	connecting,
	landed,
	manage,
	one,
	onSending,
	onSetup,
	onSignIn,
	onTakeOver,
	place,
	places,
	takeBack,
	title,
}: {
	readonly activity: readonly Line[] | undefined;
	readonly connecting: Connecting;
	readonly landed: boolean;
	readonly manage: Manage | undefined;
	readonly one: Connection;
	readonly onSending: () => void;
	readonly onSetup: () => void;
	readonly onSignIn: () => void;
	readonly onTakeOver: () => void;
	readonly place: string | undefined;
	readonly places: readonly Place[] | undefined;
	readonly takeBack: Edit["takeBack"] | undefined;
	readonly title: string;
}) {
	const { t } = useMessages(messages);
	const words = useServiceWords();
	const summary = useSummary();
	const me = useMe();
	const action = useAction(manage);
	const [asking, setAsking] = useState<"share" | "back" | "off">();
	const { account, added, by, name, problem, service, standard, status } = one;
	const label = name || title;
	/** Its service doesn't say whose it is: a letter would only be the service's own. */
	const nameless = label.replace(/ \d+$/, "") === title;
	const trouble = troubleOf(one);
	const unclaimed = status === "unclaimed";
	const paused = status === "paused";
	const signer = useSigner();
	const lastUse = useLastUse();
	const away = one.away && place !== undefined ? signer.away(one, place) : undefined;
	const facts = [place === undefined ? "" : signer.by(one), lower(lastUse(one.used))].filter(Boolean).join(", ");
	const mine = me?.kind === "person" && me.person === (by as PersonId);
	const known = builtIn(service);
	const { by: provider } = words(service, added);
	const row = useRef<HTMLLIElement>(null);
	useEffect(() => {
		if (landed) row.current?.scrollIntoView({ block: "nearest" });
	}, [landed]);
	return (
		<Collapsible.Root
			className={styles.item}
			data-account={label}
			defaultOpen={standard || landed}
			render={<li ref={row} />}
		>
			<div className={styles.account}>
				<Collapsible.Trigger className={styles.row}>
					{nameless ? (
						<Tile name={title} service={service} url={added?.url} />
					) : (
						<span aria-hidden="true" className={styles.initial}>
							{([...label][0] ?? "?").toUpperCase()}
						</span>
					)}
					<span className={styles.words}>
						<span className={styles.named}>
							<span className={styles.address}>{label}</span>
							{standard ? <span className={styles.tag}>{t("standard")}</span> : null}
						</span>
						{trouble ? (
							<span className={styles.warning}>{t(paused ? "signerLeft" : trouble)}</span>
						) : away ? (
							<span className={styles.warning}>{away}</span>
						) : (
							<>
								<span className={`${styles.quiet} ${styles.closed}`}>{summary(one)}</span>
								{facts ? (
									<span className={`${styles.quiet} ${styles.opened}`}>
										{facts.slice(0, 1).toUpperCase() + facts.slice(1)}
									</span>
								) : null}
							</>
						)}
					</span>
					<span className={styles.room} data-narrow="" />
					<ExpandMoreIcon />
				</Collapsible.Trigger>
				{manage ? (
					<span className={styles.over}>
						<Menu.Root>
							<Menu.Trigger
								render={<IconButton aria-label={t("more", label)} density="default" hierarchy="tertiary" />}
							>
								<MoreHorizIcon />
							</Menu.Trigger>
							<Menu.Portal>
								<Menu.Positioner align="end">
									<Menu.Popup>
										{standard || unclaimed ? null : (
											<Menu.Item
												onClick={() => void action.run((ctx) => manage.setStandard({ account }, ctx))}
											>
												{t("makeStandard")}
											</Menu.Item>
										)}
										{/* Before whoever signed in leaves, someone else can already have it. */}
										{place !== undefined && !mine && !unclaimed && !paused && added?.signIn !== "none" ? (
											<Menu.Item onClick={onTakeOver}>{t("takeOver")}</Menu.Item>
										) : null}
										{unclaimed || paused ? null : (
											<Menu.Item
												onClick={() =>
													added?.signIn === "none"
														? void action.run((ctx) => manage.reconnect({ account }, ctx))
														: onSignIn()
												}
											>
												{t("reconnect")}
											</Menu.Item>
										)}
										{place === undefined ? (
											<Menu.Item onClick={() => setAsking("share")}>{t("shareWithTeam")}</Menu.Item>
										) : mine && !unclaimed && takeBack ? (
											<Menu.Item onClick={() => setAsking("back")}>{t("takeBack")}</Menu.Item>
										) : null}
										<Menu.Item onClick={() => setAsking("off")}>
											{t(known ? "disconnect" : "remove")}
										</Menu.Item>
									</Menu.Popup>
								</Menu.Positioner>
							</Menu.Portal>
						</Menu.Root>
					</span>
				) : null}
			</div>
			{action.error ? <ErrorLine text={action.error} /> : null}
			{landed && !trouble ? (
				<output className={styles.landed}>
					<CheckIcon /> {t("connected")}
				</output>
			) : null}
			<Progress
				by={provider}
				connecting={connecting}
				is={(wanted) => wanted.account === account}
				onAgain={
					trouble || away
						? undefined
						: connecting.problem?.over
							? onTakeOver
							: connecting.problem?.sending
								? onSending
								: onSignIn
				}
				onSetup={onSetup}
			/>
			{(paused || away) && !(trouble && !paused) && place !== undefined && connecting.now?.account !== account ? (
				<div className={styles.progress}>
					<p className={styles.quiet}>{paused ? t("pausedLine", place) : t("awayLine")}</p>
					{manage ? (
						<div className={styles.inline}>
							<Button disabled={connecting.now !== undefined} hierarchy="secondary" onClick={onTakeOver}>
								{t("takeOver")}
							</Button>
							{paused ? (
								<Button hierarchy="tertiary" onClick={() => setAsking("off")}>
									{t(known ? "disconnect" : "remove")}
								</Button>
							) : null}
						</div>
					) : null}
				</div>
			) : trouble && connecting.now?.account !== account ? (
				<div className={styles.progress}>
					<p className={styles.quiet}>
						{unclaimed
							? t("unclaimedLine")
							: status === "failed"
								? problem
									? t("says", provider, problem)
									: t("failed", title)
								: t(added?.signIn === "key" ? "againKey" : "again", provider)}
					</p>
					{manage ? (
						<Button
							disabled={connecting.now !== undefined || action.pending}
							hierarchy="secondary"
							onClick={onSignIn}
						>
							{t(status === "failed" ? "retry" : "signInAgain")}
						</Button>
					) : null}
				</div>
			) : null}
			<Collapsible.Panel>
				<div className={styles.rules}>
					{unclaimed ? null : known ? (
						<BuiltInRules manage={manage} one={one} onSending={onSending} service={known} />
					) : status === "connected" || one.tools?.length ? (
						<AddedRules manage={manage} one={one} onSending={onSending} />
					) : null}
				</div>
			</Collapsible.Panel>
			{asking === "off" && manage ? (
				<Disconnect
					known={known !== undefined}
					label={label}
					lines={(activity ?? []).filter((line) => line.account === account)}
					onClose={() => setAsking(undefined)}
					onConfirm={async (ctx) => void (await manage.disconnect({ account }, ctx))}
					place={place}
				/>
			) : null}
			{asking === "back" && takeBack ? (
				<ConfirmSheet
					act={t("takeBack")}
					danger={false}
					onClose={() => setAsking(undefined)}
					onConfirm={async (ctx) => void (await takeBack({ account }, ctx))}
					text={t("takeBackText", place ?? "")}
					title={label}
				/>
			) : null}
			{asking === "share" ? (
				<Share label={label} onClose={() => setAsking(undefined)} one={one} places={places} />
			) : null}
		</Collapsible.Root>
	);
}

const MOST_CHATS = 5;
/** Says before an account goes which chats worked with it, by name where the person can open them. */
function Disconnect({
	known,
	label,
	lines,
	onClose,
	onConfirm,
	place,
}: {
	readonly known: boolean;
	readonly label: string;
	/** What happened with the account, the newest first. */
	readonly lines: readonly Line[];
	readonly onClose: () => void;
	readonly onConfirm: Parameters<typeof ConfirmSheet>[0]["onConfirm"];
	readonly place: string | undefined;
}) {
	const { t } = useMessages(messages);
	const dayName = useDayName();
	const last = new Map<WorkspaceId, string>();
	for (const { at, outcome, session } of lines) {
		const day = dayOf(at);
		if (!session || !isUse(outcome) || daysSince(day) > 6) continue;
		if (!last.has(session as WorkspaceId)) last.set(session as WorkspaceId, day);
	}
	const names = useTargetNames({ workspaces: [...last.keys()] });
	const named = [...last].flatMap(([session, day]) => {
		const name = names.workspaces.get(session)?.name;
		return name ? [{ session, name, day }] : [];
	});
	const more = named.length - MOST_CHATS;
	const others = last.size - named.length;
	const gone =
		place === undefined
			? t(known ? "disconnectText" : "removeText", label)
			: t(known ? "disconnectShared" : "removeShared", place);
	const shown = last.size > 0 && !names.loading;
	return (
		<ConfirmSheet
			act={t(known ? "disconnect" : "remove")}
			onClose={onClose}
			onConfirm={onConfirm}
			text={shown ? `${gone} ${t("usedIn")}` : gone}
			title={t(known ? "disconnectTitle" : "removeTitle", label)}
		>
			{shown ? (
				<ul className={styles.pairs}>
					{named.slice(0, MOST_CHATS).map(({ day, name, session }) => (
						<li key={session}>
							<span>{name}</span>
							<span className={styles.quiet}>{dayName(day)}</span>
						</li>
					))}
					{more > 0 ? <li className={styles.quiet}>{t("moreChats", more)}</li> : null}
					{others > 0 ? <li className={styles.quiet}>{t("otherChats", others)}</li> : null}
				</ul>
			) : null}
		</ConfirmSheet>
	);
}

/** The owner's explicit yes to giving an account to everyone in a place. */
function Share({
	label,
	onClose,
	one: { account, rules, service },
	places,
}: {
	readonly label: string;
	readonly onClose: () => void;
	readonly one: Connection;
	readonly places: readonly Place[] | undefined;
}) {
	const { t } = useMessages(messages);
	const host = useHost();
	const open = (places ?? []).filter(({ mayShare }) => mayShare);
	const [chosen, setChosen] = useState<Place>();
	const place = chosen ?? open[0];
	if (!place)
		return (
			<ConfirmSheet
				act={t("back")}
				danger={false}
				onClose={onClose}
				onConfirm={async () => {}}
				text={t("noPlaces")}
				title={t("shareTitle", label)}
			/>
		);
	return (
		<ConfirmSheet
			act={t("shareAct")}
			danger={false}
			onClose={onClose}
			onConfirm={(context) =>
				host.root(async (ctx) => {
					const at = await settled(atPlace(place, t("sharedName")), ctx as never);
					if (at.kind !== "shared") return;
					const { thing, workspace } = at;
					await (await ctx.get(Mine, {})).share({ account, workspace, thing, everyone: true }, ctx);
				}, context)
			}
			text={
				Object.keys(offWhenShared(service, rules)).length > 0
					? `${t("shareText")} ${t(service === "drive" ? "shareStopsCreating" : "shareStopsSending")}`
					: t("shareText")
			}
			title={t("shareTitle", label)}
		>
			<PlaceChoice chosen={place} onChoose={setChosen} places={open} />
		</ConfirmSheet>
	);
}
