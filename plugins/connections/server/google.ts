// Google's sign-in for a desktop app: the browser comes back to this machine, and Pi keeps a lasting sign-in.
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { type CredentialInteraction, returnPageHtml } from "@earendil-works/pi-roam/v1/server/auth";
import type { Client } from "../client.ts";
import { isRecord } from "../json.ts";
import type { SignInProblemKey } from "../problems.ts";
import { type BuiltInId, SERVICES } from "../services.ts";
import type { Credential, Provider, Sending } from "./providers.ts";
import { RECEIVED } from "./return-page.ts";

const AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const EARLY_MS = 60_000;
const REQUEST_MS = 30_000;

/** Its message is one of `SIGN_IN_PROBLEMS`: the page says it to the person. */
export class SignInProblem extends Error {
	readonly key: SignInProblemKey;
	constructor(key: SignInProblemKey) {
		super(key);
		this.key = key;
	}
}
/** Google no longer takes the kept sign-in: only a person can sign in again. */
export class SignInGone extends Error {}

/** Where each service says whose account it is. What Pi already asks for is enough. */
const ACCOUNTS: Readonly<Record<BuiltInId, { readonly url: string; read(body: Record<string, unknown>): unknown }>> = {
	gmail: { url: "https://gmail.googleapis.com/gmail/v1/users/me/profile", read: (body) => body.emailAddress },
	drive: {
		url: "https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)",
		read: ({ user }) => (isRecord(user) ? user.emailAddress : undefined),
	},
};

const random = () => randomBytes(32).toString("base64url");

const sendScope = (service: BuiltInId, sending: Sending) => {
	const { sendScope } = SERVICES[service];
	return sending !== "no" && sendScope ? [sendScope] : [];
};

function signInUrl(
	service: BuiltInId,
	sending: Sending,
	clientId: string,
	redirect: string,
	state: string,
	verifier: string,
) {
	const url = new URL(AUTHORIZE);
	url.search = new URLSearchParams({
		client_id: clientId,
		redirect_uri: redirect,
		response_type: "code",
		scope: [...SERVICES[service].scopes, ...sendScope(service, sending)].join(" "),
		// Both are needed for a sign-in that lasts longer than an hour, also when somebody connects again.
		access_type: "offline",
		prompt: "consent",
		state,
		code_challenge: createHash("sha256").update(verifier).digest("base64url"),
		code_challenge_method: "S256",
	}).toString();
	return url.href;
}

async function askForToken(form: Record<string, string>, signal?: AbortSignal) {
	const limit = AbortSignal.timeout(REQUEST_MS);
	const response = await fetch(TOKEN_URL, {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams(form),
		redirect: "error",
		signal: signal ? AbortSignal.any([signal, limit]) : limit,
	});
	const body: unknown = await response.json().catch(() => undefined);
	return { ok: response.ok, body: isRecord(body) ? body : {} };
}

const expiry = (body: Record<string, unknown>) => Date.now() + (Number(body.expires_in) || 3600) * 1000;

async function exchange(
	service: BuiltInId,
	sending: Sending,
	client: Client,
	code: string,
	redirect: string,
	verifier: string,
	signal: AbortSignal,
): Promise<Credential> {
	const { body, ok } = await askForToken(
		{
			grant_type: "authorization_code",
			client_id: client.id,
			client_secret: client.secret,
			code,
			redirect_uri: redirect,
			code_verifier: verifier,
		},
		signal,
	);
	if (!ok) throw new SignInProblem(body.error === "invalid_client" ? "wrongClient" : "unfinished");
	const { access_token: access, refresh_token: refresh, scope } = body;
	if (typeof access !== "string" || typeof refresh !== "string") throw new SignInProblem("unfinished");
	const granted = new Set(typeof scope === "string" ? scope.split(" ") : []);
	if (!SERVICES[service].scopes.every((one) => granted.has(one))) throw new SignInProblem("unticked");
	if (sending === "must" && !sendScope(service, sending).every((one) => granted.has(one)))
		throw new SignInProblem("untickedSend");
	return { service, client, access, refresh, expires: expiry(body), scopes: [...granted] };
}

