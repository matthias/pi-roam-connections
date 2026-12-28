// A connector an agent wrote, as a person decides on it: where calls and sign-ins go, everything it can do, and the whole
// text agents would read. Its words are an agent's, so what Pi would really send stands beside them.
import { Button, Collapsible, Notice, Stack, Text } from "@earendil-works/elanor-react";
import {
	CodeText,
	ErrorLine,
	ExpandMoreIcon,
	type RequestFormProps,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import type { ConnectorAnswer, ConnectorFiles, ConnectorInput, Review, ReviewAction } from "../connector.ts";
import { messages } from "../messages.ts";
import { visible } from "../pack.ts";
import { Drawn } from "./drawn.tsx";
import { openMine } from "./settings.tsx";
import styles from "./styles.module.css";

const SIGN_IN = {
	none: "connectorNone",
	key: "connectorKey",
	app: "connectorApp",
	service: "connectorService",
} as const satisfies Record<Review["signIn"], string>;
const HOSTS = {
	authorize: "connectorAuthorize",
	token: "connectorToken",
	console: "connectorConsole",
	links: "connectorLinks",
} as const satisfies Record<Review["hosts"][number]["what"], string>;

type Props = RequestFormProps<ConnectorInput, ConnectorAnswer>;

export function ConnectorDescription({ input }: Pick<Props, "input">) {
	const { t } = useMessages(messages);
	const { change, title } = input.review;
	return t(change ? "connectorAskChange" : "connectorAsk", visible(title));
}

export function ConnectorForm({ answer, canAnswer, decline, failed, input, pending, status }: Props) {
	const { t } = useMessages(messages);
	const { files, line, review } = input;
	const yes = t(review.change ? "connectorChange" : "connectorAdd");
	return (
		<Stack align="stretch" gap="small">
			{status === "resolved" ? <Text data-chosen="">{t("answered", yes)}</Text> : null}
			{canAnswer || status !== "resolved" ? (
				<>
					<p className={styles.goesTo}>{t("connectorWarn")}</p>
					<ReviewShown files={files} review={review} />
				</>
			) : (
				<Collapsible.Root>
					<Collapsible.Trigger className={styles.advanced}>
						{t("writtenSee")} <ExpandMoreIcon />
					</Collapsible.Trigger>
					<Collapsible.Panel>
						<Stack align="stretch" gap="small">
							<ReviewShown files={files} review={review} />
						</Stack>
					</Collapsible.Panel>
				</Collapsible.Root>
			)}
			{failed ? <ErrorLine text={t("answerFailed")} /> : null}
			{canAnswer ? (
				<>
					<p className={styles.quiet}>{t("connectorOnlyYou")}</p>
					<div className={styles.actions}>
						<Button disabled={pending} hierarchy="secondary" onClick={() => void decline()}>
							{t(review.change ? "connectorKeep" : "connectorDont")}
						</Button>
						<Button
							hierarchy="primary"
							onClick={() => void answer({ yes: { line, files, review } })}
							pending={pending}
						>
							{yes}
						</Button>
					</div>
				</>
			) : null}
		</Stack>
	);
}

/** All of it. Only the files themselves are a press away: everything in them that counts stands here. */
export function ReviewShown({ files, review }: { readonly files: ConnectorFiles; readonly review: Review }) {
	const { t } = useMessages(messages);
	const { about, changes, gone, headers, hosts, listed, never, reads, scopes, sends, server, signIn, skills } = review;
	const fact = (label: string, value: ReactNode) => (
		<>
			<dt>{label}</dt>
			<dd>{value}</dd>
		</>
	);
	return (
		<>
			<p className={styles.goesTo}>{visible(about)}</p>
			<dl className={styles.facts}>
				{fact(t("connectorServer"), server ? <strong>{visible(server)}</strong> : t("connectorOwnAddress"))}
				{fact(t("connectorHow"), t(SIGN_IN[signIn]))}
				{hosts.map(({ host, what }) => (
					<FactRow key={`${what} ${host}`} label={t(HOSTS[what])}>
						<strong>{visible(host)}</strong>
					</FactRow>
				))}
				{scopes.length > 0 ? fact(t("connectorScopes"), visible(scopes.join(", "))) : null}
				{headers.length > 0 ? fact(t("connectorHeaders"), visible(headers.join(", "))) : null}
			</dl>
			{listed ? <p className={styles.goesTo}>{t("connectorListed")}</p> : null}
			<Actions all={reads} title={t("connectorReads")} />
			<Actions all={changes} title={t("connectorChanges")} />
			<Actions all={sends} title={t("connectorSends")} />
			<Actions all={never} title={t("connectorNever")} />
			{gone.length > 0 ? (
				<p className={styles.goesTo}>{`${t("connectorGone")}: ${visible(gone.join(", "))}`}</p>
			) : null}
			{skills.map(({ name, text }) => (
				<section aria-label={t("connectorSkill", name)} className={styles.section} key={name}>
					<strong>{t("connectorSkill", visible(name))}</strong>
					<Drawn as="text" text={text} />
				</section>
			))}
			<Collapsible.Root>
				<Collapsible.Trigger className={styles.advanced}>
					{t("connectorFiles")} <ExpandMoreIcon />
				</Collapsible.Trigger>
				<Collapsible.Panel>
					{Object.entries(files).map(([path, text]) => (
						<section aria-label={path} key={path}>
							<p className={styles.quiet}>{visible(path)}</p>
							<pre className={styles.exact}>
								<CodeText code={visible(text)} language={path.endsWith(".json") ? "json" : "markdown"} />
							</pre>
						</section>
					))}
				</Collapsible.Panel>
			</Collapsible.Root>
		</>
	);
}

function FactRow({ children, label }: { readonly children: ReactNode; readonly label: string }) {
	return (
		<>
			<dt>{label}</dt>
			<dd>{children}</dd>
		</>
	);
}

function Actions({ all, title }: { readonly all: readonly ReviewAction[]; readonly title: string }) {
	const { t } = useMessages(messages);
	if (all.length === 0) return null;
	return (
		<section aria-label={title} className={styles.section}>
			<strong>{title}</strong>
			<ul className={styles.does}>
				{all.map(({ how, name, news, title }) => (
					<li key={name}>
						<span>
							{visible(title)}{" "}
							{news ? (
								<span className={styles.tag}>{t(news === "new" ? "connectorNew" : "connectorChanged")}</span>
							) : null}
						</span>
						<code>{visible(how)}</code>
					</li>
				))}
			</ul>
		</section>
	);
}

/** In the chat, once it is added: the way to connect an account. */
export function ConnectorEntry({ entry }: EntryRendererProps<{ readonly title: string; readonly change: boolean }>) {
	const { t } = useMessages(messages);
	const { change, title } = entry.data;
	return (
		<Notice.Root live={false} semantic="information">
			<Notice.Icon />
			<Notice.Title>
				{t(change ? "connectorUpdated" : "connectorAdded", visible(title))}
				<Text>{t(change ? "connectorUpdatedText" : "connectorAddedText")}</Text>
			</Notice.Title>
			<Notice.Actions>
				<Notice.Action onClick={() => openMine()}>{t("connectorOpen")}</Notice.Action>
			</Notice.Actions>
		</Notice.Root>
	);
}
