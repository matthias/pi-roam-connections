// What each key does. A button at the bottom does the same as its key.
const move = (by) => {
	inbox.at = Math.max(0, Math.min(inbox.rows.length - 1, inbox.at + by));
	if (inbox.open) run(open);
	else draw();
};
const back = () => {
	if (inbox.open) inbox.open = null;
	else if (inbox.search) find("");
	draw();
};
const find = (words) => {
	$("search").hidden = words === "";
	$("search").value = words;
	if (words === inbox.search) return;
	Object.assign(inbox, { search: words, rows: [], at: 0, loaded: false });
	draw();
	run(load);
};
const search = (words) => {
	$("search").blur();
	find(words);
};
const actions = {
	j: () => move(1),
	ArrowDown: () => move(1),
	k: () => move(-1),
	ArrowUp: () => move(-1),
	Enter: () => run(open),
	o: () => run(open),
	e: () => run(archive),
	z: () => (undos.length > 0 ? run(undos.pop()) : say("Nothing to undo.")),
	n: () => {
		const row = inbox.rows[inbox.at];
		if (row) write("note", { row, text: row.note });
	},
	c: () => write("mail"),
	r: () => {
		if (!inbox.open?.answer) return;
		const { answer, id, subject } = inbox.open;
		const again = /^re:/i.test(subject) ? subject : `Re: ${subject}`;
		write("mail", { to: answer.to, subject: again, thread: id, answers: answer.message });
	},
	"/": () => {
		$("search").hidden = false;
		$("search").focus();
	},
	Escape: back,
};
const press = (key) => actions[{ Esc: "Escape" }[key] ?? (key.length === 1 ? key.toLowerCase() : key)]?.();

addEventListener("keydown", (event) => {
	const { ctrlKey, key, metaKey, altKey, target } = event;
	if (target.matches("input, textarea")) {
		if (key === "Escape") {
			if (target.id === "search") search("");
			else leave();
		}
		if (key === "Enter" && target.id === "search") search(target.value.trim());
		if (key === "Enter" && target.id !== "search" && (metaKey || ctrlKey)) $("writer").requestSubmit();
		return;
	}
	if (ctrlKey || metaKey || altKey || (key === "Enter" && target.matches("button"))) return;
	const action = actions[key.length === 1 ? key.toLowerCase() : key];
	if (!action) return;
	event.preventDefault();
	action();
});
$("leave").onclick = leave;
$("writer").addEventListener("submit", (event) => {
	event.preventDefault();
	const { given, kind } = writing;
	const text = $("text").value;
	if (kind === "note") {
		leave();
		return run(() => keepNote(given.row, text));
	}
	const mail = {
		to: $("to").value.trim(),
		subject: $("subject").value,
		text,
		thread: given.thread ?? "",
		answers: given.answers ?? "",
	};
	if (!/\S@\S/.test(mail.to)) return $("to").focus();
	if (!text.trim()) return $("text").focus();
	leave();
	run(async () => {
		try {
			await send(mail);
		} catch (error) {
			write("mail", mail);
			throw error;
		}
	});
});

draw();
run(load);
// New mail, while nobody is in the middle of something.
setInterval(() => {
	if (!document.hidden && innerHeight > 0 && !inbox.open && !inbox.search && !writing) run(load);
}, 60_000);
