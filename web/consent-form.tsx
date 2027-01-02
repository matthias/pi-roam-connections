// Pi's own question where a rule says ask: what the call does, everything it passes on, and yes or no.
import { Button, Collapsible, Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, ExpandMoreIcon, type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { namedIn } from "../about.ts";
import type { Kept } from "../lasting.ts";
import type { Mail } from "../mail.ts";
import { messages } from "../messages.ts";
import { ownCard, toolWords } from "../own-cards.ts";
import { spoken, visible } from "../pack.ts";
import type { ConsentAnswer, ConsentInput } from "../requests.ts";
import { builtIn, kindOf, titleOf } from "../services.ts";
import { Drawn, useWords } from "./drawn.tsx";
import { Exact, Fields, nameOf, thingsIn } from "./given.tsx";
import { Logo } from "./logos.tsx";
import { Longer, useLonger } from "./longer.tsx";
import styles from "./styles.module.css";

const isLong = (text: string) => text.length > 600 || text.split("\n").length > 12;

type Props = RequestFormProps<ConsentInput, ConsentAnswer>;

/** The card's one heading: what the call does. */
export function ConsentDescription({ input }: Pick<Props, "input">) {
	const { t } = useMessages(messages);
	const words = useWords();
	const { card, host, mail, service, tool } = input;
	if (mail) return t("mailAsk");
	const own = toolWords(service, tool);
	if (!card && !host && !own)
		return t(kindOf(service, tool) === "draft" ? "askDraft" : service === "gmail" ? "askRead" : "askReadFiles");
	const title = titleOf(service, input.title);
	const what = card ? words(card.heading) : own ? words(own) : visible(spoken(tool));
	// A service's own words never stand there as if they were Pi's.
	return what.toLowerCase().includes(title.toLowerCase()) ? what : `${title}: ${what}`;
}

const CHOSEN = { chat: "allowInChat", always: "allowAlways" } as const;

export function ConsentForm({ answer, canAnswer, decline, failed, input, mine, pending, session, status }: Props) {
	const { t } = useMessages(messages);
	const { about, account, arguments: given, card, lasting, line, mail, service, tool } = input;
	const yes = mail ? "send" : mine?.kept ? CHOSEN[mine.kept.how] : "allowOnce";
	const send = (kept?: Kept) =>
		void answer({
			yes: {
				service,
				tool,
				arguments: given,
				line,
				...(account === undefined ? {} : { account }),
				...(mail ? { mail } : {}),
				...(card ? { card } : {}),
				...(about ? { about } : {}),
			},
			...(kept ? { kept } : {}),
		});
	const longer = useLonger({ line, lasting, session }, canAnswer && !pending && !failed, send);
	// Over: one line, and all of it again on a press. A mail stays as it was.
	if (status !== undefined && status !== "open" && !canAnswer && !mail)
		return <Over input={input} status={status} yes={yes} />;
	const allow = (
		<Button hierarchy="primary" onClick={() => send()} pending={pending}>
			{t(yes)}
		</Button>
	);
	const buttons = canAnswer ? (
		<>
			<Button disabled={pending} hierarchy="secondary" onClick={() => void decline()}>
				{t(mail ? "dontSend" : "deny")}
			</Button>
			{lasting && !mail ? (
				<Longer lasting={lasting} onYes={longer} pending={pending} tool={tool}>
					{allow}
				</Longer>
			) : (
				allow
			)}
		</>
	) : null;
	return (
		<Stack align="stretch" gap="small">
			{/* The one yes there is: a no is a decline, which Pi names itself. */}
			{status === "resolved" ? <Text data-chosen="">{t("answered", t(yes))}</Text> : null}
			<Call input={input} />
			{/* A long mail ends far from its recipients: they stand by the buttons again. */}
			{mail && canAnswer && isLong(mail.text) ? (
				<p className={styles.goesTo}>{t("mailGoesTo", [...mail.to, ...mail.cc, ...mail.bcc].join(", "))}</p>
			) : null}
			{failed ? <ErrorLine text={t("answerFailed")} /> : null}
			{mail ? <div className={styles.actions}>{buttons}</div> : <Exact call={input}>{buttons}</Exact>}
		</Stack>
	);
}

/** Who it goes to: the service, the account where that says more, and the server it really is. */
export function Whose({
	input,
}: {
	readonly input: Pick<ConsentInput, "account" | "card" | "host" | "service" | "title">;
}) {
	const { account, card, service } = input;
	const host = card?.host ?? input.host ?? "";
	const title = titleOf(service, input.title);
	return (
		<div className={styles.whose}>
			<span className={styles.logo}>
				<Logo host={host} service={service} />
			</span>
			<span className={styles.quiet}>
				{[title, account === title ? "" : (account ?? ""), host].filter(Boolean).map(visible).join(" · ")}
			</span>
		</div>
	);
}

function Call({ input }: { readonly input: ConsentInput }) {
	const words = useWords();
	const { account, arguments: given, card, mail } = input;
	return (
		<>
			<Whose input={input} />
			{mail || card ? null : <Subject input={input} />}
			{mail ? <WholeMail account={account} mail={mail} /> : null}
			{!mail && builtIn(input.service) && card?.facts ? (
				<ul className={styles.concerns} data-facts="">
					{card.facts.map((fact) => (
						<li key={fact.en}>{words(fact)}</li>
					))}
				</ul>
			) : null}
			{!mail && Object.keys(given).length > 0 ? (
				<Fields card={card ?? ownCard(input.service, input.tool)} value={given} />
			) : null}
			{!mail && !builtIn(input.service) && card?.facts ? (
				<p className={styles.quiet} data-facts="">
					{card.facts.map(words).join(" · ")}
				</p>
			) : null}
		</>
	);
}

/** The mail or file a call names by its ID, as far as Pi knows it. All of it is others' text. */
function Subject({ input: { about, arguments: given, service } }: { readonly input: ConsentInput }) {
	const { t } = useMessages(messages);
	if (!about) return namedIn(service, given) ? <span className={styles.quiet}>{t("aboutUnknown")}</span> : null;
	const { date, from, title, what } = about;
	const isMail = what === "mail" || what === "thread" || what === "draft";
	return (
		<>
			<dl className={styles.fields} data-about="">
				<div className={styles.long}>
					<dt>{t(`what_${what}`)}</dt>
					<dd className={styles.main}>{visible(title) || t(isMail ? "noSubject" : "untitled")}</dd>
				</div>
				{from ? (
					<div>
						<dt>{t("mailFrom")}</dt>
						<dd>{visible(from)}</dd>
					</div>
				) : null}
				{date ? (
					<div>
						<dt>{t("aboutDate")}</dt>
						<dd>
							<Drawn as="date" text={date} />
						</dd>
					</div>
				) : null}
			</dl>
			<span className={styles.quiet}>{t("aboutFrom")}</span>
		</>
	);
}

function Over({
	input,
	status,
	yes,
}: {
	readonly input: ConsentInput;
	readonly status: Props["status"];
	readonly yes: "send" | "allowOnce" | "allowInChat" | "allowAlways";
}) {
	const { t } = useMessages(messages);
	const words = useWords();
	const { arguments: given, card, service, tool } = input;
	const things = thingsIn(given);
	const [first] = things;
	const names = card ?? ownCard(service, tool);
	// A name for all of it stands alone: what is in it, such as the files of an app, isn't counted.
	const whole = visible(input.about?.title ?? "") || nameOf(given, names, words);
	const one = nameOf(first, names, words);
	// A change in our own services without a name is known by the file it is in, the first of its facts.
	const fact = card && !card.host ? card.facts?.[0] : undefined;
	const place = fact ? visible(words(fact)) : t("details");
	return (
		<Collapsible.Root>
			<Collapsible.Trigger className={styles.overRow}>
				<span className={styles.logo}>
					<Logo host={card?.host ?? input.host} service={service} />
				</span>
				<span className={styles.overWords}>
					{whole || (things.length > 1 && one ? t("andMore", one, things.length - 1) : one || place)}
					{status === "resolved" ? <span className={styles.quiet}>{` · ${t("answered", t(yes))}`}</span> : null}
				</span>
				<ExpandMoreIcon />
			</Collapsible.Trigger>
			<Collapsible.Panel className={styles.overOpen}>
				<Stack align="stretch" gap="small">
					<Call input={input} />
					<Exact call={input} />
				</Stack>
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}

/** Everything that goes out, as plain text. Nothing folds or scrolls away, neither before the answer nor after it. */
function WholeMail({ account, mail }: { readonly account: string | undefined; readonly mail: Mail }) {
	const { t } = useMessages(messages);
	const { attachments, bcc, cc, from, plain, reply, subject, text, to } = mail;
	const rows: readonly (readonly [
		"mailFrom" | "mailTo" | "mailCc" | "mailBcc" | "mailSubject" | "mailFiles",
		readonly string[],
	])[] = [
		...(from === account ? [] : [["mailFrom", [from]] as const]),
		["mailTo", to],
		["mailCc", cc],
		["mailBcc", bcc],
		["mailSubject", subject === "" ? [] : [subject]],
		["mailFiles", attachments],
	];
	const none = rows.filter(([, all]) => all.length === 0).map(([name]) => t(name));
	return (
		<>
			<dl className={styles.fields}>
				{rows
					.filter(([, all]) => all.length > 0)
					.map(([name, all]) => (
						<div key={name}>
							<dt>{t(name)}</dt>
							<dd className={name === "mailSubject" ? styles.main : styles.several}>
								{all.map((one, at) => (
									<span key={`${at} ${one}`}>{one}</span>
								))}
							</dd>
						</div>
					))}
			</dl>
			{none.length > 0 ? <span className={styles.quiet}>{t("mailNone", none.join(", "))}</span> : null}
			{reply ? <span className={styles.quiet}>{t("mailReply")}</span> : null}
			<section aria-label={t("mailText")} className={styles.mailText}>
				{text}
			</section>
			{plain === undefined ? null : (
				<>
					<span className={styles.quiet}>{t("mailPlain")}</span>
					<section aria-label={t("mailPlain")} className={styles.mailText}>
						{plain}
					</section>
				</>
			)}
		</>
	);
}
