import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { LinkIcon, requestForm, thingPage } from "@earendil-works/pi-roam/v1/web";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { ConnectionsKind, PersonalKind } from "./contract.ts";
import { PrivateNote, ResultNote, UnclearNote, WithheldNote } from "./entries.ts";
import { messages } from "./messages.ts";
import { ApprovalRequest, ConsentRequest } from "./requests.ts";
import { ConsentDescription, ConsentForm } from "./web/consent-form.tsx";
import { SECTION } from "./web/overview.tsx";
import { QuestionDescription, QuestionForm } from "./web/question-form.tsx";
import { ResultEntry } from "./web/result-entry.tsx";
import { ConnectionsSettings, MyConnections, PersonalSettings } from "./web/settings.tsx";
import { ConnectionsStatus } from "./web/status.tsx";
import { PrivateEntry, UnclearEntry, WithheldEntry } from "./web/withheld-entry.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, ConnectionsKind, {
		title: messages.message("kindTitle"),
		icon: LinkIcon,
		views: [],
		configuration: true,
		settings: { component: ConnectionsSettings },
		status: { component: ConnectionsStatus },
	});
	thingPage(self, PersonalKind, {
		title: messages.message("kindTitle"),
		icon: LinkIcon,
		views: [],
		configuration: true,
		settings: { component: PersonalSettings },
	});
	preferenceSection(self, {
		name: SECTION,
		title: messages.message("pageTitle"),
		icon: LinkIcon,
		component: MyConnections,
	});
	requestForm(self, ApprovalRequest, QuestionForm, {
		title: messages.message("questionTitle"),
		icon: LinkIcon,
		description: QuestionDescription,
	});
	requestForm(self, ConsentRequest, ConsentForm, {
		title: messages.message("questionTitle"),
		icon: LinkIcon,
		description: ConsentDescription,
	});
	entryRenderer(self, WithheldNote, WithheldEntry);
	entryRenderer(self, PrivateNote, PrivateEntry);
	entryRenderer(self, UnclearNote, UnclearEntry);
	entryRenderer(self, ResultNote, ResultEntry);
	self.contribute(Translations, messages.translations);
});
