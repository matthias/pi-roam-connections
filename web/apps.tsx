// The apps behind an account at a service such as Executor: whose account each uses there, and what agents may do with it.
import { Button, Collapsible, Notice, Text } from "@earendil-works/elanor-react";
import { ErrorLine, ExpandMoreIcon, OpenInNewIcon, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { AppBehind, Connection, ServiceTool } from "../contract.ts";
import { messages } from "../messages.ts";
import { appLogo, fileOf } from "./logos.tsx";
import { Tile } from "./parts.tsx";
import type { Manage } from "./places.ts";
import styles from "./styles.module.css";

export function AppsBehind({
	apps: { all, page, state },
	asks,
	by,
	manage,
	onRefresh,
	rules,
	tools,
}: {
	readonly apps: NonNullable<Connection["apps"]>;
	/** Whether Pi may ask there: it does so through a tool that a person can set to Never. */
	readonly asks: boolean;
	/** The service they are at. */
	readonly by: string;
	readonly manage: Manage | undefined;
	readonly onRefresh: (ctx: Parameters<Manage["reconnect"]>[1]) => Promise<unknown>;
	/** The rules for some of the tools. */
	readonly rules: (some: readonly ServiceTool[]) => ReactNode;
	readonly tools: readonly ServiceTool[];
}) {
	const { t } = useMessages(messages);
	const action = useAction(manage);
	const own = new Set(all.flatMap((app) => app.tools));
	const general = tools.filter(({ name }) => !own.has(name));
	const unread = state === "unread" && (all.length === 0 || asks);
	return (
		<>
			<div className={styles.behind}>
				<strong>{t("appsTitle", by)}</strong>
				{manage ? (
					<Button disabled={action.pending} hierarchy="tertiary" onClick={() => void action.run(onRefresh)}>
						{t("appsRefresh")}
					</Button>
				) : null}
				{page ? (
					<a className={styles.link} href={page} rel="noopener noreferrer" target="_blank">
						{t("appsManage", by)} <OpenInNewIcon />
					</a>
				) : null}
			</div>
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
						<App app={app} by={by} key={app.id}>
							{app.tools.length > 0 ? rules(tools.filter(({ name }) => app.tools.includes(name))) : null}
						</App>
					))}
				</ul>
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
	app: { accounts, host, id, title, tools },
	by,
	children,
}: {
	readonly app: AppBehind;
	readonly by: string;
	/** Its rules, nothing for one without tools of its own. */
	readonly children: ReactNode;
}) {
	const { t } = useMessages(messages);
	const names = accounts?.map(({ name }) => name).filter(Boolean) ?? [];
	const again = accounts?.some((one) => one.again) === true;
	const logo = fileOf(host) ? { service: "added-behind", host } : appLogo(id);
	const head = (
		<>
			<Tile name={title} service={logo.service} url={logo.host ? `https://${logo.host}/` : ""} />
			<span className={styles.words}>
				<span>{title}</span>
				{names.length > 0 ? <span className={styles.quiet}>{names.join(", ")}</span> : null}
				{again ? <span className={styles.warning}>{t("appAgain", by)}</span> : null}
			</span>
			<span className={styles.count}>{tools.length > 0 ? t("toolCount", tools.length) : t("appGeneral")}</span>
		</>
	);
	if (!children)
		return (
			<li className={styles.item}>
				<div className={styles.row}>{head}</div>
			</li>
		);
	return (
		<Collapsible.Root className={styles.item} render={<li />}>
			<Collapsible.Trigger className={styles.row}>
				{head}
				<ExpandMoreIcon />
			</Collapsible.Trigger>
			<Collapsible.Panel>
				<div className={styles.rules}>{children}</div>
			</Collapsible.Panel>
		</Collapsible.Root>
	);
}
