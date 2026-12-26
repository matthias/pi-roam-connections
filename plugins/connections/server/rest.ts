// A service with a REST API and no MCP server, or one that lacks an action: a pack's `actions.json` says which calls there
// are, as data. Pi builds each from checked inputs and sends it to the one host the person confirmed, with a key only the
// server sees. An input fills its own spot in the path, the query or the body, and nothing else.
import { createHash } from "node:crypto";
import {
	arr,
	bool,
	type JsonValue,
	lit,
	map,
	num,
	obj,
	oneOf,
	opt,
	type Static,
	str,
	unknown,
} from "@earendil-works/pi-roam/v1";
import { type Added, hostOf, isKeyHeader, KeyHeader } from "../added.ts";
import type { ServiceTool } from "../contract.ts";
import { counted } from "../count.ts";
import { isRecord } from "../json.ts";
import { at } from "../pack.ts";
import { plain } from "./directory.ts";
import { type Near, publicFetch, publicUrl } from "./net.ts";

const MOST_BYTES = 2 * 1024 * 1024;
const MOST_ITEMS = 100;
const MOST_ANSWER = 200_000;
const MOST_INPUT = 100_000;
const ANSWER_MS = 60_000;

const Input = obj({
	in: oneOf("path", "query", "body"),
	/** Its name at the service, when that is another one. In a body, dots go down. */
	name: opt(str({ min: 1, max: 200 })),
	type: oneOf("string", "integer", "number", "boolean"),
	description: str({ min: 1, max: 600 }),
	required: opt(bool()),
	/** The least and the most: of a number itself, of a text its length. */
	min: opt(num()),
	max: opt(num()),
	/** How the length of a text is counted, when that isn't by its letters. */
	count: opt(oneOf("x")),
	/** A day, as 2026-01-31. */
	date: opt(bool()),
	/** The words to choose from, and what the service gets for each. */
	values: opt(map(str({ max: 200 }))),
	/** What stands around it at the service, such as `status_id is {value}`. */
	as: opt(str({ min: 1, max: 200 })),
});
type Input = Static<typeof Input>;

const RestAction = obj({
	group: oneOf("read", "write", "send", "delete"),
	method: oneOf("GET", "POST", "PUT", "PATCH", "DELETE"),
	path: str({ min: 1, max: 300 }),
	title: str({ min: 1, max: 200 }),
	description: str({ min: 1, max: 4000 }),
	inputs: opt(map(Input)),
	/** What always goes along. */
	query: opt(map(str({ max: 200 }))),
	body: opt(map(unknown())),
	/** What of the answer is passed on; all of it when this is left out. */
	answer: opt(
		obj({
			/** Where the one thing is in it. */
			thing: opt(str({ min: 1, max: 200 })),
			/** The list in it, and how many there are in all. */
			items: opt(str({ min: 1, max: 200 })),
			total: opt(str({ min: 1, max: 200 })),
			/** The names to keep of each thing. */
			fields: opt(arr(str({ min: 1, max: 100 }), { max: 100 })),
			/** A thing's page, such as `/invoices/{id}`, or a whole https address: it becomes the thing's `url`. */
			link: opt(str({ min: 1, max: 300 })),
		}),
	),
});
export type RestAction = Static<typeof RestAction>;

export const Actions = obj({
	version: lit(1),
	server: obj({
		/** The API's address. */
		url: opt(str({ max: 2000 })),
		/** For a service everybody has at an address of their own: the API's path there. */
		path: opt(str({ max: 200 })),
		key: opt(KeyHeader),
		accept: opt(oneOf("application/json", "application/ld+json")),
		headers: opt(map(str({ max: 200 }))),
		/** The sign-in may do more than Pi does with it: only reading ever goes out. */
		onlyReads: opt(bool()),
		/** A reading action that tells whether the key works. */
		check: opt(str({ max: 64 })),
	}),
	actions: map(RestAction),
});
export type Rest = Static<typeof Actions>;

const NAME = /^[a-zA-Z][\w-]{0,63}$/;
const PATH = /^(\/(\{\w+\}|[\w.~:-]+))+$/;
const dotted = (path: string) => path.split("/").some((part) => /^\.+$/.test(part));
const spots = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name ?? "");

