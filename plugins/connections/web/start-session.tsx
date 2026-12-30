// Words of the person that become the first message of a session of their own, with their own agent, for them alone.
import { Button, TextArea } from "@earendil-works/elanor-react";
import {
	type Ctx,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { MentionPart } from "@earendil-works/pi-roam/v1/mentions";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, useAction, useHost, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { FirstLogin, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { useId, useRef, useState } from "react";
import { messages } from "../messages.ts";
import styles from "./styles.module.css";

export const MAKES_SESSION = { makes: SessionWorkspace } as const;

export function StartSession({
	act,
	autoFocus = false,
	example,
	label,
	name,
	note,
	onClose,
	partsOf,
	place,
}: {
	readonly act: string;
	readonly autoFocus?: boolean;
	readonly example: string;
	readonly label: string;
	/** The session's. */
	readonly name: string;
	readonly note: string;
	readonly onClose?: () => void;
	/** The message made of what the person wrote. */
	readonly partsOf: (wish: string) => (string | MentionPart)[];
	readonly place: WorkspaceId;
}) {
	const { t } = useMessages(messages);
	const host = useHost();
	const links = useLinks();
	const action = useAction();
	const wishId = useId();
	const [wish, setWish] = useState("");
	const offered = useSessionModels(place, "new");
	const nearest = useNearestDefaults(place);
	const known = offered.kind !== "loading" && nearest.kind !== "loading";
	const model =
		(nearest.kind === "ready" ? nearest.defaults?.model : undefined) ??
		firstOffered(offered.kind === "ready" ? offered.rows : undefined);
	/** Once made, a second try sends the same message there instead of making another. */
	const made = useRef<SessionId>(undefined);
	const request = useRef(uuidv7());
	const wanted = wish.trim();
	const start = async () => {
		const result = await action.run((context) =>
			host.root(async (scoped) => {
				const ctx = scoped as unknown as Ctx<PiRoamPrincipal>;
				if (!made.current) {
					const { makeWorkspace } = await ctx.get(Workspace, { workspace: place });
					if (!makeWorkspace) throw new Error(t("ownNoSession"));
					const input = { model, shared: false };
					const { workspace } = await makeWorkspace({ kind: SessionWorkspace.name, name, input }, ctx);
					made.current = sessionOf(workspace);
				}
				const session = made.current;
				const talk = withTicks(await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN }), "send");
				if (!talk) throw new Error(t("ownNoSession"));
				const parts = partsOf(wanted);
				await talk.submit({ parts, whenBusy: "steer", requestId: request.current }, ctx);
				return session;
			}, context),
		);
		if (result.kind === "done")
			links.open({ kind: "workspace", workspace: result.value }, { kind: "app", app: CodingApp });
	};
	return (
		<form
			className={styles.section}
			onSubmit={(event) => {
				event.preventDefault();
				if (wanted !== "" && model) void start();
			}}
		>
			<div className={styles.labelled}>
				<label htmlFor={wishId}>{label}</label>
				<TextArea
					id={wishId}
					autoFocus={autoFocus}
					maxLength={1000}
					onChange={(event) => setWish(event.currentTarget.value)}
					placeholder={example}
					rows={3}
					value={wish}
				/>
			</div>
			<p className={styles.quiet}>{note}</p>
			{known && !model ? <FirstLogin workspace={place} /> : null}
			{action.error ? <ErrorLine text={action.error} /> : null}
			<div className={styles.actions}>
				{onClose ? (
					<Button hierarchy="tertiary" onClick={onClose}>
						{t("cancel")}
					</Button>
				) : null}
				<Button disabled={wanted === "" || !model} hierarchy="primary" pending={action.pending} type="submit">
					{act}
				</Button>
			</div>
		</form>
	);
}
