// Getting a key from Google: the person makes a client there and gives Pi its file. The file is read here only to say at
// once when it is the wrong one; it goes to Pi's Secrets through the sign-in's own secret question.
import { Button, ButtonLink, Stack } from "@earendil-works/elanor-react";
import { CheckIcon, ErrorLine, KeyIcon, OpenInNewIcon, RowSheet, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useRef, useState } from "react";
import { type ClientProblem, readClient } from "../client.ts";
import { messages } from "../messages.ts";
import { PROVIDER_TITLES, type ProviderId } from "../services.ts";
import styles from "./styles.module.css";

/**
 * Google's Personal mode: one page that turns the services on and makes a client only this account can sign in with. It
 * needs no review, and its sign-ins don't end after a week.
 */
const personal = (address: string) => {
	const url = new URL("https://console.cloud.google.com/auth/overview/personal");
	url.search = new URLSearchParams({
		apis: "ws,wsmcp,tasksmcp",
		clientType: "desktop",
		isAgent: "true",
		authuser: address,
	}).toString();
	return url.href;
};
const APIS =
	"https://console.cloud.google.com/flows/enableapi?apiid=gmail.googleapis.com,gmailmcp.googleapis.com,drive.googleapis.com,drivemcp.googleapis.com";
const NEW_CLIENT = "https://console.cloud.google.com/auth/clients/create";

export function Setup({
	address,
	everyone,
	onClose,
	onKept,
	onReady,
	provider,
}: {
	/** The account the key is for. */
	readonly address: string;
	/** Whether it starts with the key for all accounts. */
	readonly everyone: boolean;
	readonly onClose: () => void;
	/** Signs in with the key Pi has for all accounts, `undefined` where there is none or it isn't a choice. */
	readonly onKept: (() => void) | undefined;
	/** Called in the press, with the file's text, and whether it is for all accounts. */
	readonly onReady: (file: string, everyone: boolean) => void;
	readonly provider: ProviderId;
}) {
	const { t } = useMessages(messages);
	const input = useRef<HTMLInputElement>(null);
	const [all, setAll] = useState(everyone);
	const [file, setFile] = useState<string>();
	const [problem, setProblem] = useState<ClientProblem>();
	const [over, setOver] = useState(false);
	const by = PROVIDER_TITLES[provider];
	const take = (text: string) => {
		const client = readClient(text);
		setProblem(typeof client === "string" ? client : undefined);
		setFile(typeof client === "string" ? undefined : text);
	};
	const read = async (chosen: File | undefined) => {
		if (chosen) take(chosen.size > 20_000 ? "" : await chosen.text());
	};
	const change = (to: boolean) => {
		setAll(to);
		setFile(undefined);
		setProblem(undefined);
	};
	const link = (href: string, label: string) => (
		<a className={styles.link} href={href} rel="noopener noreferrer" target="_blank">
			{label} <OpenInNewIcon />
		</a>
	);
	const other = (label: string, onClick: () => void) => (
		<button className={styles.textButton} onClick={onClick} type="button">
			{label}
		</button>
	);
	return (
		<RowSheet
			Icon={KeyIcon}
			line={all ? t("setupAllLine") : t("setupLine", address)}
			onClose={onClose}
			title={t(all ? "setupAllTitle" : "setupTitle", by)}
		>
			{({ close }) => (
				// A file let go beside the box counts too: the browser would open it instead of this page.
				// biome-ignore lint/a11y/noStaticElementInteractions: choosing the file with a button does the same.
				<div
					onDragLeave={(event) => {
						if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
					}}
					onDragOver={(event) => {
						event.preventDefault();
						setOver(true);
					}}
					onDrop={(event) => {
						event.preventDefault();
						setOver(false);
						void read(event.dataTransfer.files[0]);
					}}
				>
					<Stack align="stretch" gap="large">
						<ol className={styles.steps}>
							{all ? (
								<>
									<li>
										<span>{t("stepApis")}</span>
										{link(APIS, t("stepApisLink"))}
									</li>
									<li>
										<span>{t("stepClient")}</span>
										{link(NEW_CLIENT, t("stepClientLink"))}
									</li>
								</>
							) : (
								<>
									<li>
										<span>{t("stepKey")}</span>
										<span className={styles.quiet}>{t("stepKeyLine", address)}</span>
										<ButtonLink
											hierarchy="secondary"
											href={personal(address)}
											rel="noopener noreferrer"
											target="_blank"
										>
											{t("stepKeyLink")} <OpenInNewIcon />
										</ButtonLink>
									</li>
									<li>
										<span>{t("stepSave")}</span>
										<span className={styles.quiet}>
											{t("stepSaveLine")} <code>client_secret</code>.
										</span>
									</li>
								</>
							)}
							<li>
								<span>{t("stepFile")}</span>
								<input
									accept=".json,application/json"
									aria-label={t("chooseFile")}
									hidden
									onChange={async (event) => {
										const field = event.currentTarget;
										await read(field.files?.[0]);
										// The same file can be chosen again.
										field.value = "";
									}}
									ref={input}
									type="file"
								/>
								{file ? (
									<output className={styles.read}>
										<CheckIcon /> {t("fileRead")}
									</output>
								) : (
									<div className={over ? `${styles.drop} ${styles.over}` : styles.drop}>
										<span>{t("dropFile")}</span>
										<div className={styles.give}>
											<Button hierarchy="secondary" onClick={() => input.current?.click()}>
												{t("chooseFile")}
											</Button>
											{/* Never holds what was pasted: a client file has a secret in it. */}
											<input
												aria-label={t("pasteFile")}
												autoComplete="off"
												className={styles.field}
												onChange={() => {}}
												onPaste={(event) => {
													event.preventDefault();
													take(event.clipboardData.getData("text"));
												}}
												placeholder={t("pasteFile")}
												value=""
											/>
										</div>
									</div>
								)}
								{problem ? <ErrorLine text={t(problem)} /> : null}
							</li>
						</ol>
						{everyone ? null : (
							<div className={styles.inline}>
								{onKept
									? other(t("useKept"), () => {
											onKept();
											close();
										})
									: other(all ? t("forOne", address) : t("forAll"), () => change(!all))}
							</div>
						)}
						<div className={styles.actions}>
							<Button hierarchy="tertiary" onClick={close}>
								{t("cancel")}
							</Button>
							<Button
								disabled={!file}
								hierarchy="primary"
								onClick={() => {
									if (file) onReady(file, all);
									close();
								}}
							>
								{t("toProvider", by)}
							</Button>
						</div>
					</Stack>
				</div>
			)}
		</RowSheet>
	);
}
