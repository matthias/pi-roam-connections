# Connections

Gmail, Google Drive and other services for Pi's agents.

It needs Pi Roam 1.11 or newer.

**In the Mac app**, and wherever Pi has no npm: open **Plugins**, choose **Add plugin** and enter `git:github.com/matthias/pi-roam-connections@plugin`. This needs git. On a Mac without Apple's Command Line Tools, run `xcode-select --install` in Terminal first.

**With npm** (coming soon, the package is not on npm yet):

```bash
pi-roam plugin install npm:@getwizards/pi-roam-connections
```

This is an early version. gSales, LinkedIn and X have only been tested against simulated services so far, not with real accounts.

Gmail and Drive go through Google's own MCP servers: agents search, read and write drafts there. Sending mail is off until a person switches it on, and then a person sees every mail before it goes out. Agents can't delete, share, label or change anything. Any other service with a public MCP server can be added.

When Google wants a person to approve a call, the question appears in the conversation and the Inbox, with every answer Google offers. Once answered, it keeps the question and says what was chosen. The call waits, also over a restart. When Google holds results back, the agent and the person are told.

## Personal and shared

A connection is **personal** unless you choose otherwise.

- **Personal**: agents use it only in chats that are yours alone. As soon as someone else is in the chat or wrote in it, it doesn't work there. Admins of the whole Pi can open every chat, so their access alone doesn't count, but a message by them does. Pi checks this on the server before every call and again after an approval, and refuses when it can't tell. Only you see the account, its rules and its activity, and only you answer its questions.
- **Shared**: for mailboxes such as office@. Everyone with access to the place you choose can have agents use it there. Editors and Admins of the place answer its questions and change its rules.

You can share a personal account later, with a confirmation of its own, and take it back. Taking it back ends the others' use at once. When a person is removed from Pi, their personal sign-ins are deleted.

Pi finishes a sign-in by itself, also when the page it was started on is closed or reloaded meanwhile. Then you are on the page the account belongs to: your own connections, or those of the place you share it with.

A service can have several accounts, each with its own sign-in, rules and activity. One is the default. Agents see the accounts they may use by address. Without a name they read from the default; for drafts and sending they must name the account, and the question to you shows it.

A chat in a shared place is open to the people there. For personal accounts it has to be private: when you ask for one there, the chat shows a button that opens **Share**, where **Private** is. In a Pi with only one person nothing has to be turned on.

## Connect

1. In Pi, open your own settings, then **Connections**, or **Connections** in a place's settings. It is the same page: there it also shows what is shared with the place. Your private accounts are seen only by you.
2. Press **Connect** beside a service and choose **Only me** or **Share with the team**. The first time with Google, Pi walks you through the Google client: turn on the services in your Google project, create a client of the type **Desktop app**, and give Pi its file. Pi keeps it in its Secrets, once for all accounts.
3. The service's page opens. Allow the access there.

Press a connected service for its accounts, what agents may do with each and what they did. An account's menu has **Reconnect**, **Disconnect**, sharing and the default. The client can be replaced under **Advanced**.

Pi asks Google for `gmail.readonly`, `gmail.drafts.create` and `drive.readonly`, and for `gmail.send` only once sending is switched on. Disconnecting deletes the sign-in from Pi; to take the access back at Google as well, use your Google account's page for connected apps.

Connections made with an earlier version become personal for the person who connected them, without a new sign-in. If Pi can't tell who that was, the connection stays off until someone claims it by signing in.

## What this doesn't protect

- Admins of the whole Pi can open every chat, and mail already shown in a chat stays visible to whoever joins it later.
- Agents with a command line run commands as the user Pi itself runs as. Such a command can read and change Pi's stored data, that of other people's chats too, and the key file of Pi's file vault beside it, which decrypts the saved sign-ins. Moving the key to the macOS Keychain (**Settings → Things → Vault**) doesn't change that: Pi reads it there with a system command that any program of the same user can run. Personal connections keep other people and their agents from using your account through Pi. They don't protect against a person whose agent may run commands on that computer. Give such agents only to people you trust with it, or run them on another computer.
- Chats that agents start without a person of their own can't use personal accounts.

## Add a service

Press **Add a service** and search, or give the address of an MCP server. Pi looks at the server and shows its real address, where the entry comes from and what sign-in it takes. Only then can it be added.