/** What is wrong with a pack's actions beyond their form, `undefined` for nothing. */
export function wrongIn({ actions, server }: Rest): string | undefined {
	const { check, headers = {}, key, onlyReads, path, url } = server;
	if ((url === undefined) === (path === undefined)) return "server has either a url or a path";
	if (path !== undefined && path !== "" && (!PATH.test(path) || dotted(path) || spots(path).length > 0))
		return "server.path is a plain path";
	if (url !== undefined) {
		try {
			if (publicUrl(url).search !== "") return "server.url has no query";
		} catch {
			return "server.url is a public https address";
		}
	}
	if (key && !isKeyHeader(key)) return "server.key is no header for a key";
	for (const [name, value] of Object.entries(headers))
		if (
			!isKeyHeader({ name, before: value }) ||
			/^authorization$/i.test(name) ||
			name.toLowerCase() === key?.name.toLowerCase()
		)
			return `server.headers can't set ${name}`;
	if (Object.keys(actions).length === 0) return "there are no actions";
	for (const [name, action] of Object.entries(actions)) {
		const { answer, group, inputs = {}, method, path } = action;
		const no = (why: string) => `${name}: ${why}`;
		if (!NAME.test(name)) return no("a name is letters, digits, - and _");
		if ((method === "GET") !== (group === "read")) return no("GET is for reading, and only GET is");
		if (method === "DELETE" && group !== "delete") return no("DELETE deletes");
		if (onlyReads && group !== "read") return no("this server is only read");
		if (!PATH.test(path) || dotted(path)) return no("the path is a plain one with {inputs} as whole parts");
		const inPath = Object.keys(inputs).filter((one) => inputs[one]?.in === "path");
		const wanted = spots(path);
		if (new Set(wanted).size !== wanted.length || [...wanted].sort().join() !== inPath.sort().join())
			return no("the path's {inputs} are its path inputs");
		if (method === "GET" && (action.body || Object.values(inputs).some((one) => one.in === "body")))
			return no("GET has no body");
		for (const [key, input] of Object.entries(inputs)) {
			if (!NAME.test(key) || key === "account") return no(`${key} can't be an input's name`);
			if (input.in === "path" && !input.required) return no(`${key} is in the path, so it is required`);
			if (input.as !== undefined && input.as.split("{value}").length !== 2) return no(`${key}.as has one {value}`);
			if (input.values && input.type !== "string") return no(`${key} has words to choose from, so it is a string`);
			if (/(^|\.)(__proto__|constructor|prototype)(\.|$)/.test(input.name ?? key)) return no(`${key}.name`);
		}
		if (answer?.link !== undefined && !/^(https:\/\/[a-z0-9.-]+)?\/(?!\/)[^\\\s]*$/.test(answer.link))
			return no("a link is a path");
	}
	if (check !== undefined) {
		const one = Object.hasOwn(actions, check) ? actions[check] : undefined;
		if (one?.group !== "read" || Object.values(one.inputs ?? {}).some(({ required }) => required))
			return "server.check is a reading action that needs nothing";
	}
	return undefined;
}

/** The API's address for a service, on the host the person confirmed and no other. */
export function baseOf({ server }: Rest, { url }: Pick<Added, "url">): string {
	const base = (server.url ?? url).replace(/\/$/, "");
	if (hostOf(base) === "" || hostOf(base) !== hostOf(url) || !base.endsWith(server.path ?? ""))
		throw new Error("connections: another host");
	return base;
}

/** The address a service is kept under. Someone's own may lie in a folder; what a browser shows after that goes. */
export function restUrl({ server }: Rest, text: string, near: boolean): string {
	const { origin, pathname } = publicUrl(text, { near });
	if (server.url !== undefined) return server.url.replace(/\/$/, "");
	const { path = "" } = server;
	const folder = pathname.replace(/\/[^/]*\.\w+(\/.*)?$/, "").replace(/\/+$/, "");
	return `${origin}${path !== "" && folder.endsWith(path) ? folder.slice(0, -path.length) : folder}${path}`;
}
/** Where its pages are. */
const homeOf = (rest: Rest, added: Pick<Added, "url">): string =>
	rest.server.url === undefined
		? baseOf(rest, added).slice(0, -(rest.server.path ?? "").length || undefined)
		: new URL(rest.server.url).origin;

const schemaOf = ({ count, date, description, max, min, type, values }: Input): JsonValue => ({
	type,
	description: date ? `${description} A day as YYYY-MM-DD.` : description,
	...(values ? { enum: Object.keys(values) } : {}),
	...(type === "string"
		? { ...(min === undefined ? {} : { minLength: min }), ...(max === undefined || count ? {} : { maxLength: max }) }
		: { ...(min === undefined ? {} : { minimum: min }), ...(max === undefined ? {} : { maximum: max }) }),
});

