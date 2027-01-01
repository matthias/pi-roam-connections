// A person's wish for a connector or a workflow, and the session it starts: with their own agent, for them alone, since only there may
// an agent suggest one. Their wish is its first message, with what the agent should do and read.
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { useMessages, useRolePlaces } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";
import { MAKES_SESSION, StartSession } from "./start-session.tsx";

/** A person's words for a workflow at Executor, which their agent then writes there. */
export function FlowForm({ onClose }: { readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	return (
		<OwnForm
			example={t("flowWishExample")}
			label={t("flowWish")}
			name={t("flowNew")}
			note={t("appAskNote")}
			onClose={onClose}
			partsOf={(wish) => [t("flowPrompt", wish)]}
		/>
	);
}

/** And for an app there with a page of its own. */
export function PageForm({ onClose }: { readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	return (
		<OwnForm
			example={t("pageWishExample")}
			label={t("pageWish")}
			name={t("pageNew")}
			note={t("appAskNote")}
			onClose={onClose}
			partsOf={(wish) => [t("pagePrompt", wish)]}
		/>
	);
}

/** And for a connector. */
export function BuildForm({ onClose }: { readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	return (
		<OwnForm
			example={t("ownWishExample")}
			label={t("ownWish")}
			name={t("ownSession")}
			note={t("ownAgentNote")}
			onClose={onClose}
			partsOf={(wish) => [t("ownPrompt", wish)]}
		/>
	);
}

/** The place nearest to Pi itself where the person may start a session. */
function OwnForm(words: Omit<Parameters<typeof StartSession>[0], "act" | "autoFocus" | "place">) {
	const { t } = useMessages(messages);
	const places = useRolePlaces(PI_WORKSPACE, MAKES_SESSION);
	if (places.kind === "loading") return null;
	const [place] = places.kind === "ready" ? [...places.rows].sort((a, b) => a.path.length - b.path.length) : [];
	if (!place) return <p>{t("ownNoSession")}</p>;
	return <StartSession {...words} act={t("ownStart")} autoFocus place={place.workspace} />;
}