- The search goes to [integrations.sh](https://integrations.sh), a public directory. Pi asks it only while someone searches or looks at a result, keeps no copy, and doesn't check its entries.
- Pi connects over https to public addresses only. It refuses private networks, also when a public name points there, and redirects to another host.
- Sign-in: none, on the service's own page where Pi can register itself or with an app you registered there, or with a key. Keys and sign-ins are kept in Pi's Secrets and go to that server alone.
- An added service doesn't tell Pi whose account it is. When it is connected already, Pi asks whether to renew that account or to add another one.
- Logos come with the plugin, so nobody learns which services you use. A service gets one by its server's domain, never by its name alone; one without a logo here shows its first letter. The logos and names belong to their owners.
- For an app of your own, the page shows the return address to enter at the service, always `http://127.0.0.1:21847/callback`. The browser comes back to it on the computer Pi runs on. If your browser is on another one, that page doesn't load; paste its address into Pi instead.
- Not supported yet: services with only an API (OpenAPI, GraphQL) or a command line tool.
- Names, descriptions and answers of an added service are text by others. Agents are told to treat them as data.

Every tool of an added service starts with **Ask first**. **Allow** can be chosen only for tools the service marks as read-only; Pi can't check that mark. When a tool's description, inputs or marks change, an allowed tool goes back to asking.

A service may ask a person something while its call is out. That call waits up to 15 minutes and doesn't survive a restart of Pi: the agent then has to call again.

## Connector packs

A pack makes a service better to work with. It gives the approval card its words, shows results in the chat with a link to the service, and brings skills that agents read when they work there. Notion comes with one; its page in **Connections** also has example prompts. Gmail and Google Drive have skills and example prompts too; what agents may do there stays as described here.

**X** has one as well: agents search and read posts, and can publish one after you switch that on. X asks you a second time for it, and it works only from your own account, never from a shared one. Before each post you see its text, its length and its price. X charges for reading too, and you need an app of your own there.

**LinkedIn** can only publish posts on your own profile, with the same rules. It can't read, and it can't post for a company page. LinkedIn ends the sign-in after 60 days; you then sign in again.

Packs are data, without scripts or HTML. They can make rules stricter, never looser, and can't hide a field. How to write one, and what isn't built yet: `docs/connector-packs.md`.

## Rules and Activity

Gmail and Drive have one rule per kind of action: **Allow**, **Ask first** or **Never**. Reading and drafts start as Allow. Sending starts as Never and can only be set to **Ask first**. Deleting and sharing aren't possible, whatever a rule says. No model takes part in the decision, a missing rule means no, and so does anything that goes wrong before the call goes out.

Every account has its own rules and its own activity.

With **Ask first**, a person sees the whole call in the conversation and the Inbox: what it does, the account, and every field in words. Several things, such as five pages, are a list to open one by one. **Show details** has the exact call. Their yes counts for that call, once. Google may still ask its own question after that.

**Activity** lists the calls, the newest first: when, who, where, which action, the rule and how it ended. It never keeps what was in a call or an answer. Lines go after 90 days, and a service keeps about the last 500.

## Send mail

Open Gmail in **Connections** and set **Send mail** to **Ask first** for the account that may send. Pi says why Google asks once more, then opens Google's page for `gmail.send`, the narrowest permission that sends. Without it, reading and drafts keep working and sending stays off. Set back to **Never**, Pi stops at once; the next **Reconnect** also gives the permission up.

The card names the account and shows what goes out as plain text: from, to, cc, bcc, subject, the attachments' names and the whole text. **Send** counts for exactly this mail, once. Google may still ask its own question; the card then says that it is Google's. For a personal account only its owner can say yes. Sharing an account switches sending off; it can be switched on again in the place's settings, where Editors and Admins then answer.

- Agents can send a new mail, answer in a conversation, or send a draft. Pi reads a draft for the card and again right before it goes out; when it changed, nothing is sent and the agent has to ask again.
- To forward, an agent sends a new mail with the text in it. Google's own forward tool would need the right to change and trash mail, so Pi leaves it out. The original's attachments don't come along.
- Pi refuses what the card couldn't show: HTML or a signature given by the agent, invisible characters, drafts with pictures or unusual formatting, mails over about 20,000 characters.
- When sending breaks off, by a timeout or a restart, Pi says that it is unclear and points to Gmail's Sent folder. It never sends that mail again by itself.

## For other plugins

Server code of another plugin reaches a service through `Calls`, by the same rules, questions and log:

```ts
import { Calls } from "@getwizards/pi-roam-connections/contract";

const calls = self.get(Calls, { connections });
const round = await calls.call(
	{
		by: { who: "wizard", id: wizard, session, limits: { read: "allow", draft: "ask" } },
		call: { service: "gmail", tool: "search_threads", arguments: { query } },
	},
	ctx,
);
```

- Only shared accounts can be reached. Name the `account`; without it, reading uses the default and everything else is refused.
- Check first that whoever you act for may use this connections thing. `Calls` can't know.
- `limits` can only narrow the connection's rules; a kind it doesn't name is refused. The kind of every added service's tool is `tool`.
- `complete` has the result, `refused` says why nothing was done. `unclear` means nobody knows whether a mail went out: never send it again without asking a person.
- `ask` means a person has to allow it: raise a `ConsentRequest` (`@getwizards/pi-roam-connections/requests`) with the service, the account's name as `account`, the tool, arguments, `line` and the round's `card` and `mail` where it has them, then send the same call with `line` and the request's id as `approval`.
- `view` beside `complete` is the result as a pack shows it, for the chat.
- `input` means the service asks something: send the same call with `line` and `answers`, or without `answers` when nobody answered.

A plugin can bring connector packs of its own through `Packs` (`@getwizards/pi-roam-connections/contract.server`), see `docs/connector-packs.md`.

## Work on it

```sh
npm install --ignore-scripts
npm run check
npm test
npm run test:page
```

How changes get into the changelog, and how a release is made: [RELEASING.md](RELEASING.md).

Needs Pi Roam 1.11 or newer and Node 26.15.1; the tests need 1.12. The tests use a fake Google, a fake directory and fake servers, and no real account.

MIT. Parts are adapted from howaboua-agent-stuff, see `THIRD-PARTY-NOTICES`.
