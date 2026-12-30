import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { requestForm, thingPage } from "@earendil-works/pi-roam/v1/web";
import { thingMention } from "@earendil-works/pi-roam/v1/web/mentions";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { composerPart, entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { ConnectorRequest } from "./connector.ts";
import { AppKind, AppPage, ConnectionsKind, PersonalKind } from "./contract.ts";
import {
	AppsNote,
	ConnectionsNote,
	ConnectorNote,
	PrivateNote,
	ResultNote,
	UnclearNote,
	WithheldNote,
} from "./entries.ts";
import { messages } from "./messages.ts";
import { connectionsPlugin } from "./plugin.ts";
import { AppRequest, ApprovalRequest, ConnectRequest, ConsentRequest } from "./requests.ts";
import { AppAskDescription, AppAskForm, AppsEntry } from "./web/app-card.tsx";
import { APP_READ, AppMake, AppScreen } from "./web/app-thing.tsx";
import { CableIcon } from "./web/cable-icon.tsx";
import { ConnectionsEntry } from "./web/chat-card.tsx";
import { connectionCommands } from "./web/commands.tsx";
import { ConnectDescription, ConnectForm } from "./web/connect-card.tsx";
import { ConsentDescription, ConsentForm } from "./web/consent-form.tsx";
import { accountMentions } from "./web/mention.tsx";
import { SECTION } from "./web/overview.tsx";
import { QuestionDescription, QuestionForm } from "./web/question-form.tsx";
import { ResultEntry } from "./web/result-entry.tsx";
import { ConnectorDescription, ConnectorEntry, ConnectorForm } from "./web/review.tsx";
import { ConnectionsSettings, MyConnections, PersonalSettings } from "./web/settings.tsx";
import { FirstConnection } from "./web/start.tsx";
import { ConnectionsStatus } from "./web/status.tsx";
import { PrivateEntry, UnclearEntry, WithheldEntry } from "./web/withheld-entry.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, ConnectionsKind, {
		title: messages.message("kindTitle"),
		icon: CableIcon,
		views: [],
		configuration: true,
		settings: { component: ConnectionsSettings },
		status: { component: ConnectionsStatus },
	});
	thingPage(self, PersonalKind, {
		title: messages.message("kindTitle"),
		icon: CableIcon,
		views: [],
		configuration: true,
		settings: { component: PersonalSettings },
	});
	thingPage(self, AppKind, {
		title: messages.message("appKind"),
		icon: CableIcon,
		views: [{ id: AppPage, title: messages.message("appView"), area: "main", component: AppScreen, read: APP_READ }],
		make: { component: AppMake },
	});
	thingMention(self, AppKind, { title: messages.message("appKind"), icon: CableIcon });
	preferenceSection(self, {
		name: SECTION,
		title: messages.message("pageTitle"),
		icon: CableIcon,
		component: MyConnections,
	});
	connectionCommands(self);
	accountMentions(self);
	composerPart(self, { slot: "below", part: connectionsPlugin.id("first"), component: FirstConnection });
	requestForm(self, ApprovalRequest, QuestionForm, {
		title: messages.message("questionTitle"),
		icon: CableIcon,
		description: QuestionDescription,
	});
	requestForm(self, ConsentRequest, ConsentForm, {
		title: messages.message("questionTitle"),
		icon: CableIcon,
		description: ConsentDescription,
	});
	requestForm(self, ConnectRequest, ConnectForm, {
		title: messages.message("questionTitle"),
		icon: CableIcon,
		description: ConnectDescription,
	});
	requestForm(self, AppRequest, AppAskForm, {
		title: messages.message("questionTitle"),
		icon: CableIcon,
		description: AppAskDescription,
	});
	requestForm(self, ConnectorRequest, ConnectorForm, {
		title: messages.message("questionTitle"),
		icon: CableIcon,
		description: ConnectorDescription,
	});
	entryRenderer(self, ConnectionsNote, ConnectionsEntry);
	entryRenderer(self, AppsNote, AppsEntry);
	entryRenderer(self, ConnectorNote, ConnectorEntry);
	entryRenderer(self, WithheldNote, WithheldEntry);
	entryRenderer(self, PrivateNote, PrivateEntry);
	entryRenderer(self, UnclearNote, UnclearEntry);
	entryRenderer(self, ResultNote, ResultEntry);
	self.contribute(Translations, messages.translations);
});
