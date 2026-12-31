// The longer answers beside "Allow once": for an app's reading, in this chat or for good. Whoever gives one answers the
// other cards on the page that ask for the same.
import { IconButton, Menu } from "@earendil-works/elanor-react";
import { ErrorLine, ExpandMoreIcon, useAction, useHeld, useMessages, useWatch } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent } from "react";
import { type Connection, type ConnectionsId, ConnectionsKind, Mine } from "../contract.ts";
import { type Kept, type Lasting, readingWith } from "../lasting.ts";
import { messages } from "../messages.ts";
import type { Manage } from "./places.ts";
import styles from "./styles.module.css";

/** A question on the page: its call's line, the reading it is about and the chat it came from. */
interface Card {
	readonly line: string;
	readonly lasting: Lasting | undefined;
	readonly session: string | undefined;
}
/** The questions seen open, and those a longer yes answers too. Pi takes a card away for a moment whenever it reads
 *  the questions again, so an answer waits here until its card is back, for a short while. */
const seen = new Map<string, Card>();
const due = new Map<string, { readonly kept: Kept | undefined; readonly until: number }>();
const listening = new Set<() => void>();
const WAITS = 10_000;

/** A longer yes to one card, which is a yes to every other open one it covers. */
function allow({ lasting, line, session }: Card, kept: Kept): void {
	const until = performance.now() + WAITS;
	for (const other of seen.values()) {
		const same = other.lasting?.account === lasting?.account && other.lasting?.title === lasting?.title;
		const covered = same && (kept.how === "always" || (session !== undefined && session === other.session));
		if (covered && other.line !== line) due.set(other.line, { kept: undefined, until });
	}
	due.set(line, { kept, until });
	for (const listen of [...listening]) listen();
}

/** Lets a longer yes to one card answer the others. `ready`: this one can be answered now. Gives what to call for one
 *  to this card. */
export function useLonger(card: Card, ready: boolean, onYes: (kept: Kept | undefined) => void): (kept: Kept) => void {
	const listen = useEffectEvent(() => {
		const yes = due.get(card.line);
		if (yes && performance.now() < yes.until) onYes(yes.kept);
	});
	const add = useEffectEvent(() => void seen.set(card.line, card));
	useEffect(() => {
		if (!ready) return;
		add();
		const hear = () => listen();
		listening.add(hear);
		hear();
		return () => void listening.delete(hear);
	}, [ready]);
	return (kept) => allow(card, kept);
}

/** The accounts the one in question is among, and what this person may change there. */
function useAccounts({ thing, workspace }: Lasting): {
	readonly manage: Manage | undefined;
	readonly connections: readonly Connection[] | undefined;
} {
	const own = useHeld(Mine, thing === "" ? {} : undefined, ["connections"]);
	const shared = useHeld(
		ConnectionsKind.contract,
		thing !== "" && workspace !== "" ? { workspace, thing: thing as ConnectionsId } : undefined,
		[],
	);
	const can = shared.kind === "ready" ? shared.held.can : undefined;
	const there = useWatch(can?.read?.connections);
	if (thing !== "") return { manage: can?.edit, connections: there };
	return own.kind === "ready"
		? { manage: own.held.plain, connections: own.held.data.connections }
		: { manage: undefined, connections: undefined };
}

export function Longer({
	children,
	lasting,
	onYes,
	pending,
	tool,
}: {
	/** The button for this once. */
	readonly children: ReactNode;
	readonly lasting: Lasting;
	readonly onYes: (kept: Kept) => void;
	readonly pending: boolean;
	readonly tool: string;
}) {
	const { t } = useMessages(messages);
	const { account, title } = lasting;
	const { connections, manage } = useAccounts(lasting);
	const action = useAction(manage);
	const one = connections?.find((one) => one.account === account);
	const reading = one && readingWith(one, tool);
	const always = manage && reading?.title === title ? reading.tools.map(({ name }) => name) : undefined;
	const item = (name: string, line: string) => (
		<span className={styles.words}>
			<span>{name}</span>
			<span className={styles.quiet}>{line}</span>
		</span>
	);
	return (
		<>
			{action.error ? <ErrorLine text={action.error} /> : null}
			<span className={styles.split}>
				{children}
				<Menu.Root>
					<Menu.Trigger
						disabled={pending || action.pending}
						render={<IconButton aria-label={t("allowLonger")} density="default" hierarchy="primary" />}
					>
						<ExpandMoreIcon />
					</Menu.Trigger>
					<Menu.Portal>
						<Menu.Positioner align="end">
							<Menu.Popup className={styles.longer}>
								<Menu.Item onClick={() => onYes({ how: "chat", title })}>
									{item(
										t("allowInChat"),
										reading?.general ? t("allowInChatTools") : t("allowInChatLine", title),
									)}
								</Menu.Item>
								{always ? (
									<Menu.Item
										onClick={() =>
											void action.run(async (ctx) => {
												// The rule first: the yes then only lets this one call go.
												await manage?.setToolRule({ account, tools: always, rule: "allow" }, ctx);
												onYes({ how: "always", title });
											})
										}
									>
										{item(
											t("allowAlways"),
											reading?.general ? t("allowAlwaysTools") : t("allowAlwaysLine", title),
										)}
									</Menu.Item>
								) : null}
							</Menu.Popup>
						</Menu.Positioner>
					</Menu.Portal>
				</Menu.Root>
			</span>
		</>
	);
}
