// A person's wish for a connector, and the session it starts: with their own agent, for them alone, since only there may
// an agent suggest one. Their wish is its first message, with what the agent should do and read.
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { useMessages, useRolePlaces } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";
import { MAKES_SESSION, StartSession } from "./start-session.tsx";

/** The place nearest to Pi itself where the person may start a session. */
export function BuildForm({ onClose }: { readonly onClose: () => void }) {
	const { t } = useMessages(messages);
	const places = useRolePlaces(PI_WORKSPACE, MAKES_SESSION);
	if (places.kind === "loading") return null;
	const [place] = places.kind === "ready" ? [...places.rows].sort((a, b) => a.path.length - b.path.length) : [];
	if (!place) return <p>{t("ownNoSession")}</p>;
	return (
		<StartSession
			act={t("ownStart")}
			autoFocus
			example={t("ownWishExample")}
			label={t("ownWish")}
			name={t("ownSession")}
			note={t("ownAgentNote")}
			onClose={onClose}
			partsOf={(wish) => [t("ownPrompt", wish)]}
			place={place.workspace}
		/>
	);
}
