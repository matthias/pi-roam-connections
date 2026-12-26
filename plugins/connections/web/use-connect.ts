// Connecting one account from this page: the press opens the provider's page at once, and the sign-in is followed here
// until it is handed over. Pi's own sign-in form isn't used: it shows a step to press for each thing this does by itself.
// A person has one sign-in at a time, seen in every window they have open: only the one started here counts.
import type { Context, Ctx, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { type AttemptId, CredentialSignIn } from "@earendil-works/pi-roam/v1/auth";
import { useAction, useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { AccountId } from "../activity.ts";
import type { Added } from "../added.ts";
import { SIGN_IN_PROBLEMS, type SignInProblemKey, signInProblemOf } from "../problems.ts";
import type { ServiceId } from "../services.ts";
import { type At, managed, settled } from "./places.ts";

/** What to connect, and where it goes. */
export interface Wanted {
	readonly at: At;
	readonly service: ServiceId;
	/** The account to sign in to again; left out, a new one. */
	readonly account?: AccountId;
	/** An added service to add first. */
	readonly added?: Added;
	/** The file of a client to use from now on. */
	readonly client?: string;
	/** An added service's key. */
	readonly key?: string;
	/** Asks to send as well. Once that is allowed, agents may ask to: Pi's own card comes first each time. */
	readonly sending?: boolean;
}
export interface Connecting {
	/** What is being connected, with the provider's page once there is one. */
	readonly now: (Wanted & { readonly url: string | undefined }) | undefined;
	readonly problem: (Wanted & { readonly why: SignInProblemKey }) | undefined;
	/** Call it in the press itself, or the browser won't open the page. */
	start(wanted: Wanted): void;
	/** The address the browser ended on, for when it couldn't load it. */
	paste(address: string): void;
	cancel(): void;
}
type Place = Exclude<At, { kind: "new" }>;
interface Started {
	readonly wanted: Wanted;
	readonly attempt?: AttemptId;
	readonly place?: Place;
	/** A service this very try added: it goes again when the try ends without a sign-in. */
	readonly fresh?: AccountId;
}

/** The reason inside a refusal's words. */
const reasonIn = (words: string) => SIGN_IN_PROBLEMS.find((key) => words.includes(key)) ?? "unfinished";

export function useConnect(onDone: (wanted: Wanted, place: Place) => void): Connecting {
	const host = useHost<PiRoamPrincipal>();
	const hold = useHeld(CredentialSignIn, {}, ["attempt"]);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const sign = held?.plain;
	const action = useAction();
	const side = useAction(held);
	const [started, setStarted] = useState<Started>();
	const [problem, setProblem] = useState<Connecting["problem"]>();
	const tab = useRef<Window | null>(null);
	const secret = useRef<string | undefined>(undefined);
	/** Tells a start that was cancelled while it was out from the one that counts. */
	const turn = useRef(0);
	const handled = useRef("");

	const seen = held?.data.attempt;
	const attempt = seen && seen.attempt === started?.attempt ? seen : undefined;
	const url = attempt?.notices.find((notice) => notice.type === "auth_url")?.url;
	const prompt = attempt?.status === "working" ? attempt.prompt : null;
	const root = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
		action.overlap((context: Context) => host.root(fn, context));

	const undo = ({ fresh, place }: Pick<Started, "fresh" | "place">) => {
		if (fresh && place) void root(async (ctx) => (await managed(place, ctx)).disconnect({ account: fresh }, ctx));
	};
	const over = (why?: SignInProblemKey) => {
		secret.current = undefined;
		// Still blank: the provider's page never came. Once it did, the tab is the person's.
		if (tab.current) tab.current.close();
		tab.current = null;
		if (started && why) {
			undo(started);
			if (why !== "stopped") setProblem({ ...started.wanted, why });
		}
		setStarted(undefined);
	};
	const stop = (id: AttemptId) => void side.overlap((ctx: Context) => sign!.cancel({ attempt: id }, ctx));

	const follow = useEffectEvent(() => {
		if (!attempt || !sign || !started?.place) return;
		const { place, wanted } = started;
		if (url && tab.current) {
			if (!tab.current.closed) tab.current.location.href = url;
			tab.current = null;
		}
		const step = `${attempt.attempt} ${prompt?.prompt ?? attempt.status}`;
		if (handled.current === step) return;
		if (prompt?.type === "secret") {
			handled.current = step;
			const value = secret.current ?? "";
			secret.current = undefined;
			void side.overlap((ctx) => sign.answer({ prompt: prompt.prompt, value }, ctx));
		} else if (attempt.status === "done") {
			handled.current = step;
			void root(async (ctx) => {
				const manage = await managed(place, ctx);
				const account = await manage.signIn({ attempt: attempt.attempt }, ctx);
				if (wanted.sending) await manage.setRule({ account, kind: "send", rule: "ask" }, ctx);
			}).then((result) => {
				if (result.kind === "failed") return over(reasonIn(result.error));
				over();
				onDone(wanted, place);
			});
		} else if (attempt.status === "ended") {
			handled.current = step;
			const { said } = attempt.failure;
			over(signInProblemOf(said.kind === "theirs" ? said.text : ""));
		}
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: each step of the sign-in is looked at once.
	useEffect(() => follow(), [attempt?.status, prompt?.prompt, url]);

	const leave = useEffectEvent(() => {
		turn.current++;
		tab.current?.close();
		if (attempt?.status === "working") stop(attempt.attempt);
		if (started) undo(started);
	});
	useEffect(() => () => leave(), []);

	const start = (wanted: Wanted) => {
		if (!sign) return;
		const { account, added, at, client, key, sending, service } = wanted;
		const mine = ++turn.current;
		const open = added?.signIn === "none" && account === undefined;
		const method = client !== undefined ? "client" : key !== undefined ? "key" : sending ? "send" : "page";
		tab.current?.close();
		tab.current = open || method === "key" ? null : window.open("about:blank", "_blank");
		// The provider's page gets no handle on this one.
		if (tab.current) tab.current.opener = null;
		secret.current = client ?? key;
		setProblem(undefined);
		// What is kept for showing never holds a secret.
		const shown: Wanted = {
			at,
			service,
			...(account ? { account } : {}),
			...(added ? { added } : {}),
			...(sending ? { sending } : {}),
		};
		setStarted({ wanted: shown });
		void root(async (ctx): Promise<Omit<Started, "wanted">> => {
			const place = await settled(at, ctx);
			const manage = await managed(place, ctx);
			const fresh = added && account === undefined ? await manage.add(added, ctx) : undefined;
			if (open) return { place };
			const to = account ?? fresh;
			try {
				const attempt = await manage.startSignIn({ service, method, ...(to ? { account: to } : {}) }, ctx);
				return { place, attempt, ...(fresh ? { fresh } : {}) };
			} catch (error) {
				if (fresh) await manage.disconnect({ account: fresh }, ctx);
				throw error;
			}
		}).then((result) => {
			if (turn.current !== mine) {
				if (result.kind !== "done") return;
				if (result.value.attempt) stop(result.value.attempt);
				undo(result.value);
			} else if (result.kind !== "done") {
				over();
				setProblem({ ...shown, why: "unfinished" });
			} else if (result.value.attempt) setStarted({ wanted: shown, ...result.value });
			else {
				over();
				if (result.value.place) onDone(shown, result.value.place);
			}
		});
	};

	return {
		now: started && { ...started.wanted, url },
		problem,
		start,
		paste: (address) => {
			if (prompt?.type === "manual_code")
				void side.overlap((ctx) => sign!.answer({ prompt: prompt.prompt, value: address }, ctx));
		},
		cancel: () => {
			turn.current++;
			if (attempt) stop(attempt.attempt);
			over("stopped");
		},
	};
}
