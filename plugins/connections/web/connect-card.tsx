// The card an agent gets a person when it needs a service: connecting happens on the page of the connections, over the
// chat. Pi answers it by itself once the account is there. Nothing on it comes from the agent but which service it is.
import { Button, Stack } from "@earendil-works/elanor-react";
import {
	CheckIcon,
	ErrorLine,
	type RequestFormProps,
	useHeld,
	useLinks,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { connectable, isOf, isSignedOut } from "../connectable.ts";
import { type Connection, Mine } from "../contract.ts";
import { messages } from "../messages.ts";
import { visible } from "../pack.ts";
import type { ConnectAnswer, ConnectInput } from "../requests.ts";
import { going } from "./going.ts";
import { Tile } from "./parts.tsx";
import { usePlaces } from "./places.ts";
import { openMine } from "./settings.tsx";
import styles from "./styles.module.css";

type Props = RequestFormProps<ConnectInput, ConnectAnswer>;

export function ConnectDescription({ input: { account, service } }: Pick<Props, "input">) {
	const { t } = useMessages(messages);
	return t(account ? "connectAskAgain" : "connectAsk", visible(service));
}

export function ConnectForm(form: Props) {
	const { t } = useMessages(messages);
	const { canAnswer, input, status } = form;
	if (canAnswer) return <Asking {...form} />;
	// Nothing to press for whoever can't answer it: how it went, in a line.
	const name = visible(input.service);
	return (
		<span className={styles.whose}>
			{status === "resolved" ? <CheckIcon /> : null}
			<span className={styles.quiet}>
				{status === "open" ? t("connectWaits") : t(status === "resolved" ? "nowConnected" : "didntConnect", name)}
			</span>
		</span>
	);
}

function Asking({ answer, decline, failed, input, pending }: Props) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const own = useHeld(Mine, {}, ["connections"]);
	const places = usePlaces();
	if (own.kind === "failed") return <ErrorLine text={own.error} />;
	if (own.kind !== "ready" || !places) return null;
	const { connections } = own.held.data;
	const wanted = connectable(input.service);
	const matches = (one: Connection) =>
		input.account === undefined ? wanted !== undefined && isOf(wanted, one) : one.account === input.account;
	const mine = connections.find((one) => matches(one) && one.status === "connected") ?? connections.find(matches);
	const place = mine ? undefined : places.find((one) => one.connections.some(matches));
	const there = mine ?? place?.connections.find(matches);

	const press = (label: string, onClick: () => void): ReactNode => (
		<Button hierarchy="primary" onClick={onClick} pending={pending}>
			{label}
		</Button>
	);
	const step = (): { readonly line: string; readonly button?: ReactNode } => {
		if (there?.status === "connected")
			return { line: there.name, button: press(t("goOn"), () => void answer({ account: there.account })) };
		if (there && isSignedOut(there)) {
			const paused = there.status === "paused";
			const line = `${there.name || visible(input.service)} · ${t(paused ? "pausedCard" : "connectAgainLine")}`;
			if (mine) {
				const { service } = mine;
				return { line, button: press(t("signInAgain"), () => openMine({ kind: "service", service })) };
			}
			if (!place?.thing || !place.mayShare) return { line: t(paused ? "pausedCant" : "connectCant") };
			const { thing, workspace } = place;
			const open = () => {
				going.to(thing, there.service);
				links.open({ kind: "thing", workspace, thing }, { kind: "settings" });
			};
			return { line, button: press(t(paused ? "takeOver" : "signInAgain"), open) };
		}
		if (!wanted || input.account !== undefined) return { line: t("connectCant") };
		const { key, name } = wanted;
		return {
			line: t("connectAskLine"),
			button: press(t("connectName", name), () => openMine({ kind: "start", name: key })),
		};
	};
	const { button, line } = step();
	return (
		<Stack align="stretch" gap="small">
			<div className={styles.whose}>
				<Tile
					name={visible(input.service)}
					service={there?.service ?? wanted?.service ?? ""}
					url={there?.added?.url ?? wanted?.url}
				/>
				<span className={styles.quiet}>{line}</span>
			</div>
			<div className={styles.actions}>
				<Button disabled={pending} hierarchy="secondary" onClick={() => void decline()}>
					{t("notNow")}
				</Button>
				{button}
			</div>
			{failed ? <ErrorLine text={t("answerFailed")} /> : null}
		</Stack>
	);
}
