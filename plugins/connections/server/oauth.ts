// Signing in at an added service: on its own page, with Pi registering itself there, all through Pi's own MCP sign-in.
import {
	completeMcpSignIn,
	listenForLoopbackSignIn,
	type McpClientMetadataDocuments,
	type McpOAuthServerStore,
	type McpOAuthState,
	McpSignInCancelledError,
	startMcpSignIn,
	waitForLoopbackSignIn,
} from "@earendil-works/pi-roam/v1/server";
import { type CredentialInteraction, returnPageHtml } from "@earendil-works/pi-roam/v1/server/auth";
import { SignInProblem } from "./google.ts";
import { publicFetch } from "./net.ts";
import { RECEIVED } from "./return-page.ts";

/** Pi's own description of itself, for services that read one instead of registering it. */
const DOCUMENTS: McpClientMetadataDocuments = {
	baseUrl: "https://pi.dev/oauth",
	listsRedirectUrl: (address) => {
		const { hostname, pathname, protocol } = new URL(address);
		return protocol === "http:" && (hostname === "127.0.0.1" || hostname === "localhost") && pathname === "/callback";
	},
};
export const PI_CLIENT = { clientName: "Pi", clientMetadataDocuments: DOCUMENTS } as const;

/** What Secrets keeps for an added service. */
export type AddedCredential = { readonly service: string } & (
	| { readonly key: string }
	| { readonly state: McpOAuthState }
);

export async function signInAtService(
	url: string,
	{ notify, prompt, signal }: CredentialInteraction,
): Promise<McpOAuthState> {
	let state: McpOAuthState | undefined;
	const store: McpOAuthServerStore = {
		load: () => (state ? structuredClone(state) : undefined),
		save: (next) => {
			state = structuredClone(next);
		},
		withRefreshLock: (work) => work(),
	};
	const client = { serverUrl: url, store, settings: {}, ...PI_CLIENT };
	const { callback, redirectUrl } = await listenForLoopbackSignIn({
		...client,
		renderPage: ({ ok }) => (ok ? RECEIVED : returnPageHtml("failed")),
	});
	try {
		const options = { ...client, redirectUrl, signal, fetch: publicFetch };
		const authorization = await startMcpSignIn(options);
		if (authorization.kind === "redirect") {
			// The person's browser opens it: a web page, nothing else.
			if (URL.parse(authorization.authorizationUrl)?.protocol !== "https:") throw new SignInProblem("unfinished");
			notify({
				type: "auth_url",
				url: authorization.authorizationUrl,
				instructions: "Sign in on the service's page, then come back to Pi.",
			});
			const response = await waitForLoopbackSignIn({
				callback,
				authorization,
				promptForRedirectUrl: (until) =>
					prompt({
						type: "manual_code",
						message: "If the page can't be opened after signing in, paste its address here.",
						placeholder: authorization.redirectUrl,
						signal: until,
					}),
				signal,
			});
			notify({ type: "progress", message: "Finishing signing in…" });
			await completeMcpSignIn({ ...options, authorization, response });
		}
	} catch (error) {
		// Never the service's own words: they may repeat what was sent.
		if (error instanceof SignInProblem) throw error;
		throw new SignInProblem(error instanceof McpSignInCancelledError ? "stopped" : "unfinished");
	} finally {
		await callback.close();
	}
	const kept = await store.load();
	if (!kept?.tokens) throw new SignInProblem("unfinished");
	return kept;
}
