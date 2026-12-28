// The card an agent shows in the chat: the services it named, or all that is connected. It keeps only the names; what is
// connected is looked up anew for whoever reads it, so nobody sees another person's accounts here.
import { Button } from "@earendil-works/elanor-react";
import { AddIcon, useHeld, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { FEATURED, type PackService } from "../added.ts";
import { type Connection, Mine } from "../contract.ts";
import { messages } from "../messages.ts";
import { visible } from "../pack.ts";
import { SERVICE_IDS, type ServiceId } from "../services.ts";
import { useWords } from "./drawn.tsx";
import { byService, troubleOf } from "./overview.tsx";
import { featuredLine, Tile, useServiceWords } from "./parts.tsx";
import { usePlaces } from "./places.ts";
import { openMine } from "./settings.tsx";
import styles from "./styles.module.css";

/** A service somebody can connect here, by a name the page of the connections knows it by. */
interface Known {
	readonly key: string;
	readonly title: string;
	readonly line: string;
	readonly service: ServiceId;
	readonly url: string;
}
interface Row extends Known {
	readonly own: readonly Connection[];
	/** The places that share an account of it. */
	readonly places: readonly string[];
}

const plainName = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** The one an agent means: by its name, or by the one that name is a part of, such as "Outlook Mail". */
export function meant<T extends { readonly key: string; readonly title: string }>(name: string, all: readonly T[]) {
	const wanted = plainName(name);
	if (wanted === "") return undefined;
	const names = all.map((one) => ({ one, title: plainName(one.title) }));
	return (
		names.find(({ one, title }) => title === wanted || plainName(one.key) === wanted) ??
		names
			.filter(({ title }) => title.length > 2 && wanted.startsWith(title))
			.sort((a, b) => b.title.length - a.title.length)[0]
	)?.one;
}

export function ConnectionsEntry({ entry }: EntryRendererProps<{ readonly services: string[] }>) {
	const me = useMe();
	return me?.kind === "person" ? <Card names={entry.data.services} /> : null;
}

function Card({ names }: { readonly names: readonly string[] }) {
	const { t } = useMessages(messages);
	const words = useServiceWords();
	const say = useWords();
	const mine = useHeld(Mine, {}, ["connections", "services"]);
	const places = usePlaces();
	if (mine.kind !== "ready" || !places) return null;
	const { connections, services } = mine.held.data;
	const packed = ({ line, pack, title, url }: PackService): Known => ({
		key: pack,
		title,
		line: line ? say(line) : "",
		service: "",
		url,
	});
	const offered: Known[] = [
		...SERVICE_IDS.map((service) => ({ key: service, service, url: "", ...words(service) })),
		...services.map(packed),
		...FEATURED.map(({ name, url }) => ({ key: name, title: name, line: t(featuredLine(name)), service: "", url })),
	];
	const own = byService(connections);
	const shared = places.flatMap((place) => byService(place.connections).map((accounts) => ({ accounts, place })));
	const isOf = (known: Known, { added, service }: Connection) =>
		service === known.service || (added !== undefined && (added.url === known.url || added.pack === known.key));
	const rowOf = (known: Known): Row => ({
		...known,
		own: connections.filter((one) => isOf(known, one)),
		places: [...new Set(shared.filter(({ accounts }) => isOf(known, accounts[0]!)).map(({ place }) => place.name))],
	});
	/** Services somebody added by an address are known by what is connected alone. */
	const there = [...own, ...shared.map(({ accounts }) => accounts)].map((accounts): Known => {
		const [{ added, service }] = accounts as [Connection];
		return { key: service, service, url: added?.url ?? "", ...words(service, added) };
	});
	const all = [...offered, ...there];
	const rows =
		names.length > 0
			? names.map((name) => ({ name, known: meant(name, all) }))
			: there.map((known) => ({ name: known.title, known }));
	const seen = new Set<string>();
	const shown = rows.filter(({ known, name }) => {
		const key = known ? plainName(known.title) : name;
		return !seen.has(key) && seen.add(key);
	});
	return (
		<section aria-label={t("pageTitle")} className={styles.page}>
			<ul className={styles.box}>
				{shown.map(({ known, name }) =>
					known ? (
						<Service asked={names.length > 0} key={known.key} row={rowOf(known)} />
					) : (
						<li className={styles.item} key={name}>
							<div className={styles.row}>
								<Tile name={visible(name)} service="" />
								<span className={styles.words}>
									<span>{visible(name)}</span>
									<span className={styles.quiet}>{t("cardUnknown")}</span>
								</span>
								<Button hierarchy="secondary" onClick={() => openMine({ kind: "add", words: name })}>
									{t("search")}
								</Button>
							</div>
						</li>
					),
				)}
				{names.length === 0 ? (
					<li className={styles.item}>
						<div className={styles.row}>
							<span className={styles.words}>
								<span className={styles.quiet}>{t(shown.length > 0 ? "cardMore" : "friendly")}</span>
							</span>
							<Button hierarchy="secondary" onClick={() => openMine()}>
								{t("addConnection")}
							</Button>
						</div>
					</li>
				) : null}
			</ul>
		</section>
	);
}

/** `asked`: the agent named it, perhaps for one more account. The list of everything connected stays short. */
export function Service({ asked, row }: { readonly asked: boolean; readonly row: Row }) {
	const { t } = useMessages(messages);
	const { key, line, own, places, title, url } = row;
	const [first] = own;
	const trouble = own.map(troubleOf).find(Boolean);
	const names = own.map(({ name }) => name).filter((name) => name !== "" && name !== title);
	const shared = places.map((place) => t("inPlace", place)).join(", ");
	const connected = own.length > 0 || places.length > 0;
	const about = [
		...(own.length > 0 ? [names.length > 0 ? names.join(", ") : t("connected"), t("onlyYou")] : []),
		...(shared ? [`${t("withTeam")} ${shared}`] : []),
	].join(" · ");
	return (
		<li className={styles.item}>
			<div className={styles.row}>
				<Tile name={title} service={first?.service ?? row.service} url={first?.added?.url ?? url} />
				<span className={styles.words}>
					<span>{title}</span>
					{trouble ? (
						<span className={styles.warning}>{t(trouble)}</span>
					) : (
						<span className={styles.quiet}>{connected ? about : line}</span>
					)}
				</span>
				{first ? (
					<Button
						aria-label={t("cardOpenName", title)}
						hierarchy="secondary"
						onClick={() => openMine({ kind: "service", service: first.service })}
					>
						{t(trouble === "lapsed" ? "signInAgain" : "cardOpen")}
					</Button>
				) : (
					<Button
						aria-label={t("connectName", title)}
						hierarchy={connected ? "secondary" : "primary"}
						onClick={() => openMine({ kind: "start", name: key })}
					>
						{t("connect")}
					</Button>
				)}
			</div>
			{asked && first && first.added?.signIn !== "none" ? (
				<button
					aria-label={`${title}: ${t("anotherAccount")}`}
					className={styles.row}
					onClick={() =>
						openMine({ kind: "connect", service: first.service, ...(first.added ? { another: true } : {}) })
					}
					type="button"
				>
					<span className={styles.initial}>
						<AddIcon />
					</span>
					<span className={styles.words}>{t("anotherAccount")}</span>
				</button>
			) : null}
		</li>
	);
}
