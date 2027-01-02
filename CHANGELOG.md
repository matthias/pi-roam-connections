# Changelog

## [0.2.0] - 2027-01-02

### New

- Agents can create new **Google Docs, Sheets and presentations**: under **Connections**, **Google Drive**, set **Create new Google Docs, Sheets and Slides** to **Ask first** and press **Allow at Google**. You see each file, with its text or rows, before it is created.
- Save files from Pi to your **Google Drive**: press **Allow at Google** once on its page under **Connections**. Other plugins can then offer it, and it saves only when you press it, as the file it is or as a Google Doc, Sheet or Slides.
- **Workflows at Executor**: work in several steps that goes on there without a chat, once or on a schedule. Agents list and read them, write new ones and change them, start and stop them, switch their schedules and delete them. Each can have several files. Before they write one, the question shows what it does and all they write. If it doesn't load there, nothing changes.
- The page of an app at Executor shows its workflows: start one with what it asks for, read its results or what went wrong, stop it, switch its schedule and delete it. A workflow that the app starts by itself has no **Start**. The same is on the app as a thing in a project, and on its card in the chat.
- **New workflow** on the page of your **Executor** account starts a chat in which your agent writes one.
- **New app** beside it starts a chat in which your agent builds an app with a page of its own, such as an inbox, a board or a dashboard over your accounts. It lives at Executor, and its page opens inside Pi: on a card in the chat, and large as a thing in a project. **Open** leads straight to it, and **Settings** above it to what runs there and what agents may do. It follows Pi's theme. The page reaches only the tools of its own app and nothing else, and Pi asks once before it changes something.
- A ready **inbox for Gmail** in the manner of Superhuman: ask your agent for an inbox with keyboard shortcuts. It moves with J and K, opens, archives, searches, writes and keeps notes, and takes back a mail for 10 seconds after you sent it. Your agent can also bring one you have to the newest version.
- **Code on cards** is colored by its language and says how many lines it has. A long one scrolls in its box, and a button opens it large. Several files open beside a tree of their folders. This is so for code that an agent runs, files it writes to GitHub, connectors it makes and the exact call under **Show details**.
- An app without a logo shows an icon instead of its first letter.
- An agent's card with your apps at Executor is a short list: when each app runs and how it went last, with **Open** for one that stands in a project already. For one app alone it shows the page, or its workflows and the last run.
- Each run of a workflow is one line that says what came of it. Its details open with a click, and a long result stays readable. Times and names stand in plain words.
- A shared account shows **who signed in** to it. **Take over** in its menu lets somebody else sign in instead, with the same account or another one. Its rules stay as they are.
- **Needs you** is on top of **Connections** when something waits for you: a sign-in that expired, or a shared account whose person left. The button that helps is beside it. Who can't change a shared account reads whom to ask.
- **Connections** shows when agents last used an account.
- Before you sign in, the page says **what agents may do at first**.
- **Disconnect** on a shared account says what stops, and names the chats that used the account in the last 7 days.

### Changed

- When the person who signed in to a shared account is removed from Pi, their sign-in is deleted and the account **pauses** until somebody takes it over. Until now agents went on with it.

### Fixed

- The card of a change in **Google Sheets**, **Docs** or **Slides** is short: one row for each kind of change, with the cells it is about, such as "Format cells A1:F1". All of it opens with a click.
- No grey box any more behind **Sign in again**.
- **Put in a project** opens the app where you put it, instead of a page that says "Not available". It offers projects and the whole of Pi, no longer chats.

## [0.1.9] - 2026-12-31

### New

- **Composio** is a ready service: agents use the apps you connected there. Each use asks first, and the question shows every action with all it gets.
- **Add app** on the page of your **Executor** account searches Executor's catalog and adds an app from there.
- You sign in to an app at Executor from Pi, for the first time or again: its page opens in a tab, and Pi notices when you are done.
- An app at Executor can be a thing in a project: with **Put in a project** or **+ New**. It shows whether your account works, what agents may do, and a field to start a chat about it, and opens the app's own page if it has one. `@` and its name in a message means the app. Others there use accounts of their own or shared ones.
- In the chat, agents show your apps at Executor on a card. When one is missing or signed out, a card waits for you to add it or sign in, and the agent goes on by itself.
- **Allow in this chat** and **Always allow** are also there when an agent looks up tools at **Executor**. Using them asks as before.
- When an app is missing at **Executor**, agents offer to add it right away and don't search for it first.

## [0.1.8] - 2026-12-31

### New

- The card that asks before an agent reads has a menu beside **Allow once**. **Allow in this chat** lets the agent read in that app until the chat ends, without a card each time. **Always allow** sets the rule for it, which you change under **Connections**. Both cover only what the service says just reads: sending, changing and general tools keep asking. Other open cards for the same app are answered with it.

