// What the inbox knows, and what it asks of the app. What a key does shows at once; if Gmail then refuses, it is put back.
const inbox = { rows: [], unread: 0, next: "", at: 0, open: null, search: "", loaded: false, problem: "" };
/** How to take the last thing back, the newest at the end. */
const undos = [];

/** Why something failed, in words for a person: what Executor puts around them stays out. */
const reason = ({ message }) =>
	/Gmail is busy/.test(message)
		? "Gmail is busy right now."
		: message.replace(/^.*?The app threw Error: /s, "").slice(0, 200);

async function load(more = false) {
	const search = inbox.search;
	const had = new Map(inbox.rows.map((row) => [row.id, row]));
	const known = inbox.rows.flatMap(({ id, version }) => (version ? [`${id}:${version}`] : [])).join(" ");
	let found;
	try {
		found = await pi.call("list", { search, page: more ? inbox.next : "", known });
	} catch (error) {
		// What is there stays. Looking for news goes on each minute.
		if (more) throw error;
		if (search !== inbox.search || inbox.rows.length > 0) return;
		inbox.problem = `${reason(error)} It is tried again in a minute.`;
		return draw();
	}
	if (search !== inbox.search) return;
	const selected = inbox.rows[inbox.at]?.id;
	// What didn't change comes without its words.
	const rows = found.rows.map((row) => ({ ...had.get(row.id), ...row }));
	inbox.rows = more ? [...inbox.rows, ...rows.filter(({ id }) => !had.has(id))] : rows;
	inbox.problem = "";
	inbox.unread = found.unread;
	inbox.next = found.next;
	inbox.loaded = true;
	inbox.at = Math.max(
		0,
		inbox.rows.findIndex(({ id }) => id === selected),
	);
	draw();
}

async function archive() {
	const row = inbox.rows[inbox.at];
	if (!row) return;
	const at = inbox.at;
	const putBack = () => {
		inbox.rows.splice(at, 0, row);
		if (row.unread) inbox.unread++;
		inbox.at = at;
		draw();
	};
	inbox.rows.splice(at, 1);
	if (row.unread) inbox.unread--;
	inbox.at = Math.min(at, Math.max(0, inbox.rows.length - 1));
	inbox.open = null;
	draw();
	const done = pi.call("archive", { id: row.id });
	const undo = async () => {
		putBack();
		say("Back in the inbox.");
		await done;
		await pi.call("restore", { id: row.id });
	};
	undos.push(undo);
	say("Archived.", true);
	try {
		await done;
	} catch (error) {
		if (undos.includes(undo)) {
			undos.splice(undos.indexOf(undo), 1);
			putBack();
		}
		throw error;
	}
	if (inbox.rows.length < 10 && inbox.next) await load(true);
}

async function open() {
	const row = inbox.rows[inbox.at];
	if (!row) return;
	inbox.open = { id: row.id, subject: row.subject, messages: [] };
	draw();
	const thread = await pi.call("open", { id: row.id });
	if (inbox.open?.id !== row.id) return;
	inbox.open = thread;
	draw();
	if (!row.unread) return;
	await pi.call("seen", { id: row.id });
	row.unread = false;
	inbox.unread--;
	draw();
}

async function keepNote(row, text) {
	const before = row.note;
	row.note = text.trim();
	draw();
	try {
		await pi.call("note", { id: row.id, text });
	} catch (error) {
		row.note = before;
		draw();
		throw error;
	}
	say(row.note ? "Note saved." : "Note removed.");
}

async function send(mail) {
	const { id } = await pi.call("send", mail);
	const undo = async () => {
		const { undone } = await pi.call("undo_send", { id });
		if (!undone) return say("It was sent already.");
		say("Not sent.");
		write("mail", mail);
	};
	undos.push(undo);
	say("Sent in 10 seconds.", true);
	setTimeout(() => {
		const at = undos.indexOf(undo);
		if (at < 0) return;
		undos.splice(at, 1);
		say("Sent.");
	}, 10_000);
}
