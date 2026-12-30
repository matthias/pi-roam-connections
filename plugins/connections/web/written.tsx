// On the first page: the connectors an agent wrote and this person added, and for Pi's Admins the switch that lets agents
// suggest any.
import { Button, Notice, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import {
	ConfirmSheet,
	ErrorLine,
	PublicIcon,
	RowList,
	RowSheet,
	SwitchRow,
	useAction,
	useHeld,
	useMessages,
	useWatch,
} from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { PackService } from "../added.ts";
import type { WrittenConnector } from "../connector.ts";
import { Mine, type PersonalId, PersonalKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { visible } from "../pack.ts";
import { Tile, Titled } from "./parts.tsx";
import { ReviewShown } from "./review.tsx";
import styles from "./styles.module.css";

export function WrittenConnectors({
	onPack,
	services,
}: {
	readonly onPack: (one: PackService) => void;
	readonly services: readonly PackService[];
}) {
	const mine = useHeld(Mine, {}, ["written"]);
	const { t } = useMessages(messages);
	if (mine.kind !== "ready" || mine.held.data.written.length === 0) return null;
	const { written } = mine.held.data;
	return (
		<Titled quiet={t("writtenLine")} title={t("writtenTitle")}>
			<ul className={styles.box}>
				{written.map((one) => (
					<Row
						key={one.name}
						one={one}
						onConnect={onPack}
						remove={mine.held.plain}
						service={services.find(({ pack }) => pack === one.name)}
					/>
				))}
			</ul>
		</Titled>
	);
}

function Row({
	onConnect,
	one: { files, name, review, used },
	remove,
	service,
}: {
	readonly onConnect: (one: PackService) => void;
	readonly one: WrittenConnector;
	readonly remove: { removeConnector(args: { name: string }, ctx: never): Promise<unknown> };
	readonly service: PackService | undefined;
}) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState<"see" | "remove">();
	const title = visible(review.title);
	return (
		<li className={styles.item}>
			<div className={styles.row}>
				<Tile name={title} service="" url={review.server ? `https://${review.server}` : ""} />
				<span className={styles.words}>
					<span>{title}</span>
					<span className={styles.quiet}>{review.server || t("ownAddressLine")}</span>
				</span>
				<Button aria-label={`${t("writtenSee")}: ${title}`} hierarchy="tertiary" onClick={() => setOpen("see")}>
					{t("writtenSee")}
				</Button>
				{used || !service ? null : (
					<Button aria-label={t("connectName", title)} hierarchy="secondary" onClick={() => onConnect(service)}>
						{t("connect")}
					</Button>
				)}
			</div>
			{open === "see" ? (
				<RowSheet Icon={PublicIcon} line={t("fromAgent")} onClose={() => setOpen(undefined)} title={title}>
					{() => (
						<div className={styles.section}>
							<ReviewShown files={files} review={review} />
							{used ? (
								<p className={styles.quiet}>{t("writtenUsed")}</p>
							) : (
								<div className={styles.actions}>
									<Button hierarchy="secondary" onClick={() => setOpen("remove")}>
										{t("writtenRemove")}
									</Button>
								</div>
							)}
						</div>
					)}
				</RowSheet>
			) : null}
			{open === "remove" ? (
				<ConfirmSheet
					act={t("writtenRemove")}
					onClose={() => setOpen(undefined)}
					onConfirm={async (ctx) => void (await remove.removeConnector({ name }, ctx as never))}
					text={t("writtenRemoveText")}
					title={t("removeTitle", title)}
				/>
			) : null}
		</li>
	);
}

/** Whether agents may suggest any. Nothing for whoever isn't an Admin of Pi. */
export function SuggestSwitch() {
	const mine = useHeld(Mine, {}, ["thing"]);
	const thing = mine.kind === "ready" ? mine.held.data.thing : "";
	return thing ? <Switch thing={thing} /> : null;
}

/** Says that agents may not suggest any, with the switch for an Admin and whom to ask for everyone else. */
export function SuggestingOff() {
	const mine = useHeld(Mine, {}, ["thing"]);
	const thing = mine.kind === "ready" ? mine.held.data.thing : "";
	return thing ? <Off thing={thing} /> : null;
}

function Off({ thing }: { readonly thing: PersonalId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(PersonalKind.contract, { workspace: PI_WORKSPACE, thing }, []);
	if (hold.kind === "loading") return null;
	const admin = hold.kind === "ready" && hold.held.can.manage !== undefined;
	return (
		<>
			<Notice.Root live={false} semantic="warning">
				<Notice.Icon />
				<Notice.Title>
					{t("ownAgentOff")}
					<Text>{t(admin ? "ownAgentOffAdmin" : "ownAgentOffAsk")}</Text>
				</Notice.Title>
			</Notice.Root>
			{admin ? <Switch thing={thing} /> : null}
		</>
	);
}

function Switch({ thing }: { readonly thing: PersonalId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(PersonalKind.contract, { workspace: PI_WORKSPACE, thing }, []);
	const manage = hold.kind === "ready" ? hold.held.can.manage : undefined;
	const on = useWatch(manage?.suggesting);
	const action = useAction(manage);
	if (!manage || on === undefined) return null;
	return (
		<div>
			<RowList>
				<SwitchRow
					checked={on}
					description={t("suggestLine")}
					disabled={action.pending}
					label={t("suggestTitle")}
					onChange={(next) => action.run((ctx) => manage.setSuggesting({ on: next }, ctx))}
				/>
			</RowList>
			{action.error ? <ErrorLine text={action.error} /> : null}
		</div>
	);
}