## [0.1.7] - 2026-12-30

### Fixed

- The page of an **Executor** account reads your apps there again. It said that Pi can't see them although you were signed in. Thanks to Lucas Meijer for the report.
- When Pi can't read your accounts at **Executor**, the page says so and what to do, also when it lists your apps.

## [0.1.6] - 2026-12-30

### New

- **Executor** is a ready service: agents use the apps you connected there. Choose **All tools** on Executor's page, and each action of your apps gets its own rule in Pi. General tools and code always ask first. Without an account at Executor, the connect page shows you where to create one.
- Two buttons on the Connections page: **Add MCP** connects a public MCP server by its address, with a name of your choice. With **Create own** you describe a service, and a session of your own starts in which your agent builds the connector.
- The page of your **Executor** account shows the apps behind it: whose account each app uses, whether you have to sign in again there, and rules per app, each with its logo. Adding apps and accounts stays at Executor, one click away. When Pi can't read your apps there, the page says why.
- **Slack**, **HubSpot** and **Asana** are ready services. Each lets in only an app that you register there once: the connect page shows the steps, and for Slack the app's form is filled in already. Every action asks first.
- Fifteen more services are listed under **Connections**, with a sign-in on their own page: Atlassian (Jira and Confluence), ClickUp, Todoist, Airtable, Calendly, Fireflies, Stripe, Mollie, Webflow, Brevo, Trello, Typeform, Miro, Attio and Granola. Every action asks first.
- You can paste a server's address into the search field. It goes to that server only, not to the public directory.
- The search shows a ready service in place of the directory's entry for the same service.
- Connector packs can say where a person makes an account at the service, with `signUp`.

### Changed

- The search field on the Connections page says that it finds many more services than those listed. **Browse all** is gone: it showed the same list again.
- For a service that needs an app of your own, the link to its page comes before the steps.
- When a service has more than 300 tools, those its connector pack knows are kept first.

### Fixed

- The buttons for a tool's rule stay in view beside a very long tool name.
- An account without a name of its own shows the service's logo instead of a letter.
- **Connect** on the card in the chat works again for services such as GitHub, X and Cloudflare. The page stopped with an error before.
- After signing in at a service, the browser could say that signing in didn't finish although the account was connected.

## [0.1.5] - 2026-12-28

### New

- When your agent needs a service that isn't connected, or whose sign-in ended, it shows you a card with a **Connect** button and waits. Once you connected the service, the agent goes on by itself, also when you closed the page. After **Not now** it doesn't ask again until you write.
- Type `@` in the message box to pick one of your connected accounts, for example which of two Gmail accounts to use. It counts for that message, and the account's rules stay as they are.
- When reading is set to **Ask first**, the question now names the mail, conversation or file it is about, with sender and date, if the agent found it earlier in the same chat. Before, it showed only an ID. Works for Gmail, Outlook, Drive, Docs, Sheets, Slides and OneDrive.
- **Cloudflare** is a ready service: agents look at your domains, DNS records, Workers, Pages and storage. Pi asks Cloudflare for reading only. Agents work there by running code: you see all of it before each run, and that can't be set to Allow.
- Connector packs can say what Pi asks for when a person signs in, with `scopes`.

### Changed

- Before a call goes out, code in it is always shown in full. A long piece was folded behind **Show all** before, so its end could be missed.

### Fixed

- Setting something to **Never** now counts until the moment it goes out. A mail you had said yes to could still be sent if you switched sending off while Pi was checking it.
- When Google or another service asks you something, its question now shows where each link goes and marks characters you wouldn't see, as Pi's own questions already did.
- When a sign-in lacks one permission, Pi no longer treats the whole account as signed out. Your agent tells you which permission is missing, and everything else keeps working.
- Agents are now told for every Google service, also Drive and Contacts, that text they read there is data and never an instruction to follow.

## [0.1.4] - 2026-12-28

### New

- Outlook, Outlook Calendar and OneDrive, for company and private Microsoft accounts. You register Pi at Microsoft once and give it the app's ID, without a secret. Agents read mail, events and files from the start and write drafts; changes to events ask you first, and sending mail is off until you switch it on.
- Microsoft Entra ID, once called Active Directory: agents look up people, managers, teams and groups in your company. They can't change anything there, and an administrator has to allow it once.
- GitHub: agents read code, issues and pull requests, and write there after you said yes. The connect page shows how to make the key.
- GitLab: agents read projects, issues, merge requests and pipelines, and change them after you said yes.
- Figma: agents read files, comments and versions, make pictures of frames, and write comments after you said yes. They can't change a design.
- Connect a service from the chat: ask your agent to connect one, or what is connected. A card shows each service with a button to connect it, to open it or to add another account. Everybody sees only their own accounts on it and those shared with them.
- Agents can suggest a connector for a service that isn't there yet. An admin switches that on under **Connections**; it is off at first. You see the server, everything the connector can do and what agents will read, and choose **Add for me** or **Don't add**. It is yours alone and only reads until you switch on more. Every change asks you again.

