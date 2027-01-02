// Draws what the inbox knows. Mail is other people's text: it only ever goes in as text.
const $ = (id) => document.getElementById(id);
const make = (tag, className, text) => {
	const element = document.createElement(tag);
	if (className) element.className = className;
	if (text !== undefined) element.textContent = text;
	return element;
};

function when(at) {
	if (!at) return "";
	const date = new Date(at);
	const day = new Date();
	if (date.toDateString() === day.toDateString()) return date.toLocaleTimeString([], { timeStyle: "short" });
	day.setDate(day.getDate() - 1);
	if (date.toDateString() === day.toDateString()) return "Yesterday";
	return date.toLocaleDateString("en", { day: "numeric", month: "short" });
}

function draw() {
	const { at, loaded, open, rows, search, unread } = inbox;
	$("title").textContent = open ? open.subject : "Inbox";
	$("count").textContent = open || !loaded ? "" : search ? `${rows.length} found` : `${unread} unread`;
	$("list").hidden = Boolean(open);
	$("reader").hidden = !open;
	if (open) drawOpen(open, rows[at]);
	else drawRows();
	const keys = open
		? [
				["Esc", "back"],
				["E", "archive"],
				["R", "reply"],
				["N", "note"],
				["Z", "undo"],
			]
		: [
				["J", "down"],
				["K", "up"],
				["Enter", "open"],
				["E", "archive"],
				["N", "note"],
				["C", "write"],
				["/", "search"],
				["Z", "undo"],
			];
	$("keys").replaceChildren(
		...keys.map(([key, what]) => {
			const button = make("button", "", ` ${what}`);
			button.type = "button";
			button.prepend(make("kbd", "", key));
			// Keys stay with the list, not with the button that was pressed.
			button.onclick = () => {
				button.blur();
				press(key);
			};
			return button;
		}),
	);
}

function drawRows() {
	const { at, loaded, next, problem, rows, search } = inbox;
	if (rows.length === 0) {
		const words = problem
			? problem
			: !loaded
				? "Loading your mail …"
				: search
					? "Nothing found."
					: "Inbox zero. All done.";
		return $("list").replaceChildren(make("p", "empty", words));
	}
	$("list").replaceChildren(
		...rows.map((row, index) => {
			const line = make("div", row.unread ? "row unread" : "row");
			line.setAttribute("role", "option");
			line.setAttribute("aria-selected", String(index === at));
			const what = make("span", "what");
			what.append(make("span", "subject", row.subject), make("span", "snippet", ` ${row.snippet}`));
			line.append(make("span", "from", row.from), what, make("time", "", when(row.at)));
			if (row.note) line.append(make("span", "note", row.note));
			line.onclick = () => {
				inbox.at = index;
				run(open);
			};
			return line;
		}),
	);
	$("list").children[at]?.scrollIntoView({ block: "nearest" });
	if (next && at > rows.length - 5 && inbox.more !== next) {
		inbox.more = next;
		run(() => load(true));
	}
}

function drawOpen({ messages }, row) {
	const note = row?.note ? [make("p", "note", row.note)] : [];
	if (messages.length === 0) return $("reader").replaceChildren(...note, make("p", "empty", "Opening …"));
	$("reader").replaceChildren(
		...note,
		...messages.map(({ address, at, from, text }) => {
			const one = make("section");
			const head = make("div");
			head.append(
				make("strong", "", from),
				make("span", "address", address === from ? "" : address),
				make("time", "", when(at)),
			);
			one.append(head, make("p", "", text));
			return one;
		}),
	);
}

let quiet;
function say(words, undo = false) {
	clearTimeout(quiet);
	$("said").hidden = false;
	$("said").textContent = undo ? `${words} Z takes it back.` : words;
	quiet = setTimeout(() => {
		$("said").hidden = true;
	}, 10_000);
}
/** Does something, and says so when it fails. */
async function run(work) {
	try {
		await work();
	} catch (error) {
		say(`That didn't work. ${reason(error)}`);
	}
}

/** The one form: a mail, an answer, or a note. */
let writing;
function write(kind, given = {}) {
	writing = { kind, given };
	$("writer").hidden = false;
	$("to").hidden = $("subject").hidden = kind === "note";
	$("to").value = given.to ?? "";
	$("subject").value = given.subject ?? "";
	$("text").value = given.text ?? "";
	$("text").placeholder = kind === "note" ? "A note only you see" : "";
	$("text").rows = kind === "note" ? 2 : 6;
	$("done").textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ Enter" : "Ctrl Enter";
	$("act").textContent = kind === "note" ? "save" : "send";
	$(kind === "note" || given.to ? "text" : "to").focus();
}
function leave() {
	$("writer").hidden = true;
	writing = undefined;
	document.activeElement?.blur();
}
