// Pi's own question where a rule says ask: what the call does, everything it passes on, and yes or no.
import { Button, Collapsible, Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, ExpandMoreIcon, type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Mail } from "../mail.ts";
import { messages } from "../messages.ts";
import { spoken, visible } from "../pack.ts";
import type { ConsentAnswer, ConsentInput } from "../requests.ts";
import { kindOf, titleOf } from "../services.ts";
import { useWords } from "./drawn.tsx";
import { Exact, Fields, nameOf, thingsIn } from "./given.tsx";
import { Logo } from "./logos.tsx";
import styles from "./styles.module.css";

const isLong = (text: string) => text.length > 600 || text.split("\n").length > 12;

type Props = RequestFormProps<ConsentInput, ConsentAnswer>;

export function ConsentDescription({ input }: Pick<Props, "input">) {
	const { t } = useMessages(messages);
	return input.mail ? t("mailAsk") : t("consentFrom", titleOf(input.service, input.title));
}

export function ConsentForm({ answer, canAnswer, decline, failed, input, pending, status }: Props) {
	const { t } = useMessages(messages);
	const { account, arguments: given, card, line, mail, service, tool } = input;
	const yes = mail ? "send" : "allowOnce";
	const send = () =>
		void answer({
			yes: {
				service,
				tool,
				arguments: given,
				line,
				...(account === undefined ? {} : { account }),
				...(mail ? { mail } : {}),
				...(card ? { card } : {}),
			},
		});
	// Over: one line, and all of it again on a press. A mail stays as it was.
	if (status !== undefined && status !== "open" && !canAnswer && !mail) return <Over input={input} status={status} />;
	return (
		<Stack align="stretch" gap="medium">
			{/* The one yes there is: a no is a decline, which Pi names itself. */}
			{status === "resolved" ? <Text data-chosen="">{t("answered", t(yes))}</Text> : null}
			<Call input={input} />
			{/* A long mail ends far from its recipients: they stand by the buttons again. */}
			{mail && canAnswer && isLong(mail.text) ? (
				<p className={styles.goesTo}>{t("mailGoesTo", [...mail.to, ...mail.cc, ...mail.bcc].join(", "))}</p>
			) : null}
			{failed ? <ErrorLine text={t("answerFailed")} /> : null}
			{canAnswer ? (
				<div className={styles.actions}>
					<Button disabled={pending} hierarchy="secondary" onClick={() => void decline()}>
						{t(mail ? "dontSend" : "deny")}
					</Button>
					<Button hierarchy="primary" onClick={send} pending={pending}>
						{t(yes)}
					</Button>
				</div>
			) : null}
		</Stack>
	);
}

/** What the call does, in words. */
function useHeading({ card, host, mail, service, tool }: ConsentInput): string {
	const { t } = useMessages(messages);
	const words = useWords();
	if (card) return words(card.heading);
	if (host) return visible(spoken(tool));
	const what = kindOf(service, tool) === "draft" ? "doDraft" : service === "gmail" ? "doRead" : "doReadFiles";
	return t(mail ? "doSend" : what);
}

function Call({ input }: { readonly input: ConsentInput }) {
	const { t } = useMessages(messages);
	const { account, arguments: given, card, mail, service, tool } = input;
	const host = card?.host ?? input.host ?? "";
	const heading = useHeading(input);
	return (
		<div className={styles.asks}>
			<span className={styles.logo}>
				<Logo host={host} service={service} />
			</span>
			<Stack align="stretch" gap="small">
				<strong className={styles.does}>{heading}</strong>
				{account ? <span className={styles.quiet}>{t("withAccount", account)}</span> : null}
				{host ? <span className={`${styles.quiet} ${styles.at}`}>{host}</span> : null}
				{mail ? (
					<WholeMail mail={mail} />
				) : (
					<>
						{Object.keys(given).length > 0 ? <Fields card={card} value={given} /> : null}
						<Exact args={given} host={host} tool={tool} />
					</>
				)}
			</Stack>
		</div>
	);
}

function Over({ input, status }: { readonly input: ConsentInput; readonly status: Props["status"] }) {
	const { t } = useMessages(messages);
	const { arguments: given, card, host, service } = input;
	const heading = useHeading(input);
	const things = thingsIn(given);
	const [first] = things;
	const about = nameOf(given, card) || nameOf(first, card);
	return (
		<Collapsible.Root>
			<Collapsible.Trigger className={styles.overRow}>
				<span className={styles.logo}>
					<Logo host={card?.host ?? host} service={service} />
				</span>
				<span className={styles.words}>
					<span>{heading}</span>
					<span className={styles.quiet}>
						{[
							about && things.length > 1 ? t("andMore", about, things.length - 1) : about,
							status === "resolved" ? t("answered", t("allowOnce")) : "",
						]
							.filter(Boolean)
							.join(" · ")}
					</span>
				</span>
				<ExpandMoreIcon />
			</Collapsible.Trigger>
			<Collapsible.Panel className={styles.overOpen}>
				<Call input={input} />
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}

/** Everything that goes out, as plain text. Nothing folds or scrolls away, neither before the answer nor after it. */
function WholeMail({ mail }: { readonly mail: Mail }) {
	const { t } = useMessages(messages);
	const { attachments, bcc, cc, from, plain, reply, subject, text, to } = mail;
	const list = (all: readonly string[]) =>
		all.length === 0 ? (
			<span className={styles.none}>{t("mailNone")}</span>
		) : (
			all.map((one, at) => <div key={`${at} ${one}`}>{one}</div>)
		);
	return (
		<>
			<dl className={styles.mail}>
				<dt>{t("mailFrom")}</dt>
				<dd>{from}</dd>
				<dt>{t("mailTo")}</dt>
				<dd>{list(to)}</dd>
				<dt>{t("mailCc")}</dt>
				<dd>{list(cc)}</dd>
				<dt>{t("mailBcc")}</dt>
				<dd>{list(bcc)}</dd>
				<dt>{t("mailSubject")}</dt>
				<dd>{list(subject === "" ? [] : [subject])}</dd>
				<dt>{t("mailFiles")}</dt>
				<dd>{list(attachments)}</dd>
			</dl>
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