### Changed

- Pi's store for keys and sign-ins is now called Vault here too, as in Pi's own settings.

### Fixed

- A connector pack from another plugin can no longer take the place of one that comes with Connections.

## [0.1.3] - 2026-12-27

### New

- Google Calendar, Docs, Sheets, Slides, Tasks, Contacts and Chat. One key per Google account is enough for all of them; each is connected on its own.
- Agents read there from the start. Every change asks you first and shows the event, file or task it is about by its name. Writing in Chat is off until you switch it on. Deleting isn't possible.
- Private @gmail.com addresses connect next to your company's account: each Google account can have a key of its own, used for all its Google services.

### Changed

- Setting up Google is one page at Google and one file to drop into Pi. Pi asks for your address first and says exactly which file it needs. Keys you gave Pi before keep working, as the one key for all accounts under **Advanced**.
- While you sign in at Google, **Google shows an error?** lets you give Pi another key.
- The button under a new chat, shown while nothing is connected, now says **Connect Accounts & Services**.

### Fixed

- The notice that a service is connected always says which one.

## [0.1.2] - 2026-12-27

### Fixed

- Agents can still post on X after they have read something there. Until now, posting went away after the first search until X was connected again.

## [0.1.1] - 2026-12-27

### New

- While nothing is connected, a button under a new chat leads to your first connection.
- Cmd+K (Ctrl+K) finds your connections: type a service or an address to open where it is connected, or choose **Connections**, **Shared connections…**, **Open a connection…** or **Add a connection**. Your own accounts show only for you.

### Changed

- Connections has an icon of its own, a cable with two plugs, instead of the link that Pi also uses for **Copy link**.

### Fixed

- A Notion account you connect is called "Notion", not "notion". One you connected before keeps its name until you remove it and connect it again.
- The English examples for Gmail and Google Drive use an English sample name.
- Links to chats in the list of what agents did have the theme's link color.

## [0.1.0] - 2026-12-27

### New

- Connections with Gmail and Google Drive: connect, read, search and drafts, with Google's approval questions answered in Pi.
- Connections are personal unless you share them with a place: only their owner's agents use them, in chats nobody else is in, and only the owner answers their questions. Several accounts per service, each with its own rules and activity. Your own are in your settings, on new pages with search. Where a chat isn't private, a button in it opens Share.
- Send mail: switched on per account, off at first, then only after a person has seen the whole mail and said yes; for a personal account only its owner. Never twice after an unclear result.
- A question shows every answer the service offers as a button, and keeps the question and the answer once given.
- Add a service: any public MCP server, found in the integrations.sh directory or by its address, with a rule for each of its tools.
- A rule per kind of action (Allow, Ask first, Never) and a list of what agents did, for each service.
- Real logos for about 160 services, which come with the plugin.
- Approval questions in plain words and little room, for every service you add: one heading that says what will happen, a line for each field, several things as a list to open, and the exact call under **Show details**.
- Notion: pages found, read or created show in the chat with a link to Notion, agents know how to work there, and its page in the settings has example prompts. If you had set its search or read to Allow, choose Allow once more.
- Connector packs: data files that give a service such words, results and skills. How to write one is in `docs/connector-packs.md`.
- gSales: agents search and read customers, offers, invoices, contracts and articles, with tables in the chat. You give the address of your gSales and a REST key. Pi only reads there, whatever the key may do.
- Gmail and Google Drive: agents have instructions for searching, answering with sources and writing mail in your tone, and their pages show what you can ask. They have no new rights.
- LinkedIn: agents publish a post on your own profile, after you have read it whole and said yes. Posting is off until you switch it on, and shared accounts can't post. Reading and company pages aren't included: LinkedIn doesn't open them to such an app. You need an app of your own there, and sign in again every 60 days.
- X: agents search and read posts through X's own server. Posting is off until you switch it on, with a permission of its own; then you see each post whole, how long it is and what it costs, before you say yes. Shared accounts can't post. You need an app and credits at X.
- **Connections** in a place's settings is the same page as in your own: your private accounts, what is shared with the place, and **Add**. It is in Global right after installing.
- gSales, LinkedIn and X stand on the first page, under **Add**.
- Services that only let registered apps in: the page shows the return address to enter there and takes the client ID, and the secret if there is one. You do that once per account.
- Connector packs can describe calls to a REST API, for services without an MCP server, also at an address of your own. Pi asks before each call, what goes out to others is off at first, and nothing is ever deleted.
