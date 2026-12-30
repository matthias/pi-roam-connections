// A service nobody offers here: from the address of its MCP server, or as a connector the person's agent writes.
import { Button, CopyButton, Input, TextArea } from "@earendil-works/elanor-react";
import { EditSquareIcon, ErrorLine, PublicIcon, RowSheet, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import { Mine } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Look } from "./add.tsx";
import { Titled } from "./parts.tsx";
import styles from "./styles.module.css";
import { SuggestSwitch } from "./written.tsx";

/** The two ways to add one's own, each with a sheet of its own. */
export function AddYourOwn({ looking }: { readonly looking: Look }) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState<"server" | "agent">();
	const close = () => setOpen(undefined);
	return (
		<Titled quiet={t("ownQuiet")} title={t("ownTitle")}>
			<ul className={styles.two}>
				<Way
					icon={<PublicIcon />}
					line={t("ownServerLine")}
					onOpen={() => setOpen("server")}
					title={t("ownServer")}
				/>
				<Way
					icon={<EditSquareIcon />}
					line={t("ownAgentLine")}
					onOpen={() => setOpen("agent")}
					title={t("ownAgent")}
				/>
			</ul>
			{open === "server" ? <ServerSheet looking={looking} onClose={close} /> : null}
			{open === "agent" ? <AgentSheet onClose={close} /> : null}
		</Titled>
	);
}

function Way({
	icon,
	line,
	onOpen,
	title,
}: {
	readonly icon: ReactNode;
	readonly line: string;
	readonly onOpen: () => void;
	readonly title: string;
}) {
	const { t } = useMessages(messages);
	return (
		<li className={styles.offered}>
			<span aria-hidden="true" className={styles.tile}>
				{icon}
			</span>
			<span className={styles.words}>
				<span>{title}</span>
				<span className={styles.quiet}>{line}</span>
			</span>
			<Button aria-label={title} hierarchy="secondary" onClick={onOpen}>
				{t("ownStart")}
			</Button>
		</li>
	);
}

/** Asks the server at an address what signing in takes. What it finds opens as a page of its own. */
function ServerSheet({ looking, onClose }: { readonly looking: Look; readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const addressId = useId();
	const nameId = useId();
	const [address, setAddress] = useState("");
	const [name, setName] = useState("");
	const at = address.trim();
	const pending = at !== "" && looking.at === at;
	return (
		<RowSheet Icon={PublicIcon} line={t("ownServerLine")} onClose={onClose} title={t("ownServer")}>
			{({ close }) => (
				<form
					className={styles.section}
					onSubmit={(event) => {
						event.preventDefault();
						if (at !== "" && !pending) void looking.look(at, { name: name.trim() });
					}}
				>
					<div className={styles.labelled}>
						<label htmlFor={addressId}>{t("addressLabel")}</label>
						<Input
							id={addressId}
							autoComplete="off"
							autoFocus
							inputMode="url"
							onChange={(event) => setAddress(event.currentTarget.value)}
							placeholder="https://mcp.example.com/mcp"
							spellCheck={false}
							value={address}
						/>
					</div>
					<div className={styles.labelled}>
						<label htmlFor={nameId}>{t("ownName")}</label>
						<Input
							id={nameId}
							autoComplete="off"
							maxLength={80}
							onChange={(event) => setName(event.currentTarget.value)}
							value={name}
						/>
					</div>
					<p className={styles.quiet}>{t("ownServerNote")}</p>
					{at !== "" && looking.failed?.at === at ? <ErrorLine text={t(looking.failed.why)} /> : null}
					<div className={styles.actions}>
						<Button hierarchy="tertiary" onClick={close}>
							{t("cancel")}
						</Button>
						<Button disabled={at === ""} hierarchy="primary" pending={pending} type="submit">
							{t("pasteSend")}
						</Button>
					</div>
				</form>
			)}
		</RowSheet>
	);
}

/** Puts the person's wish into words an agent can start with. The connector it writes comes back as a question. */
function AgentSheet({ onClose }: { readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const mine = useHeld(Mine, {}, ["suggesting"]);
	const wishId = useId();
	const [wish, setWish] = useState("");
	const on = mine.kind === "ready" ? mine.held.data.suggesting : undefined;
	const wanted = wish.trim();
	const prompt = t("ownPrompt", wanted);
	return (
		<RowSheet Icon={EditSquareIcon} line={t("ownAgentLine")} onClose={onClose} title={t("ownAgent")}>
			{({ close }) => (
				<div className={styles.section}>
					{on === false ? (
						<>
							<p>{t("ownAgentOff")}</p>
							<SuggestSwitch />
						</>
					) : null}
					{on ? (
						<>
							<div className={styles.labelled}>
								<label htmlFor={wishId}>{t("ownWish")}</label>
								<TextArea
									id={wishId}
									autoFocus
									maxLength={1000}
									onChange={(event) => setWish(event.currentTarget.value)}
									placeholder={t("ownWishExample")}
									rows={3}
									value={wish}
								/>
							</div>
							{wanted === "" ? null : (
								<div className={`${styles.box} ${styles.plain}`}>
									<span className={styles.words}>{prompt}</span>
									<CopyButton aria-label={t("copy")} copiedLabel={t("copied")} value={prompt} />
								</div>
							)}
							<p className={styles.quiet}>{t("ownAgentNote")}</p>
						</>
					) : null}
					<div className={styles.actions}>
						<Button hierarchy="secondary" onClick={close}>
							{t("ownDone")}
						</Button>
					</div>
				</div>
			)}
		</RowSheet>
	);
}
