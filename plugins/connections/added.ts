// A service a person added: an MCP server somewhere on the web. All its server or a directory says of it is text by
// others: shown and passed on, never obeyed.
import { bool, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { ServiceId } from "./services.ts";

/** `none`: open to anyone. `oauth`: on the service's own page, where Pi registers itself. `key`: a key in a header. */
export const SignIn = oneOf("none", "oauth", "key");
export type SignIn = Static<typeof SignIn>;

/** Which header a key goes in, and what stands before it there. */
export const KeyHeader = obj({ name: str({ max: 100 }), before: str({ max: 40 }) });
export type KeyHeader = Static<typeof KeyHeader>;
export const BEARER: KeyHeader = { name: "Authorization", before: "Bearer " };

const ADDED = {
	service: ServiceId,
	title: str({ min: 1, max: 80 }),
	url: str({ min: 1, max: 2000 }),
	/** The name it had in the directory, `""` for one added by its address. */
	from: str({ max: 200 }),
	signIn: SignIn,
	header: KeyHeader,
};
/** As version 1 of the accounts kept it, and the things before them. Stays as it is: old stores are read with it. */
export const AddedV1 = obj(ADDED);
export const Added = obj({
	...ADDED,
	/** The pack whose actions it is used with, for a service without an MCP server. */
	pack: opt(str({ min: 1, max: 64 })),
	/** The person confirmed that this very host is in their own network. */
	near: opt(bool()),
});
export type Added = Static<typeof Added>;

/** Why a service can't be added. */
export const Unfit = oneOf(
	"wrongAddress",
	"notHttps",
	"notPublic",
	"notReached",
	"notMcp",
	"ownApp",
	"onlyOther",
	"builtIn",
);
export type Unfit = Static<typeof Unfit>;

/** One hit of a search: what the directory says, none of it checked. */
export const Found = obj({
	name: str(),
	about: str(),
	/** Its address in the directory. */
	domain: str(),
	/** Its MCP server, `""` when it has none Pi can use. */
	url: str(),
	header: KeyHeader,
	/** Whether the directory names a header for a key. */
	keyed: bool(),
});
export type Found = Static<typeof Found>;

/** A service Pi can use through a pack's own actions. */
export const PackService = obj({
	pack: str(),
	title: str(),
	/** Its address, `""` when everybody has one of their own. */
	url: str(),
	/** The sign-in may do more, but Pi only reads with it. */
	onlyReads: bool(),
});
export type PackService = Static<typeof PackService>;

/** What Pi found at an address: how to add it, or why it can't be. */
export const Offer = obj({ added: Added, unfit: str<Unfit | "">() });
export type Offer = Static<typeof Offer>;

export const hostOf = (url: string): string => URL.parse(url)?.host ?? "";

const HEADER = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
/** Headers that steer the request itself. */
const NOT_FOR_KEYS =
	/^(host|cookie|connection|content-.*|transfer-encoding|te|trailer|upgrade|expect|accept.*|origin|referer|mcp-.*|proxy-.*|sec-.*)$/i;
export const isKeyHeader = ({ before, name }: KeyHeader): boolean =>
	HEADER.test(name) && !NOT_FOR_KEYS.test(name) && /^[\x20-\x7e]*$/.test(before);

/**
 * Well-known services whose own server says an app like Pi may sign people in by itself (looked at on 2026-12-26).
 * HubSpot, Asana and Slack don't: they only take apps registered there by hand.
 */
export const FEATURED = [
	{ name: "Linear", domain: "linear.app", url: "https://mcp.linear.app/mcp" },
	{ name: "Notion", domain: "notion.com", url: "https://mcp.notion.com/mcp" },
	{ name: "Canva", domain: "canva.com", url: "https://mcp.canva.com/mcp" },
	{ name: "monday", domain: "monday.com", url: "https://mcp.monday.com/mcp" },
] as const;
