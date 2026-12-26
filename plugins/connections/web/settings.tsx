// The connections pages, twice: a person's own in their settings, and those shared with a place in that place's.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	type RouteShape,
	type ThingSettingsProps,
	useAction,
	useHeld,
	useHostedRoute,
	useMessages,
	useNames,
	useWatch,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type { PreferenceSectionProps } from "@earendil-works/pi-roam/v1/web/preferences";
import { useState } from "react";
import type { Line } from "../activity.ts";
import type { Added } from "../added.ts";
import { type Connection, type ConnectionsKind, Mine } from "../contract.ts";
import { messages } from "../messages.ts";
import { builtIn, type ProviderId, SERVICES, type ServiceId } from "../services.ts";
import { AddPage, foundOf, KeySheet, useLook } from "./add.tsx";
import { ConnectPage } from "./connect.tsx";
import { Overview, ToMine } from "./overview.tsx";
import { type At, type Edit, type Manage, MINE, usePlaces } from "./places.ts";
import { ServicePage } from "./service.tsx";
import { Setup } from "./setup.tsx";
import styles from "./styles.module.css";
import { useConnect, type Wanted } from "./use-connect.ts";

type Page =
	| { readonly kind: "overview" }
	| { readonly kind: "service"; readonly service: ServiceId }
	| { readonly kind: "connect"; readonly service: ServiceId }
	| { readonly kind: "add" };
const OVERVIEW: Page = { kind: "overview" };
/** The page's own segments of the address: anything unknown is the first page. */
const shape: RouteShape<Page> = {
	parse: ([kind, service, ...rest]) => {
		if (rest.length > 0) return undefined;
		if (kind === undefined) return { value: OVERVIEW, inner: [] };
		if (kind === "add" && service === undefined) return { value: { kind }, inner: [] };
		if ((kind === "service" || kind === "connect") && service) return { value: { kind, service }, inner: [] };
		return undefined;
	},
	format: (page) => (page.kind === "overview" ? [] : page.kind === "add" ? ["add"] : [page.kind, page.service]),
};

/** The section "Connections" in the person's own settings. */
export function MyConnections({ onPiece, piece }: PreferenceSectionProps) {
	const route = useHostedRoute(shape, piece, onPiece);
	const hold = useHeld(Mine, {}, ["connections", "clients", "activity"]);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind !== "ready") return null;
	const { data, plain } = hold.held;
	return (
		<Pages
			activity={data.activity}
			at={MINE}
			clients={data.clients}
			connections={data.connections}
			manage={plain}
			onPage={route.replace}
			page={route.value}
			place={undefined}
			takeBack={undefined}
		/>
	);
}

/** The settings of the thing all people's own accounts hang on: whose they are isn't told there. */
export function PersonalSettings() {
	const { t } = useMessages(messages);
	return (
		<div className={styles.page}>
			<p className={styles.quiet}>{t("toMineAll")}</p>
			<ToMine />
		</div>
	);
}

/** The settings of a place's connections. */
export function ConnectionsSettings({ held, readOnly, thing, workspace }: ThingSettingsProps<typeof ConnectionsKind>) {
	const names = useNames();
	const [page, setPage] = useState(OVERVIEW);
	const here = useWorkspace(workspace, ["info"]);
	const connections = useWatch(held.can.read?.connections);
	const edit = readOnly ? undefined : held.can.edit;
	const clients = useWatch(edit?.clients);
	const activity = useWatch(edit?.activity);
	if (!connections || (edit && !clients)) return null;
	const info = here.kind === "ready" ? here.held.data.info : undefined;
	return (
		<Pages
			activity={activity}
			at={{ kind: "shared", workspace, thing }}
			clients={clients ?? []}
			connections={connections}
			manage={edit}
			onPage={setPage}
			page={page}
			place={{ workspace, name: info ? names.place(info.kind, info.name) : "" }}
			takeBack={edit?.takeBack}
		/>
	);
}

