// Pi's own question where a rule says ask: what goes to the service, whole, and yes or no.
import { Button, Stack, Text } from "@earendil-works/elanor-react";
import { ErrorLine, type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { Mail } from "../mail.ts";
import { messages } from "../messages.ts";
import type { ConsentAnswer, ConsentInput } from "../requests.ts";
import { kindOf, titleOf } from "../services.ts";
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
	const { account, arguments: given, host, line, mail, service, tool } = input;
	const yes = mail ? "send" : "allowOnce";
	const what = kindOf(service, tool) === "draft" ? "doDraft" : service === "gmail" ? "doRead" : "doReadFiles";
	return (
		<Stack align="stretch" gap="medium">
			{/* The one yes there is: a no is a decline, which Pi names itself. */}
			{status === "resolved" ? <Text data-chosen="">{t("answered", t(yes))}</Text> : null}
			<div className={styles.asks}>
				<span className={styles.logo}>
					<Logo host={host} service={service} />
				</span>
				<Stack align="stretch" gap="small">
					<Text>{host ? tool : t(mail ? "doSend" : what)}</Text>
					{account ? <span className={styles.quiet}>{t("withAccount", account)}</span> : null}
					{host ? <span className={styles.quiet}>{host}</span> : null}
					{/* The agent's own words, as plain text. */}
					{mail ? (
						<WholeMail mail={mail} />
					) : (
						<dl className={styles.given}>
							{Object.entries(given).map(([name, value]) => (
								<div key={name}>
									<dt>{name}</dt>
									<dd>{typeof value === "string" ? value : JSON.stringify(value, null, 1)}</dd>
								</div>
							))}
						</dl>
					)}
				</Stack>
			</div>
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
					<Button
						hierarchy="primary"
						onClick={() =>
							void answer({
								yes: {
									service,
									tool,
									arguments: given,
									line,
									...(account === undefined ? {} : { account }),
									...(mail ? { mail } : {}),
								},
							})
						}
						pending={pending}
					>
						{t(yes)}
					</Button>
				</div>
			) : null}
		</Stack>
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
