// Registering Pi at Microsoft: the person makes an app there once and gives Pi its ID. It has no secret, and lets in
// accounts of any company and private ones.
import { Button, ButtonLink, CopyButton, Input, Stack } from "@earendil-works/elanor-react";
import { ErrorLine, KeyIcon, OpenInNewIcon, RowSheet, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useId, useState } from "react";
import { readClient } from "../client.ts";
import { messages } from "../messages.ts";
import styles from "./styles.module.css";

const REGISTER = "https://entra.microsoft.com";
/** As Microsoft's page calls it, in whatever language. */
const KIND = "Any Entra ID Tenant + Personal Microsoft accounts";
/** Microsoft takes any port there. */
const RETURN = "http://localhost";

export function MicrosoftSetup({
	onClose,
	onReady,
}: {
	readonly onClose: () => void;
	/** Called in the press, with the app's ID. */
	readonly onReady: (id: string) => void;
}) {
	const { t } = useMessages(messages);
	const [id, setId] = useState("");
	const label = useId();
	const client = readClient("microsoft", id);
	const wrong = id.trim().length >= 36 && typeof client === "string";
	return (
		<RowSheet Icon={KeyIcon} line={t("msLine")} onClose={onClose} title={t("msTitle")}>
			{({ close }) => {
				const go = () => {
					if (typeof client === "string") return;
					onReady(client.id);
					close();
				};
				return (
					<Stack align="stretch" gap="large">
						<ol className={styles.steps}>
							<li>
								<span>{t("msOpen")}</span>
								<span className={styles.quiet}>{t("msOpenLine")}</span>
								<ButtonLink hierarchy="secondary" href={REGISTER} rel="noopener noreferrer" target="_blank">
									{t("msOpenLink")} <OpenInNewIcon />
								</ButtonLink>
							</li>
							<li>
								<span>{t("msKind")}</span>
								<strong>{KIND}</strong>
								<span className={styles.quiet}>{t("msKindLine")}</span>
							</li>
							<li>
								<span>{t("msReturn")}</span>
								<span className={styles.quiet}>{t("msReturnLine")}</span>
								<div className={styles.inline}>
									<code>{RETURN}</code>
									<CopyButton aria-label={t("copy")} copiedLabel={t("copied")} value={RETURN} />
								</div>
							</li>
							<li>
								<span id={label}>{t("msId")}</span>
								<span className={styles.quiet}>{t("msIdLine")}</span>
								<Input
									aria-labelledby={label}
									autoComplete="off"
									onChange={(event) => setId(event.currentTarget.value)}
									onKeyDown={(event) => {
										if (event.key === "Enter") go();
									}}
									placeholder={t("msIdLabel")}
									value={id}
								/>
								{wrong ? <ErrorLine text={t("notAnAppId")} /> : null}
							</li>
						</ol>
						<p className={styles.quiet}>{t("msPrivate")}</p>
						<div className={styles.actions}>
							<Button hierarchy="tertiary" onClick={close}>
								{t("cancel")}
							</Button>
							<Button disabled={typeof client === "string"} hierarchy="primary" onClick={go}>
								{t("toProvider", "Microsoft")}
							</Button>
						</div>
					</Stack>
				);
			}}
		</RowSheet>
	);
}
