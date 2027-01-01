import { defineApp, router } from "apps";
import { requirements } from "./requirements.js";
import { archive, list, open, restore, seen } from "./tools/mail.js";
import { note } from "./tools/notes.js";
import { claim, send, sent, undo_send } from "./tools/sending.js";
import { deliver } from "./workflows/deliver.js";

export default defineApp(requirements, {
	tools: router({ list, open, seen, archive, restore, note, send, undo_send, claim, sent }),
	workflows: { deliver },
});
