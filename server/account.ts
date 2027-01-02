// Accounts at work: what each service offers, and every request to a service.
import {
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	type Ctx,
	type contribute,
	epochNow,
	invalid,
	lit,
	map,
	method,
	nul,
	obj,
	oneOf,
	opt,
	PersonId,
	type SessionId,
	str,
	union,
	unknown,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { OneThing, RequestOutcomeOf } from "@earendil-works/pi-roam/v1/server";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import { AccountId, type CallId } from "../activity.ts";
import type { Added } from "../added.ts";
import { Packs } from "../contract.server.ts";
import {
	AppFound,
	AppSignIn,
	CallArgs,
	Caller,
	CallRound,
	Calls,
	Connection,
	type ConnectionsId,
	Flow,
	FlowRun,
	FlowSchedule,
	Json,
	PageAnswer,
	PersonalKind,
	type ServiceTool,
	sessionIn,
} from "../contract.ts";
import { isFlowTool } from "../flows.ts";
import { readingWith } from "../lasting.ts";
import { mailIn } from "../mail.ts";
import { messages } from "../messages.ts";
import { forGoogle, NEW_FILE } from "../new-file.ts";
import type { Card } from "../pack.ts";
import { connectionsPlugin } from "../plugin.ts";
import { Rule } from "../rules.ts";
import { type BuiltInId, builtIn, moreScope, SERVICES, titleOf } from "../services.ts";
import { AddedCalls, Closed, listAdded, NotGranted, type Opens, type OwnTools, ToolChanged, wordsOf } from "./added.ts";
import { Alone } from "./alone.ts";
import { type AccountRow, Book, isPaused, PERSONAL, PlaceId, secretThing } from "./book.ts";
import { callThrough } from "./calls.ts";
import { changeCard } from "./change-card.ts";
import { type FileToSave, saveToDrive } from "./drive-save.ts";
import { Earlier } from "./earlier.ts";
import { addApp, appsOf, findApps, isExecutor, type SeenApp, seenAt, signedInAt, signInAt } from "./executor.ts";
import { ServiceError, SignInGone, Unauthorized, Unclear } from "./failures.ts";
import { Granted } from "./granted.ts";
import { Known } from "./known.ts";
import { Log } from "./log.ts";
import type { AddedCredential } from "./oauth.ts";
import { OpenCalls } from "./open-calls.ts";
import { renewWithApp, runsOut } from "./own-app.ts";
import { cardOf, infoOf, type Pack, packFor, packForBuiltIn, under, viewOf } from "./packs.ts";
import { type Credential, isFresh, PROVIDERS } from "./providers.ts";
import {
	FLOW_TOOLS,
	flowsAt,
	NotDone,
	pageAt,
	pageCall,
	removeFlow,
	startFlow,
	stopFlow,
	timeFlow,
} from "./workflows.ts";
import { packsFor, Written } from "./written.ts";

type FacetHost = Parameters<typeof contribute>[0];

/** How saving a file went. `allow`: the person hasn't let Pi save there yet. `unclear`: nobody knows whether it is there. */
const Saved = union([
	obj({ state: lit("saved"), name: str(), url: str() }),
	obj({ state: oneOf("allow", "again", "unclear") }),
	obj({ state: lit("failed"), says: str() }),
]);

/** One place's accounts at work, or all personal ones: who may see or use which is for whoever holds this to decide. */
export const Accounts = connectionsPlugin.local("link", {
	version: 1,
	params: { place: PlaceId },
	members: {
		connections: arr(Connection),
		/** The one way to a service (`calls.ts`). */
		call: method(obj({ by: Caller, call: CallArgs }), CallRound),
		/**
		 * Saves a file (`FileToSave`) to a Google Drive, for the person who pressed it: the account is theirs alone.
		 * `save-route.ts` is its only caller, and no agent's call gets here.
		 */
		saveFile: method(obj({ person: PersonId, account: AccountId, file: unknown() }), Saved),
		reconnect: method(obj({ account: AccountId }), nul()),
		/** The text of a pack's skill. */
		skill: method(obj({ id: str() }), str()),
		setToolRule: method(obj({ account: AccountId, tools: arr(str()), rule: Rule }), nul()),
		// What a person does with the apps behind an account (`executor.ts`): never for an agent.
		refreshApps: method(obj({ account: AccountId }), nul()),
		findApps: method(obj({ account: AccountId, words: str() }), arr(AppFound)),
		addApp: method(obj({ account: AccountId, entry: str(), name: str() }), str()),
		signInApp: method(obj({ account: AccountId, app: str(), for: str(), again: opt(str()) }), AppSignIn),
		appSignedIn: method(obj({ account: AccountId, id: str() }), oneOf("waiting", "done", "over")),
		flows: method(obj({ account: AccountId, app: opt(str()) }), arr(Flow)),
		startFlow: method(obj({ account: AccountId, app: str(), workflow: str(), input: map(Json) }), FlowRun),
		stopFlow: method(obj({ account: AccountId, app: str(), run: str() }), FlowRun),
		timeFlow: method(obj({ account: AccountId, app: str(), schedule: str(), on: bool() }), FlowSchedule),
		removeFlow: method(obj({ account: AccountId, app: str() }), nul()),
		pageOf: method(obj({ account: AccountId, app: str() }), obj({ html: str(), version: str() })),
		askPage: method(obj({ account: AccountId, app: str(), tool: str(), input: map(Json), sure: bool() }), PageAnswer),
	},
});

/** How long an agent waits for Pi to see what it just changed at Executor. */
const LOOK_MS = 20_000;
const packed = (pack: Pack | undefined): Pick<Connection, "pack"> => (pack ? { pack: infoOf(pack) } : {});

/** The most accounts one place, or all people together, are read with. */
const MOST = 5000;

export const encode = (credential: Credential | AddedCredential) =>
	new TextEncoder().encode(JSON.stringify(credential));
export const decode = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes)) as Credential;

