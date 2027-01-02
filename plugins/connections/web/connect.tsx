// Connecting one account: who may use it comes first, then the service's own sign-in.
import { Button, ButtonLink, Checkbox, CopyButton, Input, Radio } from "@earendil-works/elanor-react";
import { OpenInNewIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useId, useState } from "react";
import { type Added, type AppHelp, hostOf, type KeyHelp, type SignUpHelp, serverOf } from "../added.ts";
import { LOCALHOST_ADDRESS, RETURN_ADDRESS, sameGoogle } from "../client.ts";
import type { Connection } from "../contract.ts";
import { messages } from "../messages.ts";
import { START_RULES } from "../rules.ts";
import { type BuiltInId, builtIn, kindsOf, SERVICES, type ServiceId } from "../services.ts";
import { useWords } from "./drawn.tsx";
import { Back, Progress, Tile, useServiceWords } from "./parts.tsx";
import { PlaceChoice } from "./place-choice.tsx";
import { type At, atPlace, MINE, type Place } from "./places.ts";
import styles from "./styles.module.css";
import { DOES } from "./tool-rules.tsx";
import type { Connecting, Wanted } from "./use-connect.ts";

const ANOTHER = "another";
const looksLikeAddress = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
/** An address of the person's at the same provider that isn't connected to this service yet. */
const otherAddress = (service: ServiceId, mine: readonly Connection[]) => {
	const known = builtIn(service);
	const there = mine.filter((one) => one.service === service);
	return mine.find((one) => {
		const other = builtIn(one.service);
		return (
			known &&
			other &&
			SERVICES[other].provider === SERVICES[known].provider &&
			one.name !== "" &&
			!there.some(({ name }) => sameGoogle(name, one.name))
		);
	})?.name;
};
const NO_APP = { id: "", secret: "" };