export const isFresh = ({ expires }: Credential) => expires - EARLY_MS > Date.now();

async function renew(kept: Credential): Promise<Credential> {
	const { body, ok } = await askForToken({
		grant_type: "refresh_token",
		client_id: kept.client.id,
		client_secret: kept.client.secret,
		refresh_token: kept.refresh,
	});
	const { access_token: access, error, refresh_token: refresh } = body;
	if (ok && typeof access === "string")
		return { ...kept, access, refresh: typeof refresh === "string" ? refresh : kept.refresh, expires: expiry(body) };
	if (error === "invalid_grant" || error === "invalid_client" || error === "unauthorized_client")
		throw new SignInGone();
	throw new Error("Google didn't renew the sign-in");
}

/** Waits on this machine for the browser to come back with `state`. */
async function listen(state: string) {
	const back = Promise.withResolvers<URL>();
	back.promise.catch(() => undefined);
	const server = createServer((request, response) => {
		const url = new URL(request.url ?? "/", "http://127.0.0.1");
		const ours = url.pathname === "/callback" && url.searchParams.get("state") === state;
		const good = ours && url.searchParams.has("code");
		response.writeHead(ours ? 200 : 404, { "Content-Type": "text/html; charset=utf-8", Connection: "close" });
		response.end(good ? RECEIVED : returnPageHtml("failed"));
		if (ours) back.resolve(url);
	});
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", resolve);
	});
	return {
		redirect: `http://127.0.0.1:${(server.address() as AddressInfo).port}/callback`,
		back: back.promise,
		close: () => {
			server.close();
			server.closeAllConnections();
		},
	};
}

function pasted(text: string, redirect: string, state: string): URL {
	const url = URL.parse(text.trim());
	if (!url || `${url.origin}${url.pathname}` !== redirect || url.searchParams.get("state") !== state)
		throw new SignInProblem("badAddress");
	return url;
}

async function signIn(
	service: BuiltInId,
	client: Client,
	sending: Sending,
	{ notify, prompt, signal }: CredentialInteraction,
): Promise<Credential> {
	const state = random();
	const verifier = random();
	const local = await listen(state);
	const over = new AbortController();
	const until = AbortSignal.any([signal, over.signal]);
	try {
		notify({
			type: "auth_url",
			url: signInUrl(service, sending, client.id, local.redirect, state, verifier),
			instructions: "Sign in on Google's page, then come back to Pi.",
		});
		const byHand = prompt({
			type: "manual_code",
			message: "If the page can't be opened after signing in, paste its address here.",
			placeholder: local.redirect,
			signal: until,
		}).then((text) => pasted(text, local.redirect, state));
		const stopped = new Promise<never>((_resolve, reject) => {
			until.addEventListener("abort", () => reject(new SignInProblem("stopped")), { once: true });
		});
		stopped.catch(() => undefined);
		byHand.catch(() => undefined);
		const url = await Promise.race([local.back, byHand, stopped]);
		const code = url.searchParams.get("code");
		if (!code) throw new SignInProblem("notAllowed");
		notify({ type: "progress", message: "Finishing signing in…" });
		return await exchange(service, sending, client, code, local.redirect, verifier, signal);
	} finally {
		over.abort();
		local.close();
	}
}

async function account(service: BuiltInId, access: string, signal?: AbortSignal): Promise<string> {
	const limit = AbortSignal.timeout(REQUEST_MS);
	try {
		const response = await fetch(ACCOUNTS[service].url, {
			headers: { Authorization: `Bearer ${access}` },
			redirect: "error",
			signal: signal ? AbortSignal.any([signal, limit]) : limit,
		});
		const body: unknown = response.ok ? await response.json() : undefined;
		const address = isRecord(body) ? ACCOUNTS[service].read(body) : undefined;
		return typeof address === "string" ? address : "";
	} catch {
		return "";
	}
}

export const google: Provider = { signIn, renew, account };