/** Tools of Pi's own that a service gets. */
const ownOf = (added: Added): OwnTools | undefined => (isExecutor(added) ? FLOW_TOOLS : undefined);
const isFlow = (added: Added, tool: string): boolean => isExecutor(added) && isFlowTool(tool);

type Status = Pick<Connection, "status" | "problem" | "tools" | "sends" | "apps">;
const OFF: Status = { status: "off", problem: "", tools: [] };
const AGAIN: Status = { status: "again", problem: "", tools: [] };

export function serveAccounts(host: FacetHost): void {
	host.serve(Calls, ({ connections }, self) => {
		const accounts = self.get(Accounts, { place: connections });
		return { call: (args, ctx) => accounts.call(args, ctx) };
	});
	host.serve(Accounts, ({ place }, self) => {
		const book = self.get(Book, {});
		const rows = self.liveQuery(book.accounts.ofPlace, { place }, { first: MOST });
		const personal = self.get(OneThing, { kind: PersonalKind.name }).thing;
		const thing = () => secretThing(place, personal.value);
		const secrets = self.get(Secrets, {});
		const log = self.get(Log, {});
		const granted = self.get(Granted, {});
		const packs = self.registry(Packs);
		/** The connectors agents wrote: each account has those of its own person or place. */
		const written = self.liveQuery(self.get(Written, {}).connectors.all, {}, { first: MOST });
		const packOf = ({ added, owner }: Pick<AccountRow, "added" | "owner">) =>
			added ? packFor(packsFor(packs.value, written.value.rows, { place, owner }), added) : undefined;
		/** A built-in service has a pack for its skills and prompts alone: what its calls may do stands in `services.ts`. */
		const aboutOf = (row: Pick<AccountRow, "added" | "owner" | "service">) => {
			const known = builtIn(row.service);
			return known ? packForBuiltIn(packs.value, known) : packOf(row);
		};
		/** What goes out to others in a person's name goes from their own account only. */
		const here = (tools: ServiceTool[]) =>
			place === PERSONAL ? tools : tools.filter(({ group }) => group !== "send");
		const addedCalls = new AddedCalls();
		const openCalls = new OpenCalls();
		const names = new Known();
		/** The cards of changes a person is being asked about. */
		const shownCards = new Map<CallId, Card>();
		const statuses = self.writable<{ readonly [account: AccountId]: Status }>({});
		/** The sign-in in use, read from Secrets once. A renewal waits for the one before it. */
		const open = new Map<AccountId, { readonly token: string; credential: Promise<Credential> }>();
		let live: Ctx | undefined;

		const rowOf = (account: AccountId) => rows.value.rows.find((one) => one.account === account);
		const tokenOf = (account: AccountId) => rowOf(account)?.token ?? "";
		const statusOf = (account: AccountId) => statuses.value[account];
		const set = (account: AccountId, next: Status) => statuses.set({ ...statuses.value, [account]: next });
		/** The reading a tool belongs to, as the account is now. */
		const readingAt = (account: AccountId, name: string) => {
			const row = rowOf(account);
			const now = statusOf(account);
			if (!row?.added || !now) return undefined;
			const { added, service, toolRules } = row;
			return readingWith(
				{ added, service, toolRules, tools: now.tools, ...(now.apps ? { apps: now.apps } : {}) },
				name,
			);
		};
		const titleAt = ({ added, service }: AccountRow) => titleOf(service, added?.title);

		const renew = async (token: string, old: Credential): Promise<Credential> => {
			const next = await PROVIDERS[SERVICES[old.service].provider].renew(old);
			// The provider may hand out another lasting sign-in: it must not get lost with whoever asked.
			if (next.refresh !== old.refresh) {
				const value = encode(next);
				try {
					await secrets.replace({ thing: thing(), token, value }, BACKGROUND_CONTEXT);
				} finally {
					value.fill(0);
				}
			}
			return next;
		};
		/** The access token to use now. `refused` is one the service just turned down. */
		const access = async (row: AccountRow, refused?: string): Promise<string> => {
			const { account } = row;
			const token = tokenOf(account);
			if (!token) throw invalid("args", `connections: ${titleAt(row)} isn't connected`);
			let kept = open.get(account);
			if (kept?.token !== token) {
				const credential = withSecret(secrets, { thing: thing(), token }, decode, BACKGROUND_CONTEXT);
				kept = { token, credential };
				open.set(account, kept);
			}
			const before = kept.credential;
			const turn = before.then((credential) =>
				isFresh(credential) && credential.access !== refused ? credential : renew(token, credential),
			);
			kept.credential = turn;
			try {
				return (await turn).access;
			} catch (error) {
				// The next request starts from the last good one again.
				if (kept.credential === turn) kept.credential = before;
				before.catch(() => {
					if (open.get(account) === kept) open.delete(account);
				});
				throw error;
			}
		};
		const signedIn = async <T>(row: AccountRow, work: (token: string) => Promise<T>): Promise<T> => {
			const { account } = row;
			const used = tokenOf(account);
			try {
				const token = await access(row);
				try {
					return await work(token);
				} catch (error) {
					if (!(error instanceof Unauthorized)) throw error;
				}
				try {
					return await work(await access(row, token));
				} catch (error) {
					throw error instanceof Unauthorized ? new SignInGone() : error;
				}
			} catch (error) {
				if (!(error instanceof SignInGone)) throw error;
				if (tokenOf(account) === used) set(account, AGAIN);
				throw invalid("args", `connections: ${titleAt(row)} needs a person to sign in again`);
			}
		};
		/** Whether the person let Pi send there, or save files: the sign-in in use says so. */
		const maySend = async ({ account }: AccountRow, service: BuiltInId): Promise<boolean> => {
			const more = moreScope(service);
			const scopes = (await open.get(account)?.credential)?.scopes ?? [];
			return more !== undefined && scopes.includes(more);
		};
		const connect = async (row: AccountRow, service: BuiltInId, context: Context) => {
			const { account } = row;
			const token = tokenOf(account);
			if (!token) return set(account, OFF);
			set(account, { status: "connecting", problem: "", tools: [] });
			const provider = PROVIDERS[SERVICES[service].provider];
			try {
				const [tools, address] = await signedIn(row, (bearer) =>
					Promise.all([
						provider.tools(service, bearer, context.abortSignal),
						row.name || provider.account(service, bearer, context.abortSignal),
					]),
				);
				if (context.abortSignal?.aborted || tokenOf(account) !== token) return;
				const sends = await maySend(row, service);
				// An account from an earlier version: its address wasn't kept.
				if (!row.name && address) await book.setName({ account, name: address }, context);
				if (tokenOf(account) === token) set(account, { status: "connected", problem: "", tools, sends });
			} catch (error) {
				if (context.abortSignal?.aborted || tokenOf(account) !== token) return;
				if (statusOf(account)?.status === "again") return;
				// Only the service's own words: other failures may name what they carried.
				const problem = error instanceof ServiceError ? error.message : "";
				set(account, { status: "failed", problem, tools: [] });
			}
		};

		/** What opens each added service, read from Secrets once. */
		const opened = new Map<AccountId, { readonly wanted: string; readonly opens: Promise<Opens> }>();
		/** What an account is reached with now, `""` while it can't be. */
		const wantedOf = (account: AccountId): string => {
			const row = rowOf(account);
			if (!row?.claimed) return "";
			if (!row.added) return row.token;
			const { header, signIn } = row.added;
			// Under another version of its connector it is looked at anew.
			const { written } = packOf(row) ?? {};
			const how = [signIn, header, row.token, ...(written === undefined ? [] : [written])];
			return signIn === "none" || row.token ? JSON.stringify(how) : "";
		};
		const read = async (row: AccountRow): Promise<Opens> => {
			const { service, token } = row;
			const kept = await withSecret(
				secrets,
				{ thing: thing(), token },
				(bytes) => JSON.parse(new TextDecoder().decode(bytes)) as AddedCredential,
				BACKGROUND_CONTEXT,
			);
			if ("key" in kept) return { key: kept.key };
			let turn: Promise<unknown> = Promise.resolve();
			if ("tokens" in kept) {
				const { app, sends = false } = kept;
				let { tokens } = kept;
				return {
					sends,
					bearer: () => {
						const mine = turn.then(async () => {
							if (!runsOut(tokens)) return tokens.access;
							const next = await renewWithApp(packOf(row)?.app?.token ?? "", app, tokens);
							const value = encode({ service, app, sends, tokens: next });
							try {
								await secrets.replace({ thing: thing(), token, value }, BACKGROUND_CONTEXT);
							} finally {
								value.fill(0);
							}
							tokens = next;
							return next.access;
						});
						turn = mine.catch(() => undefined);
						return mine;
					},
				};
			}
			const { app, sends = false } = kept;
			let { state } = kept;
			return {
				app,
				sends,
				store: {
					load: () => structuredClone(state),
					save: async (next) => {
						const value = encode({ service, state: next, ...(app ? { app, sends } : {}) });
						try {
							await secrets.replace({ thing: thing(), token, value }, BACKGROUND_CONTEXT);
						} finally {
							value.fill(0);
						}
						state = structuredClone(next);
					},
					// One renewal at a time.
					withRefreshLock: (work) => {
						const mine = turn.then(work);
						turn = mine.catch(() => undefined);
						return mine;
					},
				},
			};
		};
		const opensOf = (row: AccountRow, wanted: string): Promise<Opens> => {
			const { account } = row;
			const kept = opened.get(account);
			if (kept?.wanted === wanted) return kept.opens;
			const opens = row.added?.signIn === "none" ? Promise.resolve(undefined) : read(row);
			opened.set(account, { wanted, opens });
			opens.catch(() => {
				if (opened.get(account)?.opens === opens) opened.delete(account);
			});
			return opens;
		};
		const connectingNow = new Map<AccountId, Promise<void>>();
		const connectAdded = (account: AccountId, context: Context): Promise<void> => {
			const mine = reach(account, context).finally(() => {
				if (connectingNow.get(account) === mine) connectingNow.delete(account);
			});
			connectingNow.set(account, mine);
			return mine;
		};
		/** An added service's tools as it lists them, also for a caller who comes before anyone looked at it. */
		const toolsOf = async (row: AccountRow, context: Context): Promise<readonly ServiceTool[]> => {
			const { account } = row;
			if (!row.added) return [];
			if (statusOf(account)?.status !== "connected")
				await (connectingNow.get(account) ?? connectAdded(account, context));
			const now = statusOf(account);
			if (now?.status === "connected") return now.tools;
			throw invalid(
				"args",
				now?.status === "failed"
					? `connections: ${titleAt(row)} can't be reached right now`
					: `connections: ${titleAt(row)} needs a person to sign in again`,
			);
		};
		/** The apps behind an account, where its service passes calls on to others. `undefined`: they couldn't be read. */
		const seenApps = new Map<AccountId, readonly SeenApp[] | undefined>();
		const behind = (row: AccountRow, tools: readonly ServiceTool[]): Pick<Status, "apps"> =>
			row.added && isExecutor(row.added)
				? {
						apps: {
							page: packOf(row)?.signUp?.page ?? "",
							state: seenApps.get(row.account) ? "read" : seenApps.has(row.account) ? "unread" : "reading",
							all: appsOf(tools, seenApps.get(row.account)),
						},
					}
				: {};
		const lookBehind = async (row: AccountRow, opens: Opens, current: () => boolean, signal?: AbortSignal) => {
			const { account, added, toolRules } = row;
			if (!added || !isExecutor(added)) return;
			const may = toolRules.call?.rule !== "never";
			const seen = may ? await seenAt(added, opens, signal).catch(() => undefined) : undefined;
			if (!current()) return;
			const now = statusOf(account);
			if (now?.status !== "connected") return;
			seenApps.set(account, seen);
			set(account, { ...now, ...behind(row, now.tools) });
		};
		/** `quiet`: the account stays as it is until there is something new, and whoever asked waits for the apps too. */
		const reach = async (account: AccountId, context: Context, quiet = false): Promise<void> => {
			const row = rowOf(account);
			const wanted = wantedOf(account);
			if (!row?.added || !wanted) return set(account, OFF);
			if (!quiet) set(account, { status: "connecting", problem: "", tools: [] });
			const current = () => !context.abortSignal?.aborted && wantedOf(account) === wanted;
			try {
				const opens = await opensOf(row, wanted);
				const pack = packOf(row);
				const tools = here(
					under(pack, await listAdded(row.added, opens, pack?.rest, context.abortSignal, ownOf(row.added))),
				);
				const sends = pack?.app?.sendScopes && opens && "sends" in opens ? { sends: opens.sends === true } : {};
				if (!current()) return;
				set(account, { status: "connected", problem: "", tools, ...sends, ...behind(row, tools) });
				// Nobody waits for it, and whoever looked may be gone by then, with all of this.
				const looking = lookBehind(row, opens, current, context.abortSignal).catch(() => {});
				if (quiet) await looking;
			} catch (error) {
				if (!current()) return;
				if (error instanceof Closed) return set(account, AGAIN);
				if (quiet) return;
				set(account, { status: "failed", problem: wordsOf(error), tools: [] });
			}
		};
		const sendAdded = async (
			account: AccountId,
			{
				line,
				mark,
				...call
			}: Pick<CallArgs, "tool" | "arguments" | "answers"> & {
				readonly line: CallId;
				readonly mark: string;
			},
			signal?: AbortSignal,
		) => {
			const row = rowOf(account);
			const one = row?.added;
			const wanted = wantedOf(account);
			if (!row || !one || !wanted) throw invalid("args", "connections: this service isn't connected");
			const listed = (found: ServiceTool[]) => {
				const tools = here(under(packOf(row), found));
				// A pack's own action asks no server for its list.
				if (one.pack === undefined && (packOf(row)?.rest?.actions[call.tool] || isFlow(one, call.tool)))
					return tools;
				const now = statusOf(account);
				const marks = (all: readonly ServiceTool[]) => all.map((tool) => tool.mark).join();
				if (wantedOf(account) === wanted && now?.status === "connected" && marks(now.tools) !== marks(tools))
					set(account, { ...now, tools, ...behind(row, tools) });
				return tools;
			};
			try {
				const done = await addedCalls.send(
					line,
					one,
					await opensOf(row, wanted),
					call,
					{ mark, listed, extra: ownOf(one), rest: packOf(row)?.rest },
					signal,
				);
				// An app came, went or needs other accounts now. The agent hears of it once Pi knows the app too: it asks for
				// that app's account next. What was done stays done, so a slow look doesn't hold the answer back for long.
				if (isExecutor(one) && isFlowTool(call.tool) && /_(?:save|delete)$/.test(call.tool))
					await Promise.race([
						refreshApps(account).catch(() => {}),
						new Promise((resolve) => setTimeout(resolve, LOOK_MS).unref()),
					]);
				return done;
			} catch (error) {
				if (error instanceof ToolChanged)
					throw invalid("args", "connections: the service changed this tool, so nothing was done. Call it again.");
				// The sign-in still counts for the rest: the account stays as it is.
				if (error instanceof NotGranted)
					throw invalid(
						"args",
						`connections: ${one.title} refused this. The sign-in there lacks a permission${error.message && `: ${error.message}`}. Tell the person which and what for. Only they can add it: at ${one.title}, or with a new sign-in under Connections.`,
					);
				if (error instanceof Closed) {
					if (wantedOf(account) === wanted) set(account, AGAIN);
					throw invalid("args", `connections: ${one.title} needs a person to sign in again`);
				}
				// Only the service's own words: other failures may name what they carried.
				const words = wordsOf(error);
				throw invalid("args", words ? `${one.title}: ${words}` : `connections: ${one.title} gave no usable answer`);
			}
		};

		/** Which tools of an app only read, since its page was last opened. */
		const readsOf = new Map<string, ReadonlySet<string>>();
		const pageKey = (account: AccountId, app: string) => `${account} ${app}`;
		const refreshApps = async (account: AccountId) => {
			// Goes on when whoever asked is gone.
			const now = statusOf(account)?.status;
			if (live && (now === "connected" || now === "connecting")) await reach(account, live, true);
		};
		/** What a person does at the service behind an account. */
		const behindOf = async <T>(account: AccountId, work: (added: Added, opens: Opens) => Promise<T>): Promise<T> => {
			const row = rowOf(account);
			const wanted = wantedOf(account);
			if (!row?.added || !wanted || !isExecutor(row.added))
				throw invalid("args", "connections: this account has no apps behind it");
			try {
				return await work(row.added, await opensOf(row, wanted));
			} catch (error) {
				if (error instanceof NotDone)
					throw invalid("args", `connections: ${error.message}`, {
						message: messages.message("says", row.added.title, error.message),
					});
				if (!(error instanceof Closed)) throw error;
				if (wantedOf(account) === wanted) set(account, AGAIN);
				throw invalid("args", `connections: ${titleAt(row)} needs a person to sign in again`);
			}
		};

		const start = (row: AccountRow, context: Context) => {
			const known = builtIn(row.service);
			return known ? connect(row, known, context) : connectAdded(row.account, context);
		};
		let known = new Map<AccountId, string>();
		const follow = () => {
			if (!live) return;
			const before = known;
			known = new Map(rows.value.rows.map(({ account }) => [account, wantedOf(account)]));
			const gone = [...before.keys()].filter((account) => !known.has(account));
			if (gone.length > 0)
				statuses.set(
					Object.fromEntries(Object.entries(statuses.value).filter(([one]) => known.has(one as AccountId))),
				);
			for (const account of [...gone, ...known.keys()]) {
				if ((before.get(account) ?? "") === (known.get(account) ?? "")) continue;
				open.delete(account);
				opened.delete(account);
				seenApps.delete(account);
				const row = rowOf(account);
				if (row?.claimed) void start(row, live);
			}
		};
		self.on(rows, follow);
		self.on(written, follow);
		self.onLive(async (context) => {
			if (place !== PERSONAL) await (await context.get(Earlier, { thing: place })).takeIn({}, context);
			live = context;
			follow();
			if (place === PERSONAL)
				for (const { line, owner, session } of await log.waiting({}, context))
					if (owner !== "") openCalls.watch(line, session as SessionId, owner, context);
			await new Promise<void>((resolve) => {
				if (context.abortSignal?.aborted) resolve();
				else context.abortSignal?.addEventListener("abort", () => resolve(), { once: true });
			});
			live = undefined;
			addedCalls.stop();
		});

		/** The account a call is for. A place's default stands in where another plugin names none. */
		const accountFor = ({ account, service }: CallArgs) =>
			rows.value.rows.find(
				(row) =>
					row.claimed &&
					row.service === service &&
					(account === undefined ? place !== PERSONAL && row.standard : row.account === account),
			);
		return {
			connections: self.derive([rows, statuses, packs, written], ([{ rows }, now]) =>
				rows.map((one) => {
					const { added, claimed, place: _place, since: _since, token: _token, ...row } = one;
					const waits = !claimed ? ("unclaimed" as const) : isPaused(one) ? ("paused" as const) : undefined;
					return {
						...row,
						...packed(aboutOf({ added, owner: row.owner, service: row.service })),
						...(waits ? { ...OFF, status: waits } : (now[row.account] ?? OFF)),
						...(added ? { added } : {}),
					};
				}),
			),
			call: async ({ by, call }, ctx) => {
				const row = accountFor(call);
				if (!row) {
					// Whoever asks for an account that isn't theirs learns no more than that.
					if (place === PERSONAL) return { kind: "refused", why: "others" };
					throw invalid("args", "connections: this account isn't connected here");
				}
				const { account, owner, service } = row;
				const round = await callThrough(
					{
						connections: thing() as ConnectionsId,
						account,
						owner,
						name: row.name,
						may: async (context) => {
							const now = rowOf(account);
							if (!now?.claimed || now.owner !== owner) return false;
							if (owner === "") return true;
							if (by.who !== "agent" || !by.session || !call.authors) return false;
							const sessions = [by.session as SessionId];
							for (const author of call.authors) {
								const other = sessionIn(author);
								if (other) sessions.push(other);
								else if (author !== owner) return false;
							}
							for (const session of sessions)
								if ((await (await ctx.get(Alone, { session })).now({}, ctx)) !== owner) return false;
							context.abortSignal?.throwIfAborted();
							return true;
						},
						rules: () => ({ [service]: rowOf(account)?.rules ?? {} }),
						toolRules: () => ({ [service]: rowOf(account)?.toolRules ?? {} }),
						tool: async (_service, name, context) =>
							(await toolsOf(row, context)).find((tool) => tool.name === name),
						inChat: async (name, context) =>
							by.session === ""
								? undefined
								: (await granted.read({ session: by.session, account }, context))[name],
						lasting: (name) => {
							const reading = by.who === "agent" && by.session !== "" ? readingAt(account, name) : undefined;
							return reading && { account, title: reading.title, thing: "", workspace: "" };
						},
						keep: async (name, context) => {
							const marks = Object.fromEntries(
								(readingAt(account, name)?.tools ?? []).map((tool) => [tool.name, tool.mark]),
							);
							await granted.allow({ session: by.session, account, marks }, context);
						},
						log,
						settled: async (request) => (await ctx.get(RequestOutcomeOf, { request })).outcome.value,
						send: (out, signal) => {
							const { answers, arguments: args, tool } = out;
							const known = builtIn(out.service);
							if (!known) return sendAdded(account, out, signal);
							const given = known === "drive" && tool === NEW_FILE ? forGoogle(args) : args;
							return signedIn(row, (token) =>
								PROVIDERS[SERVICES[known].provider].call(known, token, tool, given, answers, signal),
							);
						},
						mail: async ({ arguments: args }, read, context) => {
							const known = builtIn(service);
							if (!known) throw invalid("args", "connections: this service sends no mail");
							const provider = PROVIDERS[SERVICES[known].provider];
							const address = await signedIn(row, (token) =>
								provider.account(known, token, context.abortSignal),
							);
							const { title } = SERVICES[known];
							if (!(await maySend(row, known)))
								throw invalid(
									"args",
									`connections: a person has to allow sending at ${title} first, in Connections. Nothing was sent`,
								);
							const from = address || row.name;
							if (!from)
								throw invalid(
									"args",
									`connections: ${title} doesn't say whose account this is. Nothing was sent`,
								);
							const mail = mailIn(args, from);
							return "draftId" in mail ? provider.draft(mail.draftId, from, read) : mail;
						},
						card: async ({ arguments: args, tool: name }, line, read, context) => {
							const known = builtIn(service);
							if (known) {
								if (known === "drive" && name === NEW_FILE) {
									// Nobody is asked for what can't be done anyway.
									forGoogle(args);
									if (!(await maySend(row, known)))
										throw invalid(
											"args",
											"connections: a person has to allow new files at Google first, in Connections under Google Drive. Nothing was created",
										);
								}
								// The person says yes to what they saw: it isn't looked up again for the answer.
								const card = shownCards.get(line) ?? (await changeCard(known, name, args, read, context));
								shownCards.set(line, card);
								return card;
							}
							const tool = statusOf(account)?.tools.find((one) => one.name === name);
							return row.added && tool ? cardOf(row.added, packOf(row), tool, args) : undefined;
						},
						about: (call) => names.of({ session: by.session, account }, call),
						drop: (line) => addedCalls.drop(line),
					},
					by,
					account === call.account ? call : { ...call, account, byDefault: true },
					ctx,
				);
				if (round.kind !== "ask" && call.line) shownCards.delete(call.line);
				if (round.kind === "ask" || round.kind === "input") {
					if (owner !== "" && live) openCalls.watch(round.line, by.session as SessionId, owner, live);
				} else if (call.line) openCalls.over(call.line);
				if (round.kind === "complete") names.learn({ session: by.session, account }, call, round.result);
				const view =
					round.kind === "complete" && row.added
						? viewOf(row.added, packOf(row), call.tool, round.result)
						: undefined;
				return view ? { ...round, view } : round;
			},
			saveFile: async ({ account, file, person }, ctx) => {
				const row = rowOf(account);
				// Whoever asks for an account that isn't theirs learns no more than that.
				if (!row?.claimed || row.owner !== person || row.service !== "drive")
					throw invalid("args", "connections: this account isn't connected here");
				const line = uuidv7() as CallId;
				const end = (to: "done" | "failed" | "unclear") =>
					log.move({ line, from: "running", to }, BACKGROUND_CONTEXT);
				let begun = false;
				try {
					const saved = await signedIn(row, async (token) => {
						if (!(await maySend(row, "drive"))) return undefined;
						if (!begun)
							await log.begin(
								{
									line,
									at: epochNow(),
									who: "person",
									id: person,
									session: "",
									service: "drive",
									account,
									tool: "save_file",
									kind: "write",
									rule: "allow",
									by: "pi",
									outcome: "running",
									connections: thing() as ConnectionsId,
									owner: person,
									call: "",
									approved: true,
								},
								ctx,
							);
						begun = true;
						return saveToDrive(token, file as FileToSave, ctx.abortSignal);
					});
					if (!saved) return { state: "allow" };
					await end("done");
					return { state: "saved", ...saved };
				} catch (error) {
					const unclear = error instanceof Unclear;
					if (begun) await end(unclear ? "unclear" : "failed");
					if (unclear) return { state: "unclear" };
					if (statusOf(account)?.status === "again") return { state: "again" };
					// Only the service's own words: other failures may name what they carried.
					return { state: "failed", says: error instanceof ServiceError ? error.message : "" };
				}
			},
			skill: async ({ id }) => {
				for (const row of rows.value.rows)
					for (const skill of aboutOf(row)?.skills ?? []) if (skill.id === id) return skill.text;
				throw invalid("args", "connections: no such skill here");
			},
			setToolRule: async ({ account, rule, tools }, ctx) => {
				const row = rowOf(account);
				const listed = row ? await toolsOf(row, ctx) : [];
				const chosen = listed.filter(({ name }) => tools.includes(name));
				if (chosen.length < new Set(tools).size) throw invalid("args", "connections: no such tool");
				if (rule !== "never" && chosen.some(({ group }) => group === "delete"))
					throw invalid("args", "connections: agents never delete");
				if (rule === "allow" && !chosen.every(({ reads }) => reads))
					throw invalid("args", "connections: only a tool that just reads can always be allowed");
				const toolRules = Object.fromEntries(chosen.map(({ mark, name }) => [name, { rule, mark }]));
				await book.setRules({ account, toolRules }, ctx);
				// What somebody allowed in a chat doesn't outlast the choice to be asked again.
				if (rule !== "allow") await granted.forget({ account, tools }, ctx);
				return null;
			},
			refreshApps: async ({ account }) => {
				await refreshApps(account);
				return null;
			},
			findApps: ({ account, words }, ctx) =>
				behindOf(account, (added, opens) => findApps(added, opens, words, ctx.abortSignal)),
			addApp: async ({ account, entry, name }, ctx) => {
				const app = await behindOf(account, (added, opens) =>
					addApp(added, opens, { entry, name }, ctx.abortSignal),
				);
				await refreshApps(account);
				return app;
			},
			signInApp: async ({ account, again, app, for: requirement }, ctx) => {
				const seen =
					seenApps.get(account) ??
					(await behindOf(account, (added, opens) => seenAt(added, opens, ctx.abortSignal)));
				const one = seen?.find(({ id }) => id === app);
				const known = again
					? one?.accounts?.some((each) => each.id === again && each.for === requirement)
					: one?.needs?.includes(requirement) || one?.accounts?.some((each) => each.for === requirement);
				if (!one?.app || !known) throw invalid("args", "connections: this app needs no such account");
				const need = { app: one.app, requirement, everyone: one.everyone?.includes(requirement) === true };
				return behindOf(account, (added, opens) =>
					signInAt(added, opens, { ...need, ...(again ? { account: again } : {}) }, ctx.abortSignal),
				);
			},
			appSignedIn: async ({ account, id }, ctx) => {
				const how = await behindOf(account, (added, opens) => signedInAt(added, opens, id, ctx.abortSignal));
				if (how === "done") await refreshApps(account);
				return how;
			},
			flows: ({ account, app }, ctx) =>
				behindOf(account, (added, opens) => flowsAt(added, opens, app, ctx.abortSignal)),
			startFlow: ({ account, ...what }, ctx) =>
				behindOf(account, (added, opens) => startFlow(added, opens, what, ctx.abortSignal)),
			stopFlow: ({ account, ...what }, ctx) =>
				behindOf(account, (added, opens) => stopFlow(added, opens, what, ctx.abortSignal)),
			timeFlow: ({ account, ...what }, ctx) =>
				behindOf(account, (added, opens) => timeFlow(added, opens, what, ctx.abortSignal)),
			removeFlow: async ({ account, app }, ctx) => {
				await behindOf(account, (added, opens) => removeFlow(added, opens, app, ctx.abortSignal));
				await refreshApps(account);
				return null;
			},
			pageOf: async ({ account, app }, ctx) => {
				const { html, reads, version } = await behindOf(account, (added, opens) =>
					pageAt(added, opens, app, ctx.abortSignal),
				);
				readsOf.set(pageKey(account, app), reads);
				return { html, version };
			},
			askPage: async ({ account, sure, ...what }, ctx) => {
				// As Executor names it among an agent's tools, and so as a person's rule does.
				const name = `${what.app}_${what.tool}`.replace(/[^A-Za-z0-9]/g, "_");
				if (rowOf(account)?.toolRules[name]?.rule === "never") return { kind: "never" } as const;
				if (!sure && !readsOf.get(pageKey(account, what.app))?.has(what.tool)) return { kind: "ask" } as const;
				return behindOf(account, (added, opens) => pageCall(added, opens, what, ctx.abortSignal));
			},
			reconnect: async ({ account }) => {
				const row = rowOf(account);
				if (live && row?.claimed) void start(row, live);
				return null;
			},
		};
	});
}