export function ConnectPage({
	added,
	another,
	connecting,
	mine,
	onBack,
	onConnect,
	onSetup,
	over,
	places,
	service,
	start,
	straight,
}: {
	/** What Pi found out about a service that isn't built in. */
	readonly added: Added | undefined;
	/** The person asked for one more account. */
	readonly another: boolean;
	readonly connecting: Connecting;
	/** The person's own accounts. */
	readonly mine: readonly Connection[];
	readonly onBack: () => void;
	/** In the press itself: the service's page opens with it. */
	readonly onConnect: (
		wanted: Pick<Wanted, "at" | "account" | "address" | "another" | "client" | "key" | "over">,
	) => void;
	readonly onSetup: (at: At, address: string) => void;
	/** Whether a new account at this address goes straight to the sign-in, without a client first. */
	readonly straight: (address: string) => boolean;
	/** The shared account the person takes over: where it belongs stays as it is. */
	readonly over: { readonly one: Connection; readonly at: At; readonly place: string } | undefined;
	readonly places: readonly Place[] | undefined;
	readonly service: ServiceId;
	/** The place whose settings this is in: the first one offered. */
	readonly start: string | undefined;
}) {
	const { t } = useMessages(messages);
	const words = useServiceWords();
	const heading = useId();
	const already = useId();
	const nearId = useId();
	const onlyReads = connecting.services?.some(({ onlyReads, pack }) => onlyReads && pack === added?.pack);
	const open = (places ?? []).filter(({ mayShare }) => mayShare);
	const is = (wanted: Wanted) => wanted.service === service && (!wanted.again || added !== undefined);
	const failed = connecting.problem && is(connecting.problem) ? connecting.problem : undefined;
	const [shared, setShared] = useState(failed !== undefined && failed.at.kind !== "mine");
	const [chosen, setChosen] = useState<Place>();
	const [key, setKey] = useState("");
	const [app, setApp] = useState(NO_APP);
	/** The person's word that the address is in their own network. */
	const [near, setNear] = useState(false);
	const { by, title } = words(service, added);
	const addressId = useId();
	/** Starts with one that is connected elsewhere: Google Drive is mostly the same account as Gmail. */
	const [address, setAddress] = useState(
		() => (failed ?? connecting.now)?.address ?? otherAddress(service, mine) ?? "",
	);
	const place = chosen ?? open.find(({ workspace }) => workspace === start) ?? open[0];
	const busy = connecting.now !== undefined;
	const signIn = added?.signIn ?? "oauth";
	/** A built-in service says whose account it is. For any other only the person knows whether it is there already. */
	const there =
		added && signIn !== "none" && !over
			? (shared ? (place?.connections ?? []) : mine).filter((one) => one.service === service)
			: [];
	const [picked, setPicked] = useState<string | undefined>(another ? ANOTHER : undefined);
	const known = there.some(({ account }) => account === picked) || picked === ANOTHER;
	const which = known ? picked : (there.find(({ standard }) => standard) ?? there[0])?.account;
	const renewed = there.find(({ account }) => account === which);
	const say = useWords();
	const about = connecting.services?.find(
		({ mcp, pack, url }) => pack === added?.pack || (mcp && hostOf(url) === serverOf(added?.url ?? "")),
	);
	const help = about?.app;
	/** One an agent wrote is for this person alone at first: an Admin shares the account later. */
	const written = about?.written === true;
	const at = over ? over.at : !shared || written ? MINE : place ? atPlace(place, t("sharedName")) : undefined;
	const id = app.id.trim();
	const secret = app.secret.trim();
	/** An account that is there has its app already. */
	const kept = renewed !== undefined && renewed.status !== "paused";
	const appGiven = id !== "" ? help?.secret !== "needed" || secret !== "" : kept && secret === "";
	const own = builtIn(service);
	const provider = own && SERVICES[own].provider;
	const builtInOne = own !== undefined;
	const ready =
		at &&
		(!builtInOne || looksLikeAddress(address)) &&
		(added?.near !== true || near) &&
		(signIn !== "key" || key.trim() !== "") &&
		(signIn !== "app" || appGiven);
	const connect = () => {
		if (!at || !ready) return;
		onConnect({
			at,
			...(builtInOne ? { address: address.trim() } : {}),
			...(over
				? { account: over.one.account, over: true }
				: renewed
					? { account: renewed.account, ...(kept ? {} : { over: true }) }
					: there.length > 0
						? { another: true }
						: {}),
			...(signIn === "key" ? { key } : {}),
			...(signIn === "app" && id !== "" ? { client: JSON.stringify({ id, secret }) } : {}),
		});
		setKey("");
		// Not the ID: it is typed once also when something was wrong.
		setApp({ id: app.id, secret: "" });
	};
	return (
		<div className={styles.page}>
			<Back
				cancels
				onBack={() => {
					if (busy) connecting.cancel();
					onBack();
				}}
			/>
			<div className={styles.center}>
				<Tile large name={title} service={service} url={added?.url} />
				<strong>{over ? t("takeOverTitle", over.one.name || title) : t("connectTitle", title)}</strong>
				<span className={styles.quiet}>
					{signIn === "oauth" || signIn === "app"
						? t("connectLine", by)
						: t(signIn === "key" ? "connectKeyLine" : "connectOpenLine", title)}
				</span>
				{over ? <span className={styles.quiet}>{t("takeOverLine", over.place)}</span> : null}
			</div>
			{added ? <Facts added={added} by={written ? "" : about?.pack} written={written} /> : null}
			{about?.signUp && there.length === 0 ? <SignUp help={about.signUp} title={title} /> : null}
			{about && about.notes.length > 0 ? (
				<ul className={styles.notes}>
					{about.notes.map((note) => (
						<li key={note.en}>{say(note)}</li>
					))}
				</ul>
			) : null}
			{builtInOne ? (
				<section className={styles.section}>
					<h4 id={addressId}>{t("addressAt", by)}</h4>
					<Input
						aria-labelledby={addressId}
						autoComplete="email"
						disabled={busy}
						onChange={(event) => setAddress(event.currentTarget.value)}
						onKeyDown={(event) => {
							if (event.key === "Enter" && !busy) connect();
						}}
						placeholder={provider === "microsoft" ? "name@outlook.com" : "name@gmail.com"}
						type="email"
						value={address}
					/>
					<p className={styles.quiet}>
						{service === "entra" ? `${t("msWork")} ${t("msAdmin")}` : t("addressAtLine")}
					</p>
				</section>
			) : null}
			{added?.near ? (
				<label className={styles.choice} htmlFor={nearId}>
					<Checkbox.Root checked={near} disabled={busy} id={nearId} onCheckedChange={(on) => setNear(on === true)}>
						<Checkbox.Indicator />
					</Checkbox.Root>
					<span className={styles.words}>
						<span>{t("nearTitle", hostOf(added.url))}</span>
						<span className={styles.quiet}>{t("nearLine")}</span>
					</span>
				</label>
			) : null}
			{written ? <p className={styles.quiet}>{t("onlyMeWritten")}</p> : null}
			{over ? null : <AtFirst service={own} shared={shared && !written} />}
			<section className={styles.section} hidden={written || over !== undefined}>
				<h4 id={heading}>{t("whoMayUse")}</h4>
				<Radio.Group
					aria-labelledby={heading}
					className={styles.choices}
					disabled={busy}
					onValueChange={(value) => setShared(value === "shared")}
					value={shared ? "shared" : "mine"}
				>
					<Choice line={t("onlyMeLine")} title={t("onlyMe")} value="mine" />
					<Choice
						line={`${t(service === "gmail" || service === "outlook" ? "shareChoiceMail" : "shareChoiceOther")} ${t("whoAnswers")}`}
						title={t("shareChoice")}
						value="shared"
					/>
				</Radio.Group>
				{shared ? (
					place ? (
						<PlaceChoice chosen={place} onChoose={setChosen} places={open} />
					) : (
						<p className={styles.quiet}>{t("noPlaces")}</p>
					)
				) : null}
			</section>
			{there.length > 0 ? (
				<section className={styles.section}>
					<h4 id={already}>{t("thereTitle", title)}</h4>
					<Radio.Group
						aria-labelledby={already}
						className={styles.choices}
						disabled={busy}
						onValueChange={(value) => setPicked(String(value))}
						value={which ?? ANOTHER}
					>
						{there.map(({ account, name }) => (
							<Choice key={account} line={t("renewLine")} title={t("renew", name || title)} value={account} />
						))}
						<Choice line={t("addAnotherLine")} title={t("addAnother")} value={ANOTHER} />
					</Radio.Group>
				</section>
			) : null}
			{signIn === "key" ? (
				<div className={styles.section}>
					{about?.key ? <KeySteps help={about.key} title={title} /> : null}
					<Input
						aria-label={t("keyLabel")}
						autoComplete="off"
						onChange={(event) => setKey(event.currentTarget.value)}
						onKeyDown={(event) => {
							if (event.key === "Enter" && !busy) connect();
						}}
						placeholder={t("keyLabel")}
						type="password"
						value={key}
					/>
					{onlyReads ? <p>{t("onlyReads", title)}</p> : null}
					<p className={styles.quiet}>{t("keyLine", added?.header.name ?? "")}</p>
				</div>
			) : null}
			{signIn === "app" ? (
				<AppFields app={app} busy={busy} help={help} kept={kept} onApp={setApp} onEnter={connect} title={title} />
			) : null}
			{added ? <p className={styles.quiet}>{t("trustLine")}</p> : null}
			<Progress
				by={by}
				connecting={connecting}
				is={is}
				onSetup={(one) => onSetup(one.at, one.address ?? address.trim())}
			/>
			{busy ? null : (
				<div className={styles.actions}>
					<Button hierarchy="tertiary" onClick={onBack}>
						{t("cancel")}
					</Button>
					<Button disabled={!ready} hierarchy="primary" onClick={connect}>
						{failed
							? t("retry")
							: builtInOne && !straight(address)
								? t("next")
								: signIn === "oauth" || signIn === "app"
									? t("toProvider", by)
									: t("connect")}
					</Button>
				</div>
			)}
		</div>
	);
}

