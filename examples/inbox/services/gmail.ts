// How to talk to Gmail: one conversation is one row, as in Gmail itself.
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export interface Gmail {
	readonly fetch: typeof fetch;
	readonly signal?: AbortSignal;
	readonly account: { readonly fields: { readonly access_token?: unknown } };
}
interface Part {
	readonly mimeType?: string;
	readonly body?: { readonly data?: string };
	readonly parts?: readonly Part[];
	readonly headers?: readonly { readonly name: string; readonly value: string }[];
}
interface Mail {
	readonly id: string;
	readonly snippet?: string;
	readonly internalDate?: string;
	readonly labelIds?: readonly string[];
	readonly payload?: Part;
}
interface Thread {
	readonly id: string;
	readonly messages?: readonly Mail[];
}

async function ask<T>({ account, fetch, signal }: Gmail, path: string, body?: object): Promise<T> {
	const response = await fetch(`${API}${path}`, {
		method: body ? "POST" : "GET",
		headers: {
			authorization: `Bearer ${account.fields.access_token}`,
			...(body ? { "content-type": "application/json" } : {}),
		},
		...(body ? { body: JSON.stringify(body) } : {}),
		...(signal ? { signal } : {}),
	});
	if (!response.ok) {
		const said = (await response.text()).slice(0, 300);
		// Gmail lets an account do only so much in a minute.
		if (response.status === 429 || (response.status === 403 && /quota|rate ?limit/i.test(said)))
			throw new Error("Gmail is busy");
		throw new Error(`Gmail said ${response.status}: ${said}`);
	}
	return (await response.json()) as T;
}

const header = (mail: Mail | undefined, name: string) =>
	mail?.payload?.headers?.find((one) => one.name.toLowerCase() === name.toLowerCase())?.value ?? "";
/** Gmail's snippets come with HTML's escapes. */
const plain = (text: string) =>
	text
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&nbsp;/g, " ")
		.replace(/&amp;/g, "&");
/** `Sam Lee <sam@example.com>` in its two parts. */
const person = (from: string) => {
	const [, name = "", address = from] = /^\s*"?(.*?)"?\s*<([^>]+)>\s*$/.exec(from) ?? [];
	return { name: name || address, address };
};
const inbox = (thread: Thread) => (thread.messages ?? []).filter(({ labelIds }) => labelIds?.includes("INBOX"));

/** `known`: what the page has already, as `id:version id:version`. Only what changed since is read again. */
export async function rows(gmail: Gmail, query: string, page: string, known: string) {
	const given = new URLSearchParams({ maxResults: "25" });
	if (query) given.set("q", query);
	else given.set("labelIds", "INBOX");
	if (page) given.set("pageToken", page);
	const [found, label] = await Promise.all([
		ask<{ threads?: { id: string; historyId?: string }[]; nextPageToken?: string }>(gmail, `/threads?${given}`),
		ask<{ threadsUnread?: number }>(gmail, "/labels/INBOX"),
	]);
	const has = new Set(known.split(" "));
	const row = async ({ historyId: version = "", id }: { id: string; historyId?: string }) => {
		if (version && has.has(`${id}:${version}`)) return { id, version };
		const thread = await ask<Thread>(
			gmail,
			`/threads/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`,
		);
		const all = thread.messages ?? [];
		const last = inbox(thread).at(-1) ?? all.at(-1);
		return {
			...{ id, version },
			from: person(header(last, "From")).name,
			subject: header(all[0], "Subject") || "(no subject)",
			snippet: plain(last?.snippet ?? ""),
			at: Number(last?.internalDate ?? 0),
			unread: all.some(({ labelIds }) => labelIds?.includes("UNREAD")),
		};
	};
	return {
		unread: label.threadsUnread ?? 0,
		next: found.nextPageToken ?? "",
		rows: await Promise.all((found.threads ?? []).map(row)),
	};
}

const decoded = (data: string) =>
	new TextDecoder().decode(Uint8Array.from(atob(data.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
const partOf = (part: Part | undefined, type: string): string | undefined => {
	if (part?.mimeType === type && part.body?.data) return decoded(part.body.data);
	for (const one of part?.parts ?? []) {
		const text = partOf(one, type);
		if (text !== undefined) return text;
	}
	return undefined;
};
/** The words of a mail alone: no pictures, no addresses it wants to load. */
const words = (html: string) =>
	plain(
		html
			.replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, "")
			.replace(/<(?:br|\/p|\/div|\/tr|\/li|\/h\d)\b[^>]*>/gi, "\n")
			.replace(/<[^>]+>/g, ""),
	)
		.replace(/[ \t]+/g, " ")
		.replace(/ ?\n ?/g, "\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();

export async function thread(gmail: Gmail, id: string) {
	const { messages = [] } = await ask<Thread>(gmail, `/threads/${encodeURIComponent(id)}?format=full`);
	const last = messages.at(-1);
	return {
		id,
		subject: header(messages[0], "Subject") || "(no subject)",
		answer: {
			to: person(header(last, "Reply-To") || header(last, "From")).address,
			message: header(last, "Message-ID"),
		},
		messages: messages.slice(-20).map((mail) => {
			const text = partOf(mail.payload, "text/plain") ?? words(partOf(mail.payload, "text/html") ?? "");
			return {
				id: mail.id,
				from: person(header(mail, "From")).name,
				address: person(header(mail, "From")).address,
				at: Number(mail.internalDate ?? 0),
				text: (text || plain(mail.snippet ?? "")).slice(0, 50_000),
			};
		}),
	};
}

export const label = (gmail: Gmail, id: string, change: { addLabelIds?: string[]; removeLabelIds?: string[] }) =>
	ask(gmail, `/threads/${encodeURIComponent(id)}/modify`, change);

export interface Outgoing {
	readonly id: string;
	readonly to: string;
	readonly subject: string;
	readonly text: string;
	/** The conversation it answers, and the message in it. */
	readonly thread: string;
	readonly answers: string;
}
const line = (text: string) => text.replace(/[\r\n]+/g, " ").trim();
const coded = (text: string) => {
	let all = "";
	for (const byte of new TextEncoder().encode(text)) all += String.fromCharCode(byte);
	return btoa(all);
};
/** Sends once, also when a step runs twice: the mail carries an id of ours that Gmail finds again. */
export async function deliverTo(gmail: Gmail, mail: Outgoing): Promise<void> {
	const own = `${mail.id}@inbox.executor.app`;
	const there = await ask<{ messages?: unknown[] }>(gmail, `/messages?q=${encodeURIComponent(`rfc822msgid:${own}`)}`);
	if (there.messages?.length) return;
	const raw = [
		`To: ${line(mail.to)}`,
		`Subject: =?UTF-8?B?${coded(line(mail.subject))}?=`,
		`Message-ID: <${own}>`,
		...(mail.answers ? [`In-Reply-To: ${line(mail.answers)}`, `References: ${line(mail.answers)}`] : []),
		"MIME-Version: 1.0",
		"Content-Type: text/plain; charset=UTF-8",
		"Content-Transfer-Encoding: base64",
		"",
		coded(mail.text).replace(/.{76}/g, "$&\r\n"),
	].join("\r\n");
	await ask(gmail, "/messages/send", {
		raw: btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
		...(mail.thread ? { threadId: mail.thread } : {}),
	});
}
