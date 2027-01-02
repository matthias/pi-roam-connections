// The page of an app at Executor, in a frame that holds nothing of Pi's (`server/pages.ts`). It asks for its app's tools
// here. What changes something waits for the person's yes, once for each version of the app in this browser.
import { Button, Notice } from "@earendil-works/elanor-react";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { AppBehind, Connection, PageAddress } from "../contract.ts";
import { PAGE_CHANNEL } from "../flows.ts";
import { isRecord } from "../json.ts";
import { messages } from "../messages.ts";
import { visible } from "../pack.ts";
import type { Manage } from "./places.ts";
import styles from "./styles.module.css";

/** What a page gets of the look around it: each is worked out here, since a frame sees none of Pi's styles. */
const COLORS = {
	"--pi-background": "--semantic-color-background-canvas",
	"--pi-text": "--semantic-color-text-primary",
	"--pi-quiet": "--semantic-color-text-secondary",
	"--pi-border": "--semantic-color-border-secondary",
	"--pi-hover": "--semantic-color-background-fill-ghost-neutral-hover",
	"--pi-fill": "--semantic-color-background-fill-secondary",
	"--pi-selected": "--semantic-color-background-fill-ghost-neutral-active",
	"--pi-strong": "--semantic-color-background-fill-primary",
	"--pi-on-strong": "--semantic-color-text-on-primary-fill",
	"--pi-warning": "--semantic-color-text-warning",
} as const;

function lookAround(at: HTMLElement) {
	const probe = document.createElement("span");
	probe.hidden = true;
	at.append(probe);
	const look: Record<string, string> = {};
	for (const [name, token] of Object.entries(COLORS)) {
		probe.style.color = `var(${token})`;
		look[name] = getComputedStyle(probe).color;
	}
	probe.style.font = "var(--semantic-typography-ui-primary)";
	probe.style.borderRadius = "var(--semantic-dimension-radius-small, 6px)";
	const { borderRadius, colorScheme, font } = getComputedStyle(probe);
	look["--pi-font"] = font;
	look["--pi-radius"] = borderRadius;
	probe.remove();
	return { look, scheme: colorScheme };
}