const FIRST = { allow: "firstAllow", ask: "firstAsk", never: "firstOff" } as const;
/** What the rules of a new account allow: the same that stand on its page afterwards. `service`: none for an added one. */
function AtFirst({ service, shared }: { readonly service: BuiltInId | undefined; readonly shared: boolean }) {
	const { t } = useMessages(messages);
	const heading = useId();
	const rows = () => {
		if (!service) return <p className={styles.quiet}>{t(shared ? "firstEachShared" : "firstEach")}</p>;
		const kinds = kindsOf(service);
		const { cant, read, write } = DOES[service];
		const names = { read, write, draft: "doDraft", send: "doSend" } as const;
		return (
			<>
				<ul className={styles.pairs}>
					{kinds.map((kind) => {
						const rule = START_RULES[service]?.[kind] ?? "never";
						return (
							<li key={kind}>
								<span>{t(names[kind])}</span>
								<span className={styles.quiet}>
									{t(rule === "ask" && shared ? "firstAskShared" : FIRST[rule])}
								</span>
							</li>
						);
					})}
					<li>
						<span>{t(cant)}</span>
						<span className={styles.quiet}>{t("never")}</span>
					</li>
				</ul>
				<p className={styles.quiet}>{t("firstChange", kinds.length)}</p>
			</>
		);
	};
	return (
		<section aria-labelledby={heading} className={styles.section}>
			<h4 id={heading}>{t("atFirst")}</h4>
			{rows()}
		</section>
	);
}

/** For a person without an account at the service. */
function SignUp({ help, title }: { readonly help: SignUpHelp; readonly title: string }) {
	const { t } = useMessages(messages);
	const words = useWords();
	return (
		<section className={styles.section}>
			<h4>{t("signUpTitle", title)}</h4>
			<p className={styles.quiet}>{words(help.line)}</p>
			<div className={styles.inline}>
				<ButtonLink hierarchy="secondary" href={help.page} rel="noopener noreferrer" target="_blank">
					{t("signUpOpen", title)} <OpenInNewIcon />
				</ButtonLink>
			</div>
		</section>
	);
}

