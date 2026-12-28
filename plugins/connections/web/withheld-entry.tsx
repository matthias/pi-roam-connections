import { Notice, Text } from "@earendil-works/elanor-react";
import { Share, SheetFrame, useMessages, useSheet } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "../messages.ts";
import { builtIn, kindsOf, type ServiceId, titleOf } from "../services.ts";

type Data = { readonly service: ServiceId; readonly count: number; readonly reasons: string[] };

export function WithheldEntry({ entry }: EntryRendererProps<Data>) {
	const { t } = useMessages(messages);
	const { count, reasons, service } = entry.data;
	return (
		<Notice.Root live={false} semantic="warning">
			<Notice.Icon />
			<Notice.Title>
				{t("withheld", titleOf(service), count)}
				{reasons.length > 0 ? <Text>{t("withheldWhy", reasons.join(", "))}</Text> : null}
			</Notice.Title>
		</Notice.Root>
	);
}

export function UnclearEntry({ entry }: EntryRendererProps<{ readonly service: ServiceId }>) {
	const { t } = useMessages(messages);
	const { service } = entry.data;
	const known = builtIn(service);
	const mail = !known || kindsOf(known).includes("send");
	return (
		<Notice.Root live={false} semantic="warning">
			<Notice.Icon />
			<Notice.Title>
				{t(mail ? "unclearTitle" : "unclearChange")}
				<Text>{mail ? t("unclearText", titleOf(service)) : t("unclearLook", titleOf(service))}</Text>
			</Notice.Title>
		</Notice.Root>
	);
}

/** One press to Pi's own Share of this chat, where Private is. */
export function PrivateEntry({ session }: EntryRendererProps<Record<string, never>>) {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	return (
		<>
			<Notice.Root live={false} semantic="information">
				<Notice.Icon />
				<Notice.Title>
					{t("privateTitle")}
					<Text>{t("privateText")}</Text>
				</Notice.Title>
				<Notice.Actions>
					<Notice.Action onClick={() => sheet.open("share")}>{t("privateOpen")}</Notice.Action>
				</Notice.Actions>
			</Notice.Root>
			{sheet.isOpen("share") ? (
				<SheetFrame onClose={sheet.close} title={t("privateShare")}>
					<Share inSheet workspace={session} />
				</SheetFrame>
			) : null}
		</>
	);
}