/** The actions as agents get them. */
export const restTools = ({ actions, server }: Rest): ServiceTool[] =>
	Object.entries(actions).map(([name, action]) => ({
		name,
		title: plain(action.title, 200),
		description: action.description,
		inputSchema: {
			type: "object",
			properties: Object.fromEntries(Object.entries(action.inputs ?? {}).map(([key, one]) => [key, schemaOf(one)])),
			required: Object.entries(action.inputs ?? {}).flatMap(([key, { required }]) => (required ? [key] : [])),
			additionalProperties: false,
		},
		reads: action.group === "read",
		...(action.group === "read" ? {} : { group: action.group }),
		mark: createHash("sha256")
			.update(JSON.stringify([name, action, server]))
			.digest("base64url"),
	}));

/** The input is wrong, in words for the agent. Nothing went out. */
export class WrongInput extends Error {}

function checked(key: string, input: Input, value: unknown): string | number | boolean {
	const no = (why: string): never => {
		throw new WrongInput(`${key} ${why}`);
	};
	const { count, date, max, min, type, values } = input;
	if (type === "string") {
		if (typeof value !== "string") return no("is a text");
		if (values) return Object.hasOwn(values, value) ? value : no(`is one of ${Object.keys(values).join(", ")}`);
		if (date && !(/^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value).toJSON()?.startsWith(value)))
			return no("is a day as YYYY-MM-DD");
		const long = count ? counted(value, count) : value.length;
		if (long < (min ?? 0) || long > (max ?? MOST_INPUT))
			return no(`has ${min ?? 0} to ${max ?? MOST_INPUT} characters${count ? `, and this one ${long}` : ""}`);
		return value;
	}
	if (type === "boolean") return typeof value === "boolean" ? value : no("is true or false");
	if (typeof value !== "number" || !Number.isFinite(value) || (type === "integer" && !Number.isSafeInteger(value)))
		return no(type === "integer" ? "is a whole number" : "is a number");
	if (value < (min ?? -Infinity) || value > (max ?? Infinity)) return no(`is from ${min ?? "any"} to ${max ?? "any"}`);
	return value;
}

/** The request for a call, from its inputs. Throws `WrongInput` for anything the pack doesn't name. */
export function requestOf(rest: Rest, added: Pick<Added, "url">, tool: string, args: Record<string, unknown>) {
	const action = Object.hasOwn(rest.actions, tool) ? rest.actions[tool] : undefined;
	if (!action) throw new WrongInput("There is no such action");
	if (rest.server.onlyReads && action.method !== "GET") throw new WrongInput("Only reading is possible there");
	const inputs = action.inputs ?? {};
	const extra = Object.keys(args).find((key) => !Object.hasOwn(inputs, key));
	if (extra !== undefined) throw new WrongInput(`There is no input ${plain(extra, 60)}`);
	const query = new URLSearchParams(action.query ?? {});
	const body = structuredClone(action.body ?? {}) as Record<string, unknown>;
	const inPath = new Map<string, string>();
	for (const [key, input] of Object.entries(inputs)) {
		const given = Object.hasOwn(args, key) ? args[key] : undefined;
		if (given === undefined || given === null) {
			if (input.required) throw new WrongInput(`${key} is missing`);
			continue;
		}
		const plainly = checked(key, input, given);
		const value = input.values ? (input.values[String(plainly)] ?? "") : plainly;
		// Never a pattern of its own: what is put in may hold a `$`.
		const out = input.as === undefined ? value : input.as.split("{value}").join(String(value));
		const name = input.name ?? key;
		if (input.in === "query") query.append(name, String(out));
		else if (input.in === "path") {
			if (!/^[\w.~:-]{1,200}$/.test(String(out)) || /^\.+$/.test(String(out)))
				throw new WrongInput(`${key} is an id: letters, digits and - only`);
			inPath.set(key, encodeURIComponent(String(out)));
		} else {
			const names = name.split(".");
			const last = names.pop() ?? name;
			let into = body;
			for (const one of names) {
				if (!isRecord(into[one])) into[one] = {};
				into = into[one] as Record<string, unknown>;
			}
			into[last] = out;
		}
	}
	const base = baseOf(rest, added);
	const url = new URL(`${base}${action.path.replace(/\{(\w+)\}/g, (_all, key: string) => inPath.get(key) ?? "")}`);
	url.search = query.toString();
	return { action, url, body: action.method === "GET" || action.method === "DELETE" ? undefined : body };
}