/** How a person makes a key at the service. */
function KeySteps({ help, title }: { readonly help: KeyHelp; readonly title: string }) {
	const { t } = useMessages(messages);
	const words = useWords();
	return (
		<>
			<h4>{t("keyTitle")}</h4>
			<div className={styles.inline}>
				<ButtonLink hierarchy="secondary" href={help.console} rel="noopener noreferrer" target="_blank">
					{t("keyOpen", title)} <OpenInNewIcon />
				</ButtonLink>
			</div>
			<ol className={styles.steps}>
				{help.steps.map((step) => (
					<li key={step.en}>
						<span>{words(step)}</span>
					</li>
				))}
			</ol>
		</>
	);
}

/** The app a person registered at the service: how to, the address to enter there, and what the service gave for it. */
function AppFields({
	app,
	busy,
	help,
	kept,
	onApp,
	onEnter,
	title,
}: {
	readonly app: typeof NO_APP;
	readonly busy: boolean;
	readonly help: AppHelp | undefined;
	/** The account has an app already. */
	readonly kept: boolean;
	readonly onApp: (app: typeof NO_APP) => void;
	readonly onEnter: () => void;
	readonly title: string;
}) {
	const { t } = useMessages(messages);
	const words = useWords();
	const heading = useId();
	const field = (name: keyof typeof NO_APP, label: string) => (
		<Input
			aria-label={label}
			autoComplete="off"
			disabled={busy}
			onChange={(event) => onApp({ ...app, [name]: event.currentTarget.value })}
			onKeyDown={(event) => {
				if (event.key === "Enter" && !busy) onEnter();
			}}
			placeholder={label}
			type={name === "secret" ? "password" : "text"}
			value={app[name]}
		/>
	);
	const secret = help?.secret ?? "optional";
	const returnTo = help?.localhost ? LOCALHOST_ADDRESS : RETURN_ADDRESS;
	return (
		<section aria-labelledby={heading} className={styles.section}>
			<h4 id={heading}>{t("appTitle")}</h4>
			<p className={styles.quiet}>{t("appLine", title)}</p>
			{help ? (
				<div className={styles.inline}>
					<ButtonLink hierarchy="secondary" href={help.console} rel="noopener noreferrer" target="_blank">
						{t("appOpen", title)} <OpenInNewIcon />
					</ButtonLink>
				</div>
			) : null}
			<ol className={styles.steps}>
				{(help?.steps ?? []).map((step) => (
					<li key={step.en}>
						<span>{words(step)}</span>
					</li>
				))}
				{help ? null : (
					<li>
						<span>{t("appRegister")}</span>
					</li>
				)}
			</ol>
			<p className={styles.quiet}>
				{t("appReturn")}. {t("appReturnLine")}
			</p>
			<div className={styles.inline}>
				<code>{returnTo}</code>
				<CopyButton aria-label={t("copy")} copiedLabel={t("copied")} value={returnTo} />
			</div>
			{field("id", t("appId"))}
			{secret === "none" ? null : field("secret", t(secret === "needed" ? "appSecret" : "appSecretMaybe"))}
			<p className={styles.quiet}>{kept ? `${t("appKept")} ${t("appSafe")}` : t("appSafe")}</p>
		</section>
	);
}

function Choice({ line, title, value }: { readonly line: string; readonly title: string; readonly value: string }) {
	const id = useId();
	return (
		<label className={styles.choice} htmlFor={id}>
			<Radio.Root id={id} value={value}>
				<Radio.Indicator />
			</Radio.Root>
			<span className={styles.words}>
				<span>{title}</span>
				<span className={styles.quiet}>{line}</span>
			</span>
		</label>
	);
}

/** All a directory or a server says is text by others: the server's real address stands beside it. */
function Facts({
	added: { from, title, url },
	by,
	written,
}: {
	readonly added: Added;
	/** The pack that brings it. */
	readonly by: string | undefined;
	readonly written: boolean;
}) {
	const { t } = useMessages(messages);
	return (
		<dl className={styles.facts}>
			<dt>{t("factName")}</dt>
			<dd>{title}</dd>
			<dt>{t("factServer")}</dt>
			<dd>{hostOf(url) || url}</dd>
			<dt>{t("factFrom")}</dt>
			<dd>
				{written ? t("fromAgent") : by ? t("fromPack", by) : from ? t("fromDirectory", from) : t("fromAddress")}
			</dd>
		</dl>
	);
}