interface Face {
	readonly family: string;
	readonly style: string;
	readonly weight: string;
	readonly unicodeRange: string;
	readonly data: ArrayBuffer;
}
/** Every rule of a sheet, also those inside `@layer` and the like. Another site's sheet can't be read. */
function rulesOf(sheet: { readonly cssRules: CSSRuleList }): CSSRule[] {
	try {
		return [...sheet.cssRules].flatMap((rule) =>
			"cssRules" in rule && !(rule instanceof CSSStyleRule) ? rulesOf(rule as CSSGroupingRule) : [rule],
		);
	} catch {
		return [];
	}
}
/** The font files Pi itself is drawn with: a page may load nothing, so they are handed to it. */
async function facesOf(font: string): Promise<Face[]> {
	const plain = (name: string) => name.trim().replace(/^["']|["']$/g, "");
	const loaded = [...document.fonts].filter(
		({ family, status }) => status === "loaded" && font.includes(plain(family)),
	);
	const rules = [...document.styleSheets].flatMap((sheet) =>
		rulesOf(sheet).flatMap((rule) => (rule instanceof CSSFontFaceRule ? [{ rule, base: sheet.href }] : [])),
	);
	const found = rules.flatMap(({ base, rule: { style } }) => {
		const family = plain(style.getPropertyValue("font-family"));
		const is = (name: string, usual: string) => style.getPropertyValue(name) || usual;
		const face = {
			family,
			style: is("font-style", "normal"),
			weight: is("font-weight", "400"),
			unicodeRange: is("unicode-range", "U+0-10FFFF"),
		};
		const address = /url\(["']?([^"')]+)["']?\)/.exec(style.getPropertyValue("src"))?.[1];
		const used = loaded.some(
			(one) => plain(one.family) === family && one.style === face.style && one.unicodeRange === face.unicodeRange,
		);
		return address && used ? [{ face, url: new URL(address, base ?? document.baseURI).href }] : [];
	});
	const faces = found.slice(0, 12).map(async ({ face, url }) => {
		try {
			const got = await fetch(url);
			return got.ok ? [{ ...face, data: await got.arrayBuffer() }] : [];
		} catch {
			return [];
		}
	});
	return (await Promise.all(faces)).flat();
}

/** What a page asks for. It is anybody's code: nothing in it counts before it was looked at. */
interface Call {
	readonly id: number;
	readonly tool: string;
	readonly input: Record<string, never>;
	readonly from: Window;
}
/** How long a page may take over its first answers before it is shown as it is. */
const FIRST_MS = 8_000;
/** What shows from the press until the page is there with what it holds. */
export function Opening({ name }: { readonly name: string }) {
	const { t } = useMessages(messages);
	return <output className={styles.opening}>{t("pageOpening", name)}</output>;
}
const pageKey = (app: string) => `${PAGE_CHANNEL}:has-page:${app}`;
/** Whether an app had a page when this browser last saw it. Executor takes seconds to say it again. */
export const hadPage = (app: string): boolean | undefined => {
	const had = localStorage.getItem(pageKey(app));
	return had === null ? undefined : had === "yes";
};
export const keepPage = (app: string, has: boolean) => localStorage.setItem(pageKey(app), has ? "yes" : "no");

const sureOf = ({ account, app }: { readonly account: string; readonly app: string }) =>
	`${PAGE_CHANNEL}:${account}:${app}`;

export function AppPage({
	account,
	app,
	focused = false,
	manage,
	sure: there = true,
}: {
	readonly account: Connection["account"];
	readonly app: AppBehind;
	/** Whether its keys work right away. */
	readonly focused?: boolean;
	readonly manage: Manage;
	/** `false` while nobody knows whether it has a page: that it can't be opened is then no news yet. */
	readonly sure?: boolean;
}) {
	const { t } = useMessages(messages);
	const opening = useAction(manage);
	const calling = useAction(manage);
	const box = useRef<HTMLDivElement>(null);
	const frame = useRef<HTMLIFrameElement>(null);
	const [page, setPage] = useState<PageAddress>();
	const [shown, setShown] = useState(false);
	const [asking, setAsking] = useState<readonly Call[]>([]);
	const [broke, setBroke] = useState("");
	/** Kept here: `useAction` forgets it once Pi reaches the account anew, and the page would seem to open forever. */
	const [failed, setFailed] = useState("");
	const loads = useRef(0);
	const busy = useRef(0);
	const showing = useRef<ReturnType<typeof setTimeout>>(undefined);
	const dressed = useRef<{ readonly to?: Window; readonly key: string }>({ key: "" });
	const at = { account, app: app.id };

	/** Shows the page a moment from now, unless it asks for something first: one change for the eye instead of three. */
	const showIn = (ms: number) => {
		clearTimeout(showing.current);
		showing.current = setTimeout(() => setShown(true), ms);
	};
	useEffect(() => () => clearTimeout(showing.current), []);

	const open = useEffectEvent(async () => {
		clearTimeout(showing.current);
		busy.current = 0;
		setShown(false);
		setAsking([]);
		setBroke("");
		setFailed("");
		const result = await opening.overlap((ctx) => manage.openPage(at, ctx));
		loads.current = 0;
		if (result.kind === "done") setPage(result.value);
		else setFailed(result.error);
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: opened anew for another app.
	useEffect(() => void open(), [account, app.id]);

	const post = (to: Window, message: object) => {
		// A frame loaded since gets no answer to what it never asked.
		if (frame.current?.contentWindow === to) to.postMessage({ channel: PAGE_CHANNEL, ...message }, "*");
	};
	const dress = useEffectEvent(() => {
		const to = frame.current?.contentWindow;
		if (!to || !box.current) return;
		const around = lookAround(box.current);
		post(to, { kind: "look", ...around });
		const font = around.look["--pi-font"] ?? "";
		const key = `${loads.current} ${font}`;
		if (dressed.current.to === to && dressed.current.key === key) return;
		dressed.current = { to, key };
		void facesOf(font).then((faces) => post(to, { kind: "fonts", faces }));
	});
	const ask = async (call: Call, sure: boolean) => {
		const { from, id, input, tool } = call;
		busy.current += 1;
		if (!shown) showIn(FIRST_MS);
		const result = await calling.overlap((ctx) => manage.askPage({ ...at, tool, input, sure }, ctx));
		// A page that was opened anew meanwhile counts for itself.
		if (frame.current?.contentWindow === from) {
			busy.current -= 1;
			if (busy.current <= 0) showIn(50);
		}
		const answer = result.kind === "done" ? result.value : undefined;
		if (answer?.kind === "ask") return setAsking((all) => [...all, call]);
		if (answer?.kind === "done") return post(from, { kind: "answer", id, ok: true, value: answer.value });
		const problem =
			answer?.kind === "failed"
				? answer.problem
				: answer?.kind === "never"
					? t("pageNever", tool)
					: result.kind === "failed"
						? result.error
						: t("pageNot");
		post(from, { kind: "answer", id, ok: false, problem });
	};
	const heard = useEffectEvent(({ data, source }: MessageEvent) => {
		const from = frame.current?.contentWindow;
		if (!from || source !== from || !isRecord(data) || data.channel !== PAGE_CHANNEL) return;
		if (data.kind === "ready") {
			dress();
			showIn(busy.current > 0 ? FIRST_MS : 250);
		}
		if (data.kind === "broke" && typeof data.problem === "string") {
			setBroke(data.problem.slice(0, 500));
			showIn(0);
		}
		const { id, input, tool } = data;
		if (data.kind === "call" && typeof id === "number" && typeof tool === "string" && isRecord(input))
			void ask({ id, tool, input: input as Record<string, never>, from }, isSure());
	});
	// As it loads, the page says once that it is there: nothing may come before this listens.
	useLayoutEffect(() => {
		const hear = (event: MessageEvent) => heard(event);
		window.addEventListener("message", hear);
		// Another theme, or the same one light and dark.
		const themes = new MutationObserver(() => dress());
		for (const one of [document.documentElement, document.body, document.head])
			themes.observe(one, { attributes: true, childList: one === document.head });
		const dark = matchMedia("(prefers-color-scheme: dark)");
		const changed = () => dress();
		dark.addEventListener("change", changed);
		return () => {
			window.removeEventListener("message", hear);
			themes.disconnect();
			dark.removeEventListener("change", changed);
		};
	}, []);

	// Pi gives the keys to the view as a whole when it opens one: here they belong to the page in it.
	useEffect(() => {
		if (!focused || !shown) return;
		const pass = () => {
			const at = document.activeElement;
			if (at === document.body || (at !== frame.current && at?.contains(frame.current))) frame.current?.focus();
		};
		pass();
		document.addEventListener("focusin", pass);
		return () => document.removeEventListener("focusin", pass);
	}, [focused, shown]);

	const isSure = () => page !== undefined && localStorage.getItem(sureOf(at)) === page.version;
	const answer = (yes: boolean) => {
		if (yes && page) localStorage.setItem(sureOf(at), page.version);
		setAsking([]);
		for (const call of asking)
			if (yes) void ask(call, true);
			else post(call.from, { kind: "answer", id: call.id, ok: false, problem: t("pageNot") });
		frame.current?.focus();
	};
	return (
		<div className={styles.appPage} ref={box}>
			{failed && there ? (
				<>
					<ErrorLine text={failed} />
					<div className={styles.actions}>
						<Button hierarchy="secondary" onClick={() => void open()}>
							{t("retry")}
						</Button>
					</div>
				</>
			) : null}
			{page ? (
				<iframe
					data-shown={shown}
					key={page.url}
					// Moved on the page, a frame loads again, and its address is good for one load only.
					onLoad={() => {
						loads.current += 1;
						if (loads.current > 1) void open();
					}}
					ref={frame}
					referrerPolicy="no-referrer"
					// Without forms, not even the submit a page handles itself would come; they still go nowhere (`form-action`).
					sandbox="allow-scripts allow-forms"
					src={page.url}
					title={app.title}
				/>
			) : null}
			{shown || (failed && there) ? null : <Opening name={app.title} />}
			{asking.length > 0 ? (
				<Notice.Root semantic="information">
					<Notice.Icon />
					<Notice.Title>
						{t("pageAsks", app.title, [...new Set(asking.map(({ tool }) => visible(tool)))].join(", "))}
					</Notice.Title>
					<div className={styles.actions}>
						<Button hierarchy="secondary" onClick={() => answer(false)}>
							{t("notNow")}
						</Button>
						<Button hierarchy="primary" onClick={() => answer(true)}>
							{t("pageLet")}
						</Button>
					</div>
				</Notice.Root>
			) : null}
			{broke ? <ErrorLine text={t("pageBroke", visible(broke))} /> : null}
		</div>
	);
}
