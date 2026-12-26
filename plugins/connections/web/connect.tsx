// Connecting one account: who may use it comes first, then the service's own sign-in.
import { Button, Input, Radio } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useId, useState } from "react";
import { type Added, hostOf } from "../added.ts";
import { messages } from "../messages.ts";
import type { ServiceId } from "../services.ts";
import { Back, Progress, Tile, useServiceWords } from "./parts.tsx";
import { PlaceChoice } from "./place-choice.tsx";
import { type At, atPlace, MINE, type Place } from "./places.ts";
import styles from "./styles.module.css";
import type { Connecting } from "./use-connect.ts";

export function ConnectPage({
	added,
	connecting,
	onBack,
	onConnect,
	onSetup,
	places,
	service,
	start,
}: {
	/** What Pi found out about a service that isn't built in. */
	readonly added: Added | undefined;
	readonly connecting: Connecting;
	readonly onBack: () => void;
	/** In the press itself: the service's page opens with it. */
	readonly onConnect: (at: At, key: string | undefined) => void;
	readonly onSetup: (at: At) => void;
	readonly places: readonly Place[] | undefined;
	readonly service: ServiceId;
	/** The place whose settings this is in: the first one offered. */
	readonly start: string | undefined;
}) {
	const { t } = useMessages(messages);
	const words = useServiceWords();
	const heading = useId();
	const open = (places ?? []).filter(({ mayShare }) => mayShare);
	const [shared, setShared] = useState(false);
	const [chosen, setChosen] = useState<Place>();
	const [key, setKey] = useState("");
	const { by, title } = words(service, added);
	const place = chosen ?? open.find(({ workspace }) => workspace === start) ?? open[0];
	const at = !shared ? MINE : place ? atPlace(place, t("pageTitle")) : undefined;
	const busy = connecting.now !== undefined;
	const signIn = added?.signIn ?? "oauth";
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
			{signIn === "key" ? (
				<div className={styles.section}>
					<Input
						aria-label={t("keyLabel")}
						autoComplete="off"
						onChange={(event) => setKey(event.currentTarget.value)}
						placeholder={t("keyLabel")}
						type="password"
						value={key}
					/>
					<p className={styles.quiet}>{t("keyLine", added?.header.name ?? "")}</p>
				</div>
			) : null}
			{added ? <p className={styles.quiet}>{t("trustLine")}</p> : null}
			<Progress
				by={by}
				connecting={connecting}
				is={(wanted) => wanted.service === service && wanted.account === undefined}
				onSetup={() => at && onSetup(at)}
			/>
			{busy ? null : (
				<div className={styles.actions}>
					<Button hierarchy="tertiary" onClick={onBack}>
						{t("cancel")}
					</Button>
					<Button
						disabled={!at || (signIn === "key" && key.trim() === "")}
						hierarchy="primary"
						onClick={() => {
							if (!at) return;
							onConnect(at, signIn === "key" ? key : undefined);
							setKey("");
						}}
					>
						{signIn === "oauth" ? t("toProvider", by) : t("connect")}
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
function Facts({ added: { from, title, url } }: { readonly added: Added }) {
	const { t } = useMessages(messages);
	return (
		<dl className={styles.facts}>
			<dt>{t("factName")}</dt>
			<dd>{title}</dd>
			<dt>{t("factServer")}</dt>
			<dd>{hostOf(url) || url}</dd>
			<dt>{t("factFrom")}</dt>
			<dd>{from ? t("fromDirectory", from) : t("fromAddress")}</dd>
		</dl>
	);
}
