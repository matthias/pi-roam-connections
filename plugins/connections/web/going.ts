// On the way to a place's page: which service it opens with. That page has no address of its own for one.
import type { ConnectionsId } from "../contract.ts";
import type { ServiceId } from "../services.ts";

/** How long the page may take to come. */
const COMES_MS = 5_000;
let next: { readonly thing: ConnectionsId; readonly service: ServiceId; readonly at: number } | undefined;

export const going = {
	/** Call it in the press that opens the place's page. */
	to: (thing: ConnectionsId, service: ServiceId): void => {
		next = { thing, service, at: Date.now() };
	},
	/** The service to open with, `undefined` for the first page. */
	at: (thing: ConnectionsId | undefined): ServiceId | undefined =>
		next && next.thing === thing && Date.now() - next.at < COMES_MS ? next.service : undefined,
	arrived: (): void => {
		next = undefined;
	},
};
