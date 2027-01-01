// Gmail as Executor's own catalog has it: an account the person connected there fits here too.
import { decodeJson, defineProvider, oauth2, object, string } from "apps";

const gmail = defineProvider({
	name: "Gmail",
	hosts: ["gmail.googleapis.com"],
	auth: {
		oauth: oauth2({
			discover: "https://accounts.google.com",
			authorizationParams: { access_type: "offline", prompt: "consent" },
			scopes: ["https://mail.google.com/", "https://www.googleapis.com/auth/gmail.settings.basic"],
		}),
	},
	async health({ account, fetch, signal }) {
		const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
			signal,
			headers: { authorization: `Bearer ${account.fields.access_token}` },
		});
		const { emailAddress } = await decodeJson(response, object({ emailAddress: string() }));
		return { accountInfo: { externalId: emailAddress, email: emailAddress } };
	},
});

export const requirements = { user: { accounts: { gmail } } };