function Pages({
	activity,
	at,
	clients,
	connections,
	manage,
	onPage,
	page,
	place,
	takeBack,
}: {
	readonly activity: readonly Line[] | undefined;
	readonly at: At;
	readonly clients: readonly ProviderId[];
	readonly connections: readonly Connection[];
	readonly manage: Manage | undefined;
	readonly onPage: (page: Page) => void;
	readonly page: Page;
	readonly place: { readonly workspace: WorkspaceId; readonly name: string } | undefined;
	readonly takeBack: Edit["takeBack"] | undefined;
}) {
	const { t } = useMessages(messages);
	const places = usePlaces();
	const retry = useAction(manage);
	const [words, setWords] = useState("");
	const [offer, setOffer] = useState<Added>();
	const [setup, setSetup] = useState<Wanted>();
	const [keyFor, setKeyFor] = useState<Wanted & { readonly added: Added }>();
	const connecting = useConnect((wanted, to) => {
		const stays = to.kind === at.kind && (to.kind === "mine" || (at.kind === "shared" && to.thing === at.thing));
		// Signing in again leaves the person where they are.
		if (wanted.account === undefined) onPage(stays ? { kind: "service", service: wanted.service } : OVERVIEW);
	});
	const looking = useLook(manage, (added) => {
		setOffer(added);
		onPage({ kind: "connect", service: added.service });
	});
	const addedOf = (service: ServiceId) =>
		connections.find((one) => one.service === service)?.added ?? (offer?.service === service ? offer : undefined);
	/** In the press itself. Google's client comes first, once. */
	const connect = (wanted: Wanted) => {
		const known = builtIn(wanted.service);
		if (known && !clients.includes(SERVICES[known].provider)) setSetup(wanted);
		else connecting.start(wanted);
	};
	const signIn = ({ account, added, service, status }: Connection) => {
		// Whoever it was gets it back among their own accounts.
		if (status === "unclaimed" && builtIn(service)) return onPage({ kind: "connect", service });
		onPage({ kind: "service", service });
		if (status === "failed" || added?.signIn === "none")
			return void (manage && retry.run((ctx) => manage.reconnect({ account }, ctx)));
		if (added?.signIn === "key") return setKeyFor({ at, service, account, added });
		connect({ at, service, account });
	};
	const toService = (service: ServiceId) => onPage({ kind: "service", service });
	const shown = () => {
		if (page.kind === "add" && manage)
			return (
				<AddPage
					looking={looking}
					manage={manage}
					onBack={() => {
						setWords("");
						onPage(OVERVIEW);
					}}
					onConnect={(service) => onPage({ kind: "connect", service })}
					onWords={setWords}
					words={words}
				/>
			);
		if (page.kind === "connect" && manage && (builtIn(page.service) || addedOf(page.service))) {
			const { service } = page;
			const added = addedOf(service);
			return (
				<ConnectPage
					added={added}
					connecting={connecting}
					onBack={() =>
						connections.some((one) => one.service === service) ? toService(service) : onPage(OVERVIEW)
					}
					onConnect={(to, key) =>
						connect({
							at: to,
							service,
							...(added ? { added } : {}),
							...(key === undefined ? {} : { key }),
						})
					}
					onSetup={(to) => setSetup({ at: to, service })}
					places={places}
					service={service}
					start={place?.workspace}
				/>
			);
		}
		const accounts = page.kind === "service" ? connections.filter((one) => one.service === page.service) : [];
		if (page.kind === "service" && accounts.length > 0) {
			const { service } = page;
			const known = builtIn(service);
			const main = accounts.find(({ standard }) => standard);
			return (
				<ServicePage
					accounts={accounts}
					activity={activity}
					connecting={connecting}
					manage={manage}
					onAnother={() => onPage({ kind: "connect", service })}
					onBack={() => onPage(OVERVIEW)}
					onClient={
						known && main && clients.includes(SERVICES[known].provider)
							? () => setSetup({ at, service, account: main.account })
							: undefined
					}
					onSending={({ account }) => connect({ at, service, account, sending: true })}
					onSignIn={signIn}
					place={place?.name}
					places={places}
					service={service}
					takeBack={takeBack}
				/>
			);
		}
		return (
			<Overview
				connections={connections}
				onAdd={(text) => {
					setWords(text);
					onPage({ kind: "add" });
				}}
				onConnect={(service) => onPage({ kind: "connect", service })}
				onLook={(one) => looking.look(one.url, foundOf(one))}
				onOpen={toService}
				onSignIn={signIn}
				place={place?.name}
				places={places}
				problem={
					looking.at ? (
						<p aria-live="polite" className={styles.quiet}>
							{t("connecting")}
						</p>
					) : looking.failed ? (
						<ErrorLine text={t(looking.failed.why)} />
					) : null
				}
				readOnly={!manage}
			/>
		);
	};
	const provider = setup && builtIn(setup.service);
	return (
		<>
			{shown()}
			{setup && provider ? (
				<Setup
					onClose={() => setSetup(undefined)}
					onReady={(client) => connecting.start({ ...setup, client })}
					provider={SERVICES[provider].provider}
				/>
			) : null}
			{keyFor ? (
				<KeySheet
					header={keyFor.added.header.name}
					onClose={() => setKeyFor(undefined)}
					onKey={(key) => {
						const { added: _known, ...wanted } = keyFor;
						connecting.start({ ...wanted, key });
					}}
					title={keyFor.added.title}
				/>
			) : null}
		</>
	);
}
