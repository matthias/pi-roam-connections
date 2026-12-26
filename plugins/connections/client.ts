// A provider's client as the person gives it to Pi: the file Google Cloud lets them download.
import { isRecord } from "./json.ts";

export interface Client {
	readonly id: string;
	readonly secret: string;
}
/** `wrongType`: a client made for a web page, which can't come back to this machine. */
export type ClientProblem = "notAClient" | "wrongType";

export function readClient(text: string): Client | ClientProblem {
	let file: unknown;
	try {
		file = JSON.parse(text);
	} catch {
		return "notAClient";
	}
	if (!isRecord(file)) return "notAClient";
	const { installed } = file;
	if (!isRecord(installed)) return isRecord(file.web) ? "wrongType" : "notAClient";
	const { client_id: id, client_secret: secret } = installed;
	if (typeof id !== "string" || !id.endsWith(".apps.googleusercontent.com")) return "notAClient";
	return typeof secret === "string" && secret !== "" ? { id, secret } : "notAClient";
}
