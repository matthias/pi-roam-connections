// The page of an app at Executor, shown inside Pi. Somebody's agent wrote it, so it gets nothing of Pi's: it runs in a
// frame with an origin of its own, loads nothing from anywhere, and reaches the tools of its own app only, by asking
// the view around it (`web/app-page.tsx`).
import { type Ctx, contribute, type FacetHost, forbidden, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { Http } from "@earendil-works/pi-roam/v1/server";
import { SignIns as PiSignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { PAGE_CHANNEL } from "../flows.ts";
import { connectionsPlugin } from "../plugin.ts";
import { random } from "./come-back.ts";

export const PAGE_FILE = "page/index.html";
const PATH = connectionsPlugin.route("page");
/** An address is good for one load, soon after it was asked for. */
const WAITS_MS = 60_000;
const MOST_WAITING = 50;

interface File {
	readonly path: string;
	readonly content?: unknown;
}
/** What is wrong with a page, for whoever wrote it. */
export class PageProblem extends Error {}

const attribute = (tag: string, name: string): string | undefined => {
	const [, double, single, bare] =
		new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag) ?? [];
	return double ?? single ?? bare;
};

/** The page as one text, its styles and scripts put in, or `undefined` for an app without one. */
export function pageIn(files: readonly File[]): string | undefined {
	const textOf = (path: string) => {
		const found = files.find((file) => file.path === path)?.content;
		return typeof found === "string" ? found : undefined;
	};
	const html = textOf(PAGE_FILE);
	if (html === undefined) return undefined;
	const beside = (address: string): string => {
		const path = `page/${address.replace(/^\.\//, "")}`;
		const text = /^[\w./-]+$/.test(address) ? textOf(path) : undefined;
		if (text === undefined)
			throw new PageProblem(
				`${PAGE_FILE} wants "${address.slice(0, 200)}", which isn't a file in page/. A page loads nothing from elsewhere.`,
			);
		return text;
	};
	const scripts: string[] = [];
	const own = html
		.replace(/<link\b[^>]*>/gi, (tag) => {
			const href = attribute(tag, "href");
			if (!/\bstylesheet\b/i.test(attribute(tag, "rel") ?? "") || href === undefined) return tag;
			return `<style>${beside(href).replace(/<\/style/gi, "<\\/style")}</style>`;
		})
		.replace(/<script\b[^>]*>\s*<\/script>/gi, (tag) => {
			const src = attribute(tag, "src");
			if (src === undefined) return tag;
			scripts.push(
				beside(src)
					.replace(/<\/script/gi, "<\\/script")
					.replace(/<!--/g, "<\\!--"),
			);
			return "";
		});
	// At the end, where all of the page is there for them, one after the other.
	return `${own}${scripts.map((code) => `<script>${code}\n</script>`).join("")}`;
}

/** `pi.call(tool, input)` for the page, and Pi's colors and type as `--pi-*`. Before the page's own scripts. */
const BRIDGE = `(() => {
	const channel = ${JSON.stringify(PAGE_CHANNEL)};
	const post = (message) => parent.postMessage({ channel, ...message }, "*");
	const waiting = new Map();
	let count = 0;
	const call = (tool, input = {}) => new Promise((resolve, reject) => {
		const id = ++count;
		waiting.set(id, { resolve, reject });
		try { post({ kind: "call", id, tool: String(tool), input: JSON.parse(JSON.stringify(input)) }); }
		catch (error) { waiting.delete(id); reject(error); }
	});
	addEventListener("message", ({ data, source }) => {
		if (source !== parent || data?.channel !== channel) return;
		if (data.kind === "look") {
			const { style } = document.documentElement;
			for (const [name, value] of Object.entries(data.look)) style.setProperty(name, value);
			style.colorScheme = data.scheme;
		}
		if (data.kind === "fonts")
			for (const { data: file, family, ...rest } of data.faces) {
				const face = new FontFace(family, file, rest);
				document.fonts.add(face);
				face.load().catch(() => {});
			}
		if (data.kind === "answer" && waiting.has(data.id)) {
			const { reject, resolve } = waiting.get(data.id);
			waiting.delete(data.id);
			if (data.ok) resolve(data.value); else reject(new Error(data.problem));
		}
	});
	Object.defineProperty(globalThis, "pi", { value: Object.freeze({ call }) });
	const broke = (error) => post({ kind: "broke", problem: String(error?.message ?? error).slice(0, 500) });
	addEventListener("error", (event) => broke(event.error ?? event.message));
	addEventListener("unhandledrejection", (event) => broke(event.reason));
	post({ kind: "ready" });
})();`;
/** What a page has before its own styles say otherwise. */
const BASE = `html { background: var(--pi-background); color: var(--pi-text); font: var(--pi-font); } body { margin: 0; }`;

const CSP = [
	"default-src 'none'",
	"script-src 'unsafe-inline'",
	"style-src 'unsafe-inline'",
	"img-src data: blob:",
	"font-src data:",
	"media-src data: blob:",
	"base-uri 'none'",
	"form-action 'none'",
	"sandbox allow-scripts allow-forms",
].join("; ");

/** Ours goes before all but the doctype, or the page would be in quirks mode. */
function withBridge(html: string): string {
	const ours = `<script>${BRIDGE}</script><style>${BASE}</style>`;
	const at = /^(?:\s|<!--[\s\S]*?-->)*<!doctype\s+html\b[^>]*>/i.exec(html)?.[0].length ?? 0;
	return `${html.slice(0, at)}${ours}${html.slice(at)}`;
}

const waiting = new Map<string, { readonly html: string; readonly until: number }>();

/** An address that shows `html` once, to the person who asked. */
export async function addressFor(html: string, ctx: Ctx<PiRoamPrincipal>): Promise<string> {
	const { principal } = ctx;
	if (principal?.kind !== "person" || principal.signIn === undefined)
		throw forbidden("connections: only a person opens an app's page");
	const now = Date.now();
	for (const [key, { until }] of waiting) if (until < now || waiting.size >= MOST_WAITING) waiting.delete(key);
	const key = random();
	waiting.set(key, { html, until: now + WAITS_MS });
	const signIns = await ctx.get(PiSignIns, {});
	return (await signIns.urlToken({ signIn: principal.signIn, path: `${PATH}/${key}` }, ctx)).url;
}

export function servePages(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, connectionsPlugin.id("pages"), (self) => {
		self.contribute(Http, {
			csp: { "frame-src": ["'self'"] },
			routes: {
				[`GET ${PATH}/:key`]: {
					handler: async ({ framer, params }) => {
						const key = String(params.key);
						const found = waiting.get(key);
						waiting.delete(key);
						if (!found || found.until < Date.now()) return { kind: "error", status: 404 };
						return {
							kind: "html",
							body: withBridge(found.html),
							headers: {
								"Content-Security-Policy": `${CSP}; frame-ancestors 'self'${framer === undefined ? "" : ` ${framer}`}`,
								...(framer === undefined ? { "X-Frame-Options": "SAMEORIGIN" } : {}),
							},
						};
					},
				},
			},
		});
	});
}
