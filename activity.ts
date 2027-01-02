// A line of the log: who did what where, and how it ended. Never what was in it.
import { type Brand, EpochMs, obj, oneOf, type Static, str } from "@earendil-works/pi-roam/v1";
import { DecidedBy, Rule } from "./rules.ts";

export type CallId = Brand<string, "wizards.connections.call">;
export const CallId = str<CallId>();

/** One signed-in account of a service. */
export type AccountId = Brand<string, "wizards.connections.account">;
export const AccountId = str<AccountId>();

/**
 * `asked`: a person hasn't answered Pi's question yet. `service`: they haven't answered the service's. `running`: it
 * went out; one that stays so was cut off, and nobody knows whether it was done. `unclear`: the same, for a mail whose
 * sending broke off. `changed`: the mail was another one than the person said yes to, so it didn't go out.
 */
export const Outcome = oneOf(
	"asked",
	"running",
	"service",
	"done",
	"failed",
	"refused",
	"declined",
	"unanswered",
	"unclear",
	"changed",
);
export type Outcome = Static<typeof Outcome>;

export const Who = oneOf("person", "agent", "wizard", "server");
export type Who = Static<typeof Who>;

export const Line = obj({
	line: CallId,
	at: EpochMs,
	who: Who,
	/** The person's or the wizard's id, `""` for others. */
	id: str(),
	/** The session it happened in, `""` for none. */
	session: str(),
	service: str(),
	/** Which account it was for, `""` in lines from before accounts. */
	account: str<AccountId | "">(),
	/** `""` for a tool agents never get: that name may be anything. */
	tool: str(),
	/** `""` as `tool`. */
	kind: str(),
	rule: Rule,
	by: DecidedBy,
	outcome: Outcome,
});
export type Line = Static<typeof Line>;

/** How long a line is kept, and how many an account keeps at most. */
export const KEPT_DAYS = 90;
export const KEPT_LINES = 500;

/** Whether the account was used: the call went out, as far as Pi knows. */
export const isUse = (outcome: Outcome): boolean =>
	outcome === "done" || outcome === "running" || outcome === "unclear";
/** The day a moment falls on, where this runs, as `2027-01-31`. */
export const dayOf = (at: number): string => {
	const day = new Date(at);
	const two = (part: number) => String(part).padStart(2, "0");
	return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
};
/** Noon of such a day: no change of the clocks moves it to another one. */
export const noonOf = (day: string): number => new Date(`${day}T12:00:00`).getTime();
/** How many days ago that was, 0 for today. */
export const daysSince = (day: string, now: number = Date.now()): number =>
	Math.max(0, Math.round((noonOf(dayOf(now)) - noonOf(day)) / (24 * 60 * 60 * 1000)));