async function textOf(response: Response): Promise<string | undefined> {
	const parts: Uint8Array[] = [];
	let size = 0;
	for await (const part of response.body ?? []) {
		size += part.byteLength;
		if (size > MOST_BYTES) return undefined;
		parts.push(part);
	}
	return new TextDecoder().decode(Buffer.concat(parts));
}

const said = (text: string, more: Record<string, unknown> = {}) => ({ content: [{ type: "text", text }], ...more });
const failed = (text: string) => said(text, { isError: true });

/** The service no longer takes the key. */
export class Refused extends Error {}

/** Sends one call and answers as an MCP tool does. `key` is never in what comes back. */
export async function sendRest(
	rest: Rest,
	added: Pick<Added, "url" | "title" | "header"> & Near,
	key: string,
	tool: string,
	args: Record<string, unknown>,
	signal?: AbortSignal,
): Promise<Record<string, unknown>> {
	let request: ReturnType<typeof requestOf>;
	try {
		request = requestOf(rest, added, tool, args);
	} catch (error) {
		if (error instanceof WrongInput) return failed(`${error.message}. Nothing was sent.`);
		throw error;
	}
	const { action, body, url } = request;
	const { title } = added;
	const reads = action.method === "GET";
	const unclear = failed(
		`It isn't clear whether ${title} did this. Don't call it again: tell the person to look there first.`,
	);
	const late = AbortSignal.timeout(ANSWER_MS);
	let response: Response;
	let text: string | undefined;
	try {
		response = await publicFetch(
			url,
			{
				method: action.method,
				headers: {
					...rest.server.headers,
					accept: rest.server.accept ?? "application/json",
					...(body ? { "content-type": "application/json" } : {}),
					...(key ? { [added.header.name]: `${added.header.before}${key}` } : {}),
				},
				...(body ? { body: JSON.stringify(body) } : {}),
				signal: signal ? AbortSignal.any([signal, late]) : late,
			},
			{ near: added.near === true, stays: true },
		);
		text = await textOf(response);
	} catch (error) {
		signal?.throwIfAborted();
		if (reads) throw error;
		return unclear;
	}
	if (response.status === 401) throw new Refused();
	if (!response.ok) {
		if (!reads && response.status >= 500) return unclear;
		// Its own words may repeat what was sent.
		const words = key && text?.includes(key) ? "" : plain(text, 300);
		return failed(`${title} answered ${response.status}${words ? `: ${words}` : ""}`);
	}
	if (text === undefined) return failed("The answer is too long. Ask for less at a time.");
	return answerOf(action, text, homeOf(rest, added));
}

/** The part of an answer that is passed on. */
export function answerOf({ answer }: RestAction, text: string, home: string): Record<string, unknown> {
	let data: unknown;
	try {
		data = text === "" ? {} : JSON.parse(text);
	} catch {
		return failed("The answer wasn't data.");
	}
	const kept = (one: unknown): unknown => {
		if (!isRecord(one)) return one;
		const { fields, link } = answer ?? {};
		const some = fields
			? Object.fromEntries(fields.flatMap((name) => (Object.hasOwn(one, name) ? [[name, one[name]]] : [])))
			: one;
		if (link === undefined) return some;
		const ids = new Map(spots(link).map((name) => [name, Object.hasOwn(one, name) ? one[name] : undefined]));
		if (![...ids.values()].every((id) => typeof id === "number" || typeof id === "string")) return some;
		const path = link.replace(/\{(\w+)\}/g, (_all, name: string) => encodeURIComponent(String(ids.get(name))));
		return { ...some, url: path.startsWith("https://") ? path : `${home}${path}` };
	};
	let out: Record<string, unknown>;
	if (answer?.items !== undefined) {
		const [list] = at(data, answer.items);
		if (!Array.isArray(list)) return failed("The answer isn't the list it should be.");
		const total = answer.total === undefined ? undefined : at(data, answer.total)[0];
		out = {
			items: list.slice(0, MOST_ITEMS).map(kept),
			...(typeof total === "number" ? { total } : {}),
			...(list.length > MOST_ITEMS ? { left_out: list.length - MOST_ITEMS } : {}),
		};
	} else {
		const one = answer?.thing === undefined ? data : at(data, answer.thing)[0];
		out = isRecord(one) ? (kept(one) as Record<string, unknown>) : { value: one ?? null };
	}
	const whole = JSON.stringify(out);
	if (whole.length > MOST_ANSWER) return failed("The answer is too long. Ask for less at a time.");
	return said(whole, { structuredContent: out });
}
