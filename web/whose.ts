// Who signed in to a shared account, and when agents last used one, in words.
import { formatTime } from "@earendil-works/pi-roam/v1";
import { useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import { daysSince, noonOf } from "../activity.ts";
import type { Connection } from "../contract.ts";
import { messages } from "../messages.ts";

const weekday = (day: string) => formatTime(noonOf(day), { weekday: "long" });
export const lower = (text: string) => text.slice(0, 1).toLowerCase() + text.slice(1);

/** `day`: as in `Connection.used`. `""` where Pi knows of no use. */
export function useLastUse() {
	const { t } = useMessages(messages);
	return (day: string | undefined): string => {
		if (!day) return "";
		const days = daysSince(day);
		if (days === 0) return t("usedToday");
		if (days === 1) return t("usedYesterday");
		return days < 7 ? t("usedOn", weekday(day)) : t("unusedFor", Math.floor(days / 7));
	};
}

/** A day of the last week by its name. */
export function useDayName() {
	const { t } = useMessages(messages);
	return (day: string): string => {
		const days = daysSince(day);
		return days === 0 ? t("today") : days === 1 ? t("yesterday") : weekday(day);
	};
}

export function useSigner() {
	const { t } = useMessages(messages);
	const me = useMe();
	return {
		/** `""` where nobody knows who it was. */
		by: ({ by, signer }: Pick<Connection, "by" | "signer">): string =>
			by !== "" && me?.kind === "person" && me.person === by
				? t("signedInByYou")
				: signer
					? t("signedInBy", signer)
					: "",
		/** Why someone else should take over an account that still works. */
		away: ({ signer }: Pick<Connection, "signer">, place: string): string =>
			signer ? t("awayFrom", signer, place) : t("awayLeft"),
	};
}
