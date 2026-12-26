# Connector packs

A connector pack makes a connected service better to work with: words for the approval card, a view for results, and skills that tell agents how to do good work there. It is a folder of data. It holds no script and no HTML.

Without a pack a service works too: its card shows every field under a spoken name.

| Part | State |
| --- | --- |
| Packs for MCP services, built into Connections | Built |
| Packs from another plugin, through `Packs` | Built, tested with files only, no such plugin exists yet |
| Actions for a REST API without an MCP server | **Not built**, planned below |
| An agent in Pi writes a pack and a person adds it in the settings | **Not built**, planned below |

## The folder

```
notion/
  plugin.json                    name, version, links, prompts
  mcp.json                       the server the pack is for
  cards.json                     approval cards and result views (optional)
  skills/notion-pages/SKILL.md   what an agent should know (optional, several)
  LICENSE                        (optional)
```

Any other file makes Pi refuse the pack. `plugin.json` and `mcp.json` follow the open format of [agent-plugins.org](https://agent-plugins.org), skills the [Agent Skills](https://agentskills.io) format. `cards.json` is ours; what other clients do with it is untested.

### plugin.json

```json
{
	"$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
	"name": "notion",
	"version": "1.0.0",
	"description": "Searches, reads, writes and changes pages in Notion.",
	"extensions": {
		"tech.wizards.connections": {
			"links": ["www.notion.so"],
			"prompts": [{ "en": "Read our last three client meeting notes and write …", "de": "Lies unsere …" }]
		}
	}
}
```

- `name`: lowercase words with hyphens.
- `links`: the exact hosts a result may link to. A link to any other host isn't shown.
- `prompts`: up to 5, shown on the service's page. Real work a person would hand over, not something done with a click.

Words for people are `{ "en": "…", "de": "…" }`; only `en` is needed.

### mcp.json

```json
{ "mcpServers": { "notion": { "type": "streamable-http", "url": "https://mcp.notion.com/mcp" } } }
```

The pack is used for every connected service on the same host. It doesn't add the service: a person does that.

### cards.json

```json
{
	"version": 1,
	"actions": {
		"notion-create-pages": {
			"title": { "en": "Create pages in Notion" },
			"names": ["properties.title"],
			"fields": [
				{ "path": "pages", "label": { "en": "Pages" } },
				{ "path": "pages.content", "label": { "en": "Content" }, "as": "markdown" }
			],
			"result": {
				"view": "list",
				"heading": { "en": "Created in Notion" },
				"items": "pages",
				"title": "properties.title",
				"link": "url"
			}
		}
	}
}
```

The key is the tool's name as the service lists it. For each:

| Key | Does |
| --- | --- |
| `title` | The card's heading: what will happen, with the service's name in it (without it, Pi puts the name in front) |
| `names` | Where a thing's own name is, the first that is there. Used for lists and the answered card |
| `fields` | Labels and order. `path` goes through lists without numbers: `pages.content` is the content of every page |
| `fields[].as` | `markdown`, `date`, `link` and the others in `As` in `plugins/connections/pack.ts` |
| `fields[].values` | Words for fixed values; the value itself stays beside them |
| `fields[].minor` | `true` for a field nobody decides by, such as a sort order: it stands in one small line under the others |
| `rule` | `ask`: nobody can set the tool to Allow. `never`: agents don't get it |
| `result.view` | `page`, `list`, `table` or `record` |
| `result.items` | The list in the answer. Leave it out when the answer is the one thing |
| `result.title`, `link`, `text`, `fields` | Paths in one item |
| `result.inside` | The element of `text` that holds the text itself, when the service wraps it |

A result view needs an answer in JSON. When the answer has another shape than the pack thinks, nothing is shown and the agent still gets it whole.

### SKILL.md

Frontmatter with `name` (the same as its folder) and `description` (what it is for and when to read it), then the text, up to 20,000 characters. Agents see the description while the service can be used in their chat and read the text when they need it. Write what the tools' own descriptions don't say: what to look up first, where things belong, what a good result has, what goes wrong.

## Limits

Pi enforces these; tests are in `test/packs.test.ts` and `plugins/connections/test/given.test.tsx`.

- A pack can make rules stricter, never looser. A new action starts with **Ask first**.
- It can name, order and format fields, not leave one out. A field it doesn't know is shown.
- The service, the account, the address and **Show details**, the exact call, are drawn by Connections.
- Pictures from elsewhere are never loaded, links show their address, invisible characters are made visible, and Markdown that would hide a word is shown as plain text.
- When a pack changes what it says about an action, an earlier **Allow** for that action no longer counts.
- A pack sees no key, no sign-in and no call. What a result shows stays in the chat; Activity never has it.
- A broken pack is left out and reported. Connections' own packs come before others for the same server or name.

What they don't cover:

- A pack's words can be wrong: a heading can say less than the tool does. Use packs only from people you trust, and look at **Show details** when in doubt.
- A skill is text agents follow. It can't lift a rule, but it can give bad advice.
- An agent that may run commands on this computer can change Pi itself, and these limits with it.

## Make one

1. Connect the service in a test Pi, never with a real account first. Look at its tools and at what they answer.
2. Copy `plugins/connections/packs/notion` and change it. Start with the two or three actions people meet most.
3. Run `node scripts/packs.mjs`, which writes the folders into `packs/files.ts`, then `npm run check` and `npm test`.
4. Let an agent do a real task with it. Read every card: is it clear what will happen, without the details?

From another plugin's server code, give the files as text:

```ts
import { Packs } from "@wizards/pi-roam-connections/contract.server";

self.contribute(Packs, [{ "plugin.json": "…", "mcp.json": "…", "cards.json": "…" }]);
```

## Planned: actions for a REST API (not built)

For services with an API but no MCP server. A file `actions.json` beside `cards.json` would describe calls, again as data. The shape is a draft:

```json
{
	"version": 1,
	"server": { "url": "https://{account}.example.com/api", "key": { "header": "Authorization" } },
	"actions": {
		"list-invoices": {
			"description": "Lists invoices, 30 per page.",
			"method": "GET",
			"path": "/invoices",
			"query": { "page": { "type": "integer" } }
		}
	}
}
```

- One host per connection. The person types the address and confirms it, and types the key into Pi's own form. Neither the pack nor an agent sees the key, and it goes to that host alone.
- Only `GET` counts as reading. Everything else asks each time. `DELETE` stays off.
- The path, the query and the body are built from checked inputs. Inputs can't change the host or leave the path.
- Cards, results, rules and Activity work as for any other service.

Two services we would try:

- **gsales**: a REST API with resources such as customers, invoices and offers, 30 per page. It ignores a filter on a field it doesn't know, so a skill has to say which fields exist and to check the answer. Its keys open everything, so the rules in Pi are the only limit. PDFs, sending and status changes are in its SOAP API, which this format doesn't cover.
- **WordPress**: has an official [MCP adapter](https://wordpress.org/plugins/mcp-adapter/). With it a site is an ordinary MCP service, and a pack for it needs no REST actions. Its address differs per site, and today a pack names fixed hosts, so this needs a way to match by the person's own site. How to sign in is untested.

## Planned: a pack written by an agent (not built)

1. The agent reads this page and the service's documentation, and writes the folder.
2. Pi checks it as above and shows a person what it does: the server, each action with its rule, the prompts and the whole skill text.
3. The person adds it, for themselves or for a place. Until then nothing uses it. A change is shown and confirmed again.
