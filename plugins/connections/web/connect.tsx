// Connecting one account: who may use it comes first, then the service's own sign-in.
import { Button, Checkbox, Input, Radio } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useId, useState } from "react";
import { type Added, hostOf } from "../added.ts";
import type { Connection } from "../contract.ts";
import { messages } from "../messages.ts";
import type { ServiceId } from "../services.ts";
import { Back, Progress, Tile, useServiceWords } from "./parts.tsx";
import { PlaceChoice } from "./place-choice.tsx";
import { type At, atPlace, MINE, type Place } from "./places.ts";
import styles from "./styles.module.css";
import type { Connecting, Wanted } from "./use-connect.ts";

const ANOTHER = "another";

export function ConnectPage({
	added,
	another,
	connecting,
	mine,
	onBack,
	onConnect,
	onSetup,
	places,
	service,
	start,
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
	readonly onConnect: (wanted: Pick<Wanted, "at" | "account" | "another" | "key">) => void;
	readonly onSetup: (at: At) => void;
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
	/** The person's word that the address is in their own network. */
	const [near, setNear] = useState(false);
	const { by, title } = words(service, added);
	const place = chosen ?? open.find(({ workspace }) => workspace === start) ?? open[0];
	const at = !shared ? MINE : place ? atPlace(place, t("pageTitle")) : undefined;
	const busy = connecting.now !== undefined;
	const signIn = added?.signIn ?? "oauth";
	/** A built-in service says whose account it is. For any other only the person knows whether it is there already. */
	const there =
		added && signIn !== "none"
			? (shared ? (place?.connections ?? []) : mine).filter((one) => one.service === service)
			: [];
	const [picked, setPicked] = useState<string | undefined>(another ? ANOTHER : undefined);
	const known = there.some(({ account }) => account === picked) || picked === ANOTHER;
	const which = known ? picked : (there.find(({ standard }) => standard) ?? there[0])?.account;
	const ready = at && (added?.near !== true || near) && (signIn !== "key" || key.trim() !== "");
	const connect = () => {
		if (!at || !ready) return;
		const renewed = there.find(({ account }) => account === which);
		onConnect({
			at,
			...(renewed ? { account: renewed.account } : there.length > 0 ? { another: true } : {}),
			...(signIn === "key" ? { key } : {}),
		});
		setKey("");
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
				<strong>{t("connectTitle", title)}</strong>
				<span className={styles.quiet}>
					{signIn === "oauth"
						? t("connectLine", by)
						: t(signIn === "key" ? "connectKeyLine" : "connectOpenLine", title)}
				</span>
			</div>
			{added ? <Facts added={added} /> : null}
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
			<section className={styles.section}>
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
						line={`${t(service === "gmail" ? "shareChoiceMail" : "shareChoiceOther")} ${t("whoAnswers")}`}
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
			{added ? <p className={styles.quiet}>{t("trustLine")}</p> : null}
			<Progress by={by} connecting={connecting} is={is} onSetup={() => at && onSetup(at)} />
			{busy ? null : (
				<div className={styles.actions}>
					<Button hierarchy="tertiary" onClick={onBack}>
						{t("cancel")}
					</Button>
					<Button disabled={!ready} hierarchy="primary" onClick={connect}>
						{failed ? t("retry") : signIn === "oauth" ? t("toProvider", by) : t("connect")}
					</Button>
				</div>
			)}
		</div>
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
function Facts({ added: { from, pack, title, url } }: { readonly added: Added }) {
	const { t } = useMessages(messages);
	return (
		<dl className={styles.facts}>
			<dt>{t("factName")}</dt>
			<dd>{title}</dd>
			<dt>{t("factServer")}</dt>
			<dd>{hostOf(url) || url}</dd>
			<dt>{t("factFrom")}</dt>
			<dd>{pack ? t("fromPack", pack) : from ? t("fromDirectory", from) : t("fromAddress")}</dd>
		</dl>
	);
}
