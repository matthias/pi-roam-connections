// The apps behind an account at a service such as Executor: whose account each uses there, and what agents may do with it.
import { Button, Collapsible, Notice, Text } from "@earendil-works/elanor-react";
import { ErrorLine, ExpandMoreIcon, OpenInNewIcon, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { AppBehind, Connection, ServiceTool } from "../contract.ts";
import { isFlowTool } from "../flows.ts";
import { messages } from "../messages.ts";
import { AddAppSheet, AppActions, AppSignIn, AppWords, useTheirs } from "./app-parts.tsx";
import { FlowForm, PageForm } from "./build.tsx";
import { DeleteApp, FlowsOf, useFlow } from "./flows.tsx";
import type { Manage } from "./places.ts";
import styles from "./styles.module.css";

export function AppsBehind({
	apps: { all, page, state },
	manage,
	one,
	rules,
	tools,
}: {
	readonly apps: NonNullable<Connection["apps"]>;
	readonly manage: Manage | undefined;
	/** The account they are behind. */
	readonly one: Connection;
	/** The rules for some of the tools. */
	readonly rules: (some: readonly ServiceTool[]) => ReactNode;
	readonly tools: readonly ServiceTool[];
}) {
	const { t } = useMessages(messages);
	const action = useAction(manage);
	const theirs = useTheirs();
	const [adding, setAdding] = useState(false);
	const [writing, setWriting] = useState<"page" | "flow">();
	const { account } = one;
	const by = one.added?.title ?? "";
	const changes = theirs(one) && state === "read" ? manage : undefined;
	const own = new Set(all.flatMap((app) => app.tools));
	const rest = tools.filter(({ name }) => !own.has(name));
	const flows = rest.filter(({ name }) => isFlowTool(name));
	const general = rest.filter(({ name }) => !isFlowTool(name));
	const unread = state === "unread" && (all.length === 0 || one.toolRules.call?.rule !== "never");
	return (
		<>
			<div className={styles.behind}>
				<strong>{t("appsTitle", by)}</strong>
				{manage ? (
					<Button
						hierarchy="tertiary"
						onClick={() => void action.run((ctx) => manage.refreshApps({ account }, ctx))}
						pending={action.pending}
					>
						{t("appsRefresh")}
					</Button>
				) : null}
				{changes ? (
					<Button hierarchy="secondary" onClick={() => setAdding(true)}>
						{t("appAdd")}
					</Button>
				) : null}
				{page ? (
					<a className={styles.link} href={page} rel="noopener noreferrer" target="_blank">
						{t("appsManage", by)} <OpenInNewIcon />
					</a>
				) : null}
			</div>
			{adding && changes ? <AddAppSheet manage={changes} onClose={() => setAdding(false)} one={one} /> : null}
			{action.error ? <ErrorLine text={action.error} /> : null}
			{unread ? (
				<Notice.Root live={false} semantic="warning">
					<Notice.Icon />
					<Notice.Title>
						{t(all.length === 0 ? "appsUnread" : "appsUnreadAccounts", by)}
						<Text>{t("appsUnreadHelp", by)}</Text>
					</Notice.Title>
				</Notice.Root>
			) : null}
			{all.length === 0 && state !== "unread" ? (
				<p className={styles.quiet}>{t(state === "read" ? "appsNone" : "appsReading")}</p>
			) : null}
			{all.length > 0 && own.size === 0 ? <p className={styles.quiet}>{t("appsOnlyGeneral", by)}</p> : null}
			{all.length > 0 ? (
				<ul aria-label={t("appsTitle", by)} className={styles.box}>
					{all.map((app) => (
						<App
							account={account}
							app={app}
							by={by}
							key={app.id}
							look={state === "read" ? manage : undefined}
							manage={changes}
						>
							{app.tools.length > 0 ? (
								rules(tools.filter(({ name }) => app.tools.includes(name)))
							) : own.size > 0 ? (
								<p className={styles.quiet}>
									{t(one.toolRules.call?.rule === "never" ? "appGeneralNever" : "appGeneral")}
								</p>
							) : null}
						</App>
					))}
				</ul>
			) : null}
			{flows.length > 0 ? (
				<section aria-label={t("flowsOwn")} className={styles.section}>
					<div className={styles.behind}>
						<strong>{t("flowsOwn")}</strong>
						{/* Agents use a person's own account in a chat of their own. */}
						{changes && one.owner !== "" && !writing ? (
							<>
								<Button hierarchy="secondary" onClick={() => setWriting("page")}>
									{t("pageNew")}
								</Button>
								<Button hierarchy="secondary" onClick={() => setWriting("flow")}>
									{t("flowNew")}
								</Button>
							</>
						) : null}
					</div>
					{writing === "page" ? <PageForm onClose={() => setWriting(undefined)} /> : null}
					{writing === "flow" ? <FlowForm onClose={() => setWriting(undefined)} /> : null}
					<p className={styles.quiet}>{t("flowsRulesLine", by)}</p>
					{rules(flows)}
				</section>
			) : null}
			{general.length > 0 ? (
				<section aria-label={t("appsGeneral")} className={styles.section}>
					<strong>{t("appsGeneral")}</strong>
					<p className={styles.quiet}>{t("appsGeneralLine", by)}</p>
					{rules(general)}
				</section>
			) : null}
		</>
	);
}

function App({
	account,
	app,
	by,
	children,
	look,
	manage,
}: {
	readonly account: Connection["account"];
	readonly app: AppBehind;
	readonly by: string;
	/** Its rules, nothing for one without tools of its own. */
	readonly children: ReactNode;
	/** For whoever may see what runs there. */
	readonly look: Manage | undefined;
	/** `undefined` for someone who can't change the apps there. */
	readonly manage: Manage | undefined;
}) {
	const { t } = useMessages(messages);
	const { tools } = app;
	return (
		<Collapsible.Root className={styles.item} render={<li />}>
			<Collapsible.Trigger className={styles.row}>
				<AppWords app={app} by={by} />
				<span className={styles.count}>{tools.length > 0 ? t("toolCount", tools.length) : ""}</span>
				<ExpandMoreIcon />
			</Collapsible.Trigger>
			{manage ? <AppSignIn account={account} app={app} by={by} manage={manage} /> : null}
			<Collapsible.Panel>
				<div className={styles.rules}>
					<Inside account={account} app={app} changes={manage !== undefined} manage={look}>
						{children}
					</Inside>
				</div>
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}

/** More of them stand on its own page. */
const FEW = 3;
function Inside({
	account,
	app,
	changes,
	children,
	manage,
}: {
	readonly account: Connection["account"];
	readonly app: AppBehind;
	readonly changes: boolean;
	readonly children: ReactNode;
	readonly manage: Manage | undefined;
}) {
	const at = { account, app };
	const seen = useFlow({ ...at, manage });
	return (
		<>
			<AppActions app={app} />
			{manage ? <FlowsOf {...at} flat={FEW} changes={changes} manage={manage} seen={seen} /> : null}
			{children}
			{manage && changes ? <DeleteApp {...at} manage={manage} seen={seen} /> : null}
		</>
	);
}
