// Saving a file to Google Drive: a new one each time, as it is or made into a Google Doc, Sheet or Slides. Google's upload for files of any size, in two steps:
// the first says what comes and answers where to, the second carries it.
import { isRecord } from "../json.ts";
import { refused, ServiceError, Unauthorized, Unclear } from "./failures.ts";

const UPLOAD =
	"https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,webViewLink";
const START_MS = 30_000;
/** For a large file on a slow line. */
const CARRY_MS = 15 * 60_000;

export interface FileToSave {
	readonly name: string;
	readonly mime: string;
	readonly bytes: Uint8Array;
	/** The Google type Drive makes of it (`googleType`); left out, the file stays what it is. */
	readonly as?: string;
}
export interface SavedFile {
	readonly name: string;
	/** Where a person opens it. */
	readonly url: string;
}

const OFFICE = "application/vnd.openxmlformats-officedocument";
const GOOGLE = "application/vnd.google-apps";
const MADE_INTO: Readonly<Record<string, string>> = {
	[`${OFFICE}.wordprocessingml.document`]: `${GOOGLE}.document`,
	[`${OFFICE}.spreadsheetml.sheet`]: `${GOOGLE}.spreadsheet`,
	[`${OFFICE}.presentationml.presentation`]: `${GOOGLE}.presentation`,
};
/** What Google makes of a Word, Excel or PowerPoint file: a Doc, a Sheet or Slides. */
export const googleType = (mime: string): string | undefined =>
	Object.hasOwn(MADE_INTO, mime) ? MADE_INTO[mime] : undefined;

const within = (ms: number, signal: AbortSignal | undefined) =>
	signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);

/** Google's own words for a refusal. */
async function failed(response: Response): Promise<Error> {
	if (response.status === 401) return new Unauthorized();
	const body: unknown = await response.json().catch(() => undefined);
	const error = isRecord(body) && isRecord(body.error) ? body.error.message : undefined;
	return new ServiceError(typeof error === "string" ? error : "", response.status, refused(response.status));
}

/** Only Google's own address gets the file. */
function carriesTo(response: Response): string {
	const url = URL.parse(response.headers.get("location") ?? "");
	if (url?.protocol !== "https:" || url.host !== "www.googleapis.com") throw new ServiceError("", undefined, true);
	return url.href;
}

/** Throws `Unauthorized` where the token no longer counts, and `Unclear` when nobody knows whether the file is there. */
export async function saveToDrive(
	token: string,
	{ as, bytes, mime, name }: FileToSave,
	signal?: AbortSignal,
): Promise<SavedFile> {
	const started = await fetch(UPLOAD, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json; charset=UTF-8",
			"X-Upload-Content-Type": mime,
			"X-Upload-Content-Length": String(bytes.byteLength),
		},
		body: JSON.stringify({ name, mimeType: as ?? mime }),
		redirect: "error",
		signal: within(START_MS, signal),
	});
	if (!started.ok) throw await failed(started);
	const to = carriesTo(started);
	let response: Response;
	let body: unknown;
	try {
		response = await fetch(to, {
			method: "PUT",
			headers: { "Content-Type": mime },
			body: bytes as Uint8Array<ArrayBuffer>,
			redirect: "error",
			signal: within(CARRY_MS, signal),
		});
		if (response.ok) body = await response.json();
	} catch {
		throw new Unclear();
	}
	if (!response.ok) {
		if (!refused(response.status)) throw new Unclear();
		throw await failed(response);
	}
	const { id, name: called, webViewLink } = isRecord(body) ? body : {};
	if (typeof id !== "string") throw new Unclear();
	const page = typeof webViewLink === "string" ? URL.parse(webViewLink) : null;
	const url =
		page?.protocol === "https:" && page.host.endsWith(".google.com")
			? page.href
			: `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
	return { name: typeof called === "string" ? called : name, url };
}
