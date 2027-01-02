# Connections Plugin for Pi Roam

Gmail, Google Drive, Outlook, OneDrive, Notion, Slack, Executor, Composio and other services for Pi's agents. Each account belongs to you alone unless you share it, and you decide what agents may do with it.

<img src=".github/readme/connections.png" width="720" alt="The Connections page in Pi, with accounts only for you, accounts shared with the team, and services to add">

It needs [Pi Roam](https://pi.dev/roam) 1.11 or newer.

## Install

### Ask Pi

Copy this into a chat in Pi Roam. Your agent then installs the plugin.

```text
Install the Connections plugin in this Pi.

1. Install the plugin source git:github.com/matthias/pi-roam-connections@plugin with your tool pi__control__plugins__install, not in the terminal.
2. Check with pi__control__plugins__list that Connections is on and loaded.
3. Then tell me what to do next: open my settings, then Connections, and press Connect beside a service.

If the installation fails, show me the error and how to do it by hand: press Cmd+K, type "plugins", open the Plugins page, choose "Add plugin", paste git:github.com/matthias/pi-roam-connections@plugin, press "Look up", then "Install".
If git is missing on this Mac, tell me to run xcode-select --install in Terminal first.
If you aren't allowed to install plugins, tell me that this chat's agents need Work on "This device".

Install and change nothing else.
```

This needs an AI model connected in Pi, and agents with Work on "This device" in that chat. The owner of a Pi has that already in an ordinary chat. Like any plugin with server code, Connections runs with access to all of your Pi's data.

### By hand

Press Cmd+K, type "plugins" and open the Plugins page. Choose **Add plugin**, paste this, press **Look up**, then **Install**:

```text
git:github.com/matthias/pi-roam-connections@plugin
```

Both ways work in the Mac app, and wherever Pi has no npm. They need git. On a Mac without Apple's Command Line Tools, run `xcode-select --install` in Terminal first.

### With npm

```bash
pi-roam plugin install npm:@getwizards/pi-roam-connections
```

This is an early version. Tell us what works and what doesn't: [open an issue](https://github.com/matthias/pi-roam-connections/issues).

## Services

| | Service | What agents can do | At first |
| :---: | --- | --- | --- |
| <img src=".github/readme/logos/gmail.svg" width="36" height="36" alt="Gmail logo"> | **Gmail** | Search and read mail, write drafts, send | Reading and drafts allowed, sending off |
| <img src=".github/readme/logos/google-drive.svg" width="36" height="36" alt="Google Drive logo"> | **Google Drive** | Search and read files, create new Google Docs, Sheets and Slides | Reading allowed, creating off |
| <img src=".github/readme/logos/google-calendar.svg" width="36" height="36" alt="Google Calendar logo"> | **Google Calendar** | Find events and free times, create and change events, answer invitations | Reading allowed, changes ask first |
| <img src=".github/readme/logos/google-docs.svg" width="36" height="36" alt="Google Docs logo"> | **Google Docs** | Read and edit documents | Reading allowed, changes ask first |
| <img src=".github/readme/logos/google-sheets.svg" width="36" height="36" alt="Google Sheets logo"> | **Google Sheets** | Read and edit spreadsheets | Reading allowed, changes ask first |
| <img src=".github/readme/logos/google-slides.svg" width="36" height="36" alt="Google Slides logo"> | **Google Slides** | Read and edit presentations | Reading allowed, changes ask first |
| <img src=".github/readme/logos/google-tasks.svg" width="36" height="36" alt="Google Tasks logo"> | **Google Tasks** | Read, create, change and complete tasks | Reading allowed, changes ask first |
| <img src=".github/readme/logos/google-contacts.svg" width="36" height="36" alt="Google Contacts logo"> | **Google Contacts** | Look people up | Allowed |
| <img src=".github/readme/logos/google-chat.svg" width="36" height="36" alt="Google Chat logo"> | **Google Chat** | Search and read messages, write messages | Reading allowed, writing off |
| <img src=".github/readme/logos/microsoft-outlook.svg" width="36" height="36" alt="Outlook logo"> | **Outlook** | Search and read mail and attachments, write drafts, send | Reading and drafts allowed, sending off |
| <img src=".github/readme/logos/microsoft-outlook.svg" width="36" height="36" alt="Outlook Calendar logo"> | **Outlook Calendar** | Find events and free times, create and change events, answer invitations | Reading allowed, changes ask first |
| <img src=".github/readme/logos/microsoft-onedrive.svg" width="36" height="36" alt="OneDrive logo"> | **OneDrive** | Search and read files | Allowed |
| <img src=".github/readme/logos/microsoft.svg" width="36" height="36" alt="Microsoft logo"> | **Microsoft Entra ID** | Look up people, teams and groups of your company, in what used to be called Active Directory | Allowed |
| <img src=".github/readme/logos/notion.svg" width="36" height="36" alt="Notion logo"> | **Notion** | Search, read, write and change pages | Asks first |
| <img src=".github/readme/logos/github.svg" width="36" height="36" alt="GitHub logo"> | **GitHub** | Read code, issues and pull requests, write issues, comments, files and pull requests, merge | Asks first |
| <img src=".github/readme/logos/gitlab.svg" width="36" height="36" alt="GitLab logo"> | **GitLab** | Read projects, issues, merge requests and pipelines, write and change them | Asks first |
| <img src=".github/readme/logos/cloudflare.svg" width="36" height="36" alt="Cloudflare logo"> | **Cloudflare** | Look at domains, DNS, Workers, Pages and storage, and change them if you allow that at Cloudflare | Asks first, each time for code |
| <img src=".github/readme/logos/composio.svg" width="36" height="36" alt="Composio logo"> | **Composio** | Use the apps you connected at Composio | Asks first, each time an app is used |
| <img src=".github/readme/logos/executor.svg" width="36" height="36" alt="Executor logo"> | **Executor** | Use the apps you connected at Executor, such as an issue tracker or a database | Asks first, each time for code and general tools |
| <img src=".github/readme/logos/figma.svg" width="36" height="36" alt="Figma logo"> | **Figma** | Read files, comments and versions, make pictures of frames, write comments | Asks first |
| <img src=".github/readme/logos/gsales.svg" width="36" height="36" alt=""> | **gSales** | Read customers, offers, invoices, contracts and articles | Asks first |
| <img src=".github/readme/logos/slack.svg" width="36" height="36" alt="Slack logo"> | **Slack** | Search and read messages, files and canvases, write messages and canvases | Asks first |
| <img src=".github/readme/logos/hubspot.svg" width="36" height="36" alt="HubSpot logo"> | **HubSpot** | Search and read contacts, companies, deals and campaigns, change them | Asks first |
| <img src=".github/readme/logos/asana.svg" width="36" height="36" alt="Asana logo"> | **Asana** | Search and read tasks, projects and goals, create and change them | Asks first |
| <img src=".github/readme/logos/x.svg" width="36" height="36" alt="X logo"> | **X** | Search and read posts, publish a post | Reading asks first, posting off |
| <img src=".github/readme/logos/linkedin.svg" width="36" height="36" alt="LinkedIn logo"> | **LinkedIn** | Publish a post on your own profile | Posting off |

All of Google's services go through its own MCP servers. Agents can't delete, share or label files, mails, events or tasks there. They can create new documents, spreadsheets and presentations once you switch it on for Google Drive: you see each one before it is created. An edit can take text, rows or slides out of a file; you see it before you allow it, and the file's version history keeps the old state.

Microsoft's services go through Microsoft Graph. Agents can't delete anything there, and they only read in OneDrive and in Entra ID. They read Word, Excel, PowerPoint and text files and look at pictures, but not yet at PDF files, and they don't search SharePoint or Teams. When an event has guests, Outlook writes to them at once; the dialog says so. Free times of others and Entra ID need a company account.

**Ready to connect with a sign-in on their own page**, every action asks first: Linear, Canva, monday.com, Atlassian (Jira and Confluence), ClickUp, Todoist, Airtable, Calendly, Fireflies, Stripe, Mollie, Webflow, Brevo, Trello, Typeform, Miro, Attio and Granola.

**Any other service with a public MCP server** can be added by search or by its address. For example, these run one:

| <img src=".github/readme/logos/airtable.svg" width="36" height="36" alt=""> | <img src=".github/readme/logos/intercom.svg" width="36" height="36" alt=""> | <img src=".github/readme/logos/linear.svg" width="36" height="36" alt=""> | <img src=".github/readme/logos/miro.svg" width="36" height="36" alt=""> | <img src=".github/readme/logos/monday.svg" width="36" height="36" alt=""> | <img src=".github/readme/logos/sentry.svg" width="36" height="36" alt=""> | <img src=".github/readme/logos/stripe.svg" width="36" height="36" alt=""> | <img src=".github/readme/logos/todoist.svg" width="36" height="36" alt=""> | <img src=".github/readme/logos/webflow.svg" width="36" height="36" alt=""> |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Airtable | Intercom | Linear | Miro | monday.com | Sentry | Stripe | Todoist | Webflow |

We haven't tried each of these. Some services only let in apps they know or that you register there. More: [Add a service](#add-a-service).

## Personal and shared

When you connect an account, Pi asks who may use it. It is **personal** unless you choose otherwise.

<img src=".github/readme/connect.png" width="720" alt="Connecting a Gmail account: its address, then Only me or Share with the team">

| | Personal: **Only me** | Shared: **Share with the team** |
| --- | --- | --- |
| Meant for | Your own mailbox, files and notes | Accounts of the team, such as office@ |
| Where agents use it | Only in chats that are yours alone | In every chat of the place you share it with |
| Who can have agents use it | You | Everyone with access to that place |
| Who answers the confirm dialog | Only you | Editors and Admins of the place |
| Who sees its rules and activity | Only you | Editors and Admins of the place |
| Sending mail | Off until you switch it on | Off until an Editor or Admin switches it on |
| Posting on X and LinkedIn | Off until you switch it on | Not possible |

**When someone joins your chat**, your personal accounts stop working there. The same goes for a chat someone else wrote in. Admins of the whole Pi can open every chat, so their access alone doesn't count, but a message by them does. Pi checks this on the server before every call and again after an approval, and refuses when it can't tell.

You can share a personal account later, with a confirmation of its own, and take it back. Taking it back ends the others' use at once. When a person is removed from Pi, their personal sign-ins are deleted.

A shared account says who signed in to it. When that person is removed from Pi, their sign-in is deleted and the account **pauses**: agents can't use it until an Editor or Admin presses **Take over** and signs in, with the same account or another one. Its rules stay as they are. Somebody else can also take it over before. When the person only loses access to the place, the account goes on, and Editors and Admins are told.

Pi finishes a sign-in by itself, also when the page it was started on is closed or reloaded meanwhile. Then you are on the page the account belongs to: your own connections, or those of the place you share it with.

A service can have several accounts, each with its own sign-in, rules and activity. One is the default. Agents see the accounts they may use by address. Without a name they read from the default; for drafts and sending they must name the account, and the question to you shows it.

A chat in a shared place is open to the people there. For personal accounts it has to be private: when you ask for one there, the chat shows a button that opens **Share**, where **Private** is. In a Pi with only one person nothing has to be turned on.

## The confirm dialog

Where a rule says **Ask first**, the agent stops and Pi shows what it is about to do. The dialog appears in the conversation and in the Inbox. Nothing goes out until somebody answers.

<img src=".github/readme/confirm.png" width="720" alt="The confirm dialog for pages an agent wants to create in Notion, with one page opened">

- **What will happen** is the heading, in plain words.
- **Which service and account** stands below it, with the address of the server for services other than Google's.
- **What it is about**: in a Google service, Pi looks up what the event, file or task is called, or who is in the conversation, and shows it above the change.
- **Everything that goes out** is listed field by field. Several things, such as five pages, are a list to open one by one, and a long text opens in place.
- **Show details** has the exact call.
- **Allow once** lets this one call through. The next one asks again.
- For what just reads, the menu beside it has **Allow in this chat** and **Always allow**, for that app or service.
- **Don't allow** stops it, and the agent is told.

For a personal account only you can answer, for a shared one the Editors and Admins of the place. Afterwards the dialog shrinks to one line with the answer, which you can open again. What the agent did there follows in the chat, with links:

<img src=".github/readme/result.png" width="720" alt="Four pages created in Notion, each with a link">

A mail has a dialog of its own. It shows the account it goes out from, the recipients, the subject, the attachments' names and the whole text, never shortened, with **Send** and **Don't send**:

<img src=".github/readme/send-mail.png" width="720" alt="The confirm dialog for a mail, with recipients, subject and the whole text">

**Google may ask a question too**, for example before an agent reads mail from outside your organization. It appears in the same places, says that it comes from Google and has every answer Google offers. It waits for your answer, also over a restart of Pi. When Google holds results back, you and the agent are told.

## Connect

1. While nothing is connected, press **Connect Accounts & Services** under a new chat. Later, press Cmd+K and choose **Connections**. It is also in your own settings, and in a place's settings. It is the same page: there it also shows what is shared with the place. Your private accounts are seen only by you.
2. Press **Connect** beside a service, give your address if it is a Google or Microsoft service, and choose **Only me** or **Share with the team**. The first time with a Google account, Pi asks for a [key from Google](#the-key-from-google), the first time with Microsoft for the [ID of an app](#the-app-at-microsoft).
3. The service's page opens. Allow the access there.

### The key from Google

Google lets Pi in only with a key you make yourself, in a file. You need one per Google account, for all its services together; each service then has a sign-in of its own, so Pi gets only the access you want. Private @gmail.com addresses work too.

1. Press **Open Google**. Check that Google shows the right account, create a new project, agree to Google's policy and press **Continue**. This is Google's Personal mode: the key works for this account alone, needs no review by Google, and the sign-in doesn't end after a week.
2. Press **Download JSON** before you close Google's window. The file's name starts with `client_secret`.
3. Drop the file into Pi and go on to Google's sign-in.

Pi keeps the key with the account, in its Vault. When you disconnect the last service of that Google account, the key goes too.

A company with a Google Cloud project of its own can use **one key for all accounts** instead: turn on the services there, create a client of the type **Desktop app**, and give Pi its file. Such a project can admit your company's addresses only, so Pi still asks a @gmail.com address for its own key, unless you choose otherwise there. In a company's Google Workspace, an admin may have to allow a personal key.

### The app at Microsoft

Microsoft lets Pi in as an app you register once, for all your Microsoft accounts and services. It has an ID and no secret. Pi shows these steps too:

1. Open [Microsoft Entra](https://entra.microsoft.com), choose **App registrations**, then **New registration**, and enter a name such as `Pi`.
2. Under **Supported account types** choose **Any Entra ID Tenant + Personal Microsoft accounts**, then press **Register**.
3. Under **Authentication** choose **Add Redirect URI**, then **Mobile and desktop applications**, and enter `http://localhost` as a custom one.
4. Copy the **Application (client) ID** from the app's **Overview** page into Pi.

With a private account alone, Microsoft wants you to have a directory of your own first, which comes with an Azure account. In a company, an administrator may have to allow the app. For Entra ID one always has to, once.

### Writing in Google Chat

Reading in Chat works like the other services. For writing, Google also wants a Chat app in the project your key belongs to:

1. In the [Google Cloud console](https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat), choose that project and open **Google Chat API**, **Manage**, **Configuration**.
2. Enter a name such as `Chat MCP`, the address of any picture and a description, turn **interactive features** off, and save.
3. In Pi, open Google Chat in **Connections** and set writing to **Ask first**.

Whether Google lets private @gmail.com accounts use its Chat server isn't tested yet.

### Find it with Cmd+K

Press Cmd+K (Ctrl+K on Windows and Linux) and type a service or an address to see where it is connected.

<img src=".github/readme/cmd-k.png" width="720" alt="Cmd+K in Pi with gmail typed: your own two Gmail accounts, marked Only for you, and one shared in Studio">

Your own accounts show only for you. Cmd+K also has **Shared connections…**, **Open a connection…** with everything connected in one list, and **Add a connection**.

**From a chat** it works too. Ask your agent to connect a service, such as "Connect GitHub" or "Connect another Gmail account", or what is connected. It shows a card with a button for each service, and the sign-in opens over the chat. Keys and passwords never go into the chat. What you connected there is ready from the agent's next answer on.

**When your agent needs a service** for what you asked and it isn't connected, or its sign-in ended, it shows you a card and waits. Press **Connect**, and the agent goes on by itself once the account is there. It can only name a service from a fixed list, never an address, and sees nothing of the sign-in. The account starts with the usual rules. Only whoever wrote the last message gets the card, one at a time, and after **Not now** there is no other until you write again.

**To say which account you mean,** type `@` in the message box and pick it, for example one of two Gmail accounts. It counts for that message and changes no rule. The list shows only accounts that work in that chat.

### Manage it

Press a connected service for its accounts, what agents may do with each and what they did. An account's menu has **Reconnect**, **Disconnect**, sharing and the default. The key for all accounts and the app at Microsoft are under **Advanced**.

Each service asks Google or Microsoft only for its own access:

| Service | Access |
| --- | --- |
| Gmail | `gmail.readonly`, `gmail.drafts.create`, and `gmail.send` only once sending is switched on |
| Google Drive | `drive.readonly`, and `drive.file` only once you allow new files there |
| Google Calendar | `calendar.calendarlist.readonly`, `calendar.events.freebusy`, `calendar.events` |
| Google Docs, Sheets, Slides | `documents`, `spreadsheets`, `presentations` |
| Google Tasks | `tasks` |
| Google Contacts | `contacts.readonly`, and `directory.readonly` for colleagues in a company's account |
| Google Chat | `chat.spaces.readonly`, `chat.memberships.readonly`, `chat.messages.readonly`, `chat.messages.create` |
| Outlook | `Mail.ReadWrite`, and `Mail.Send` only once sending is switched on |
| Outlook Calendar | `Calendars.ReadWrite` |
| OneDrive | `Files.Read` |
| Microsoft Entra ID | `User.Read.All`, `GroupMember.Read.All`, `Team.ReadBasic.All` |

All of Google's but Gmail and Drive also ask for `userinfo.email`, and all of Microsoft's for `User.Read`, to know whose account it is. Microsoft has no permission for drafts alone: `Mail.ReadWrite` could also change and delete mail, which Pi has no tool for. An app at Microsoft keeps every permission you once gave it, so Pi itself holds each service to its own. Disconnecting deletes the sign-in from Pi; to take the access back at Google as well, use your Google or Microsoft account's page for connected apps.

Connections made with an earlier version become personal for the person who connected them, without a new sign-in. If Pi can't tell who that was, the connection stays off until someone claims it by signing in.

## What this doesn't protect

- Admins of the whole Pi can open every chat, and mail already shown in a chat stays visible to whoever joins it later.
- Agents with a command line run commands as the user Pi itself runs as. Such a command can read and change Pi's stored data, that of other people's chats too, and the key file of Pi's file vault beside it, which decrypts the saved sign-ins. Moving the key to the macOS Keychain (**Settings → Things → Vault**) doesn't change that: Pi reads it there with a system command that any program of the same user can run. Personal connections keep other people and their agents from using your account through Pi. They don't protect against a person whose agent may run commands on that computer. Give such agents only to people you trust with it, or run them on another computer.
- Chats that agents start without a person of their own can't use personal accounts.

## Add a service

Search in **Connections**, or paste the address of an MCP server into the search field. **Add MCP** has a form for an address with a name of your choice. With **Create own** you say what you need, and a session starts in which your agent writes a [connector](docs/connector-packs.md#a-connector-an-agent-writes) for a service without an MCP server; an Admin has to allow that first. For an address, Pi looks at the server and shows its real address, where the entry comes from and what sign-in it takes. Only then can it be added.

- Words you search for go to [integrations.sh](https://integrations.sh), a public directory. An address you paste goes to its own server only. Pi asks the directory only while someone searches or looks at a result, keeps no copy, and doesn't check its entries.
- Pi connects over https to public addresses only. It refuses private networks, also when a public name points there, and redirects to another host.
- Sign-in: none, on the service's own page where Pi can register itself or with an app you registered there, or with a key. Keys and sign-ins are kept in Pi's Vault and go to that server alone.
- An added service doesn't tell Pi whose account it is. When it is connected already, Pi asks whether to renew that account or to add another one.
- Logos come with the plugin, so nobody learns which services you use. A service gets one by its server's domain, never by its name alone; one without a logo here shows its first letter, and an app behind an Executor account a plug. Only the apps behind an Executor account go by the name they have there. The logos and names belong to their owners.
- For an app of your own, the page shows the return address to enter at the service, always `http://127.0.0.1:21847/callback`. The browser comes back to it on the computer Pi runs on. If your browser is on another one, that page doesn't load; paste its address into Pi instead.
- Not supported yet: services with only an API (OpenAPI, GraphQL) or a command line tool.
- Names, descriptions and answers of an added service are text by others. Agents are told to treat them as data.

Every tool of an added service starts with **Ask first**. **Allow** can be chosen only for tools the service marks as read-only; Pi can't check that mark. When a tool's description, inputs or marks change, an allowed tool goes back to asking.

A service may ask a person something while its call is out. That call waits up to 15 minutes and doesn't survive a restart of Pi: the agent then has to call again.

## Connector packs

A pack makes a service better to work with. It gives the approval card its words, shows results in the chat with a link to the service, and brings skills that agents read when they work there. Notion and gSales come with one; Notion's page in **Connections** also has example prompts. Google's and Microsoft's services have skills and example prompts too; what agents may do there stays as described here.

**X** has one as well: agents search and read posts, and can publish one after you switch that on. X asks you a second time for it, and it works only from your own account, never from a shared one. Before each post you see its text, its length and its price. X charges for reading too, and you need an app of your own there.

**LinkedIn** can only publish posts on your own profile, with the same rules. It can't read, and it can't post for a company page. LinkedIn ends the sign-in after 60 days; you then sign in again.

**GitHub** and **Figma** take a key you make there; the connect page links to the right place and says what to choose. **GitLab** opens its own sign-in page.

- GitHub: the key works for one owner, you or one organization, and the repositories you choose. For another owner, add a second account. Agents can't delete files or repositories.
- GitLab: gitlab.com. An owner of your group may have to allow MCP access there. Agents can't delete pipelines. A GitLab server of your own can be added by its address, `https://…/api/v4/mcp`, without the pack's words and skills.
- Figma: Pi can't change a design. Figma's MCP server only lets in apps on its own list, so Pi uses Figma's REST API. With a View or Collab seat Figma allows up to 20 reads of file contents a month. Its keys last 90 days at most.

**Cloudflare** goes through [its own MCP server](https://developers.cloudflare.com/agents/model-context-protocol/cloudflare/servers-for-cloudflare/). Agents work there by running code.

- You see all of the code before each run and say yes or no. This can't be set to **Allow**.
- Pi asks for reading only: domains, DNS records, statistics, and the names and settings of Workers, Pages and storage. Not the code, the contents of databases or the files.
- What counts is what you choose on Cloudflare's page. With **Full access**, agents could change or delete live sites once you say yes.
- **Disconnect** deletes the sign-in from Pi. To take the access back at Cloudflare too, remove Pi from the authorized apps in your Cloudflare profile.

**[Executor](https://executor.sh)** holds many apps and their accounts in one place and passes calls on to them. Pi signs in at the hosted Executor. It is made by Rhys Sullivan ([@RhysSullivan](https://x.com/RhysSullivan) on X) and [open source](https://github.com/UsefulSoftwareCo/executor).

- No account yet? The connect page links to it. Create your team and add an app there first, then come back to Pi.
- On Executor's page, set **Tools** to **All tools**. Then each action of your apps gets its own rule in Pi, and reading can be allowed. Otherwise agents get general tools only, and Pi asks each time.
- Leave **Approvals** on **In your client**, so that Executor's own questions come up in Pi.
- **Workflows** are work in several steps that goes on at Executor without a chat, once or on a schedule. Your agent writes one from your words and shows you all of its files before anything happens. Then it runs with the accounts you connect to it there, and Pi doesn't ask for its single steps. Start it, read its results, switch its schedule or delete it on the app's page, on its card in the chat or in a project. This needs **All apps** too.
- **Apps with a page**: with **New app** your agent builds an app at Executor that you use inside Pi, such as an inbox, a board or a dashboard over your accounts. It opens on a card in the chat and large as a thing in a project. An inbox for Gmail with keyboard shortcuts comes ready: ask your agent for one. The page reaches only its own app's tools, nothing on the web, and Pi asks once before it changes something. This needs **All apps** too.
- For **Add app** and signing in to an app from Pi, choose **All apps** under **Access**. **Add app** searches Executor's catalog. The sign-in itself opens on Executor's page, and Pi notices when you are done. Only whoever connected the account at Executor can do this.
- In a chat, agents show your apps on a card, or wait on one for an app they need. Nothing on a card happens before you press.
- **Put in a project** makes an app a thing in Pi, with its rules and a field to start a chat about it. `@` and its name in a message means the app. Others there see its name, and use accounts of their own or shared ones.
- To give agents less, choose only some apps and tools under **Access**. Pi takes up to 300 tools.
- The general tools `call` and `execute` reach everything your sign-in allows, also what you set to **Never** in Pi. They always ask and can't be set to **Allow**.
- An Executor on a server of your own can be added by its public https address, `https://…/mcp`, without the pack's words and skills. One that runs only on your computer can't be reached.

**[Composio](https://composio.dev)** also holds your apps and their accounts and passes calls on to them. Pi signs in at its MCP server, Composio Connect.

- Composio gives agents general tools, not one for each action of an app. So every use of an app asks, and the question shows each action and all it gets. This can't be set to **Allow**. Only looking for actions can.
- When an app is missing, the agent asks Composio for a sign-in link and shows it to you. The sign-in opens on Composio's page.
- Your accounts stay at Composio. You see and remove them on its dashboard, under **Apps**.

Packs are data, without scripts or HTML. They can make rules stricter, never looser, and can't hide a field. How to write one: [docs/connector-packs.md](docs/connector-packs.md).

**Your agent can write one**, for a service that isn't there yet. An Admin of Pi first switches on **Agents may suggest new connectors** in **Connections**. Then ask for the service in a chat of your own. Pi shows you the server, everything the connector can do and what agents will read, and you choose **Add for me** or **Don't add**. It is yours alone and only reads until you switch on more. Each change asks you again, and only an Admin can share it with a place. [How it is held in check](docs/connector-packs.md#a-connector-an-agent-writes).

## Rules and Activity

<img src=".github/readme/rules.png" width="720" alt="The rules of a Gmail account: read mail, write drafts and send mail">

Google's and Microsoft's services have one rule per kind of action: **Allow**, **Ask first** or **Never**. Reading and drafts start as Allow. Changes to events, files and tasks start as **Ask first**, sending mail and writing in Chat as **Never**; none of them can be set to Allow. Deleting files, mails, events and tasks and sharing them aren't possible, whatever a rule says. Sharing an account switches sending and writing in Chat off again.

One yes is for one change. When a change breaks off, by a timeout or a restart, Pi says that it is unclear and never makes it again by itself.

No model takes part in the decision, a missing rule means no, and so does anything that goes wrong before the call goes out.

Every account has its own rules and its own activity.

With **Ask first**, Pi shows [the confirm dialog](#the-confirm-dialog) before each call.

**Latest**, on the service's page, lists the calls, the newest first: when, who, where, which action, the rule and how it ended. It never keeps what was in a call or an answer. Lines go after 90 days, and a service keeps about the last 500.

<img src=".github/readme/activity.png" width="720" alt="The latest calls to a Gmail account: what the agent did, in which chat, by which rule and when">

## Send mail

Open Gmail or Outlook in **Connections** and set **Send mail** to **Ask first** for the account that may send. Pi says why Google or Microsoft asks once more, then opens its page for `gmail.send` or `Mail.Send`, the narrowest permission that sends. Without it, reading and drafts keep working and sending stays off. Set back to **Never**, Pi stops at once; the next **Reconnect** also gives the permission up.

The card names the account and shows what goes out as plain text: from, to, cc, bcc, subject, the attachments' names and the whole text. **Send** counts for exactly this mail, once. Google may still ask its own question; the card then says that it is Google's. For a personal account only its owner can say yes. Sharing an account switches sending off; it can be switched on again in the place's settings, where Editors and Admins then answer.

- Agents can send a new mail, answer in a conversation, or send a draft. Pi reads a draft for the card and again right before it goes out; when it changed, nothing is sent and the agent has to ask again.
- To forward, an agent sends a new mail with the text in it. Google's own forward tool would need the right to change and trash mail, so Pi leaves it out. The original's attachments don't come along.
- Pi refuses what the card couldn't show: HTML or a signature given by the agent, invisible characters, drafts with pictures or unusual formatting, mails over about 20,000 characters.
- When sending breaks off, by a timeout or a restart, Pi says that it is unclear and points to the Sent folder. It never sends that mail again by itself.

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
- `complete` has the result, `refused` says why nothing was done. `unclear` means nobody knows whether a mail went out or a change was made: never repeat it without asking a person.
- `ask` means a person has to allow it: raise a `ConsentRequest` (`@getwizards/pi-roam-connections/requests`) with the service, the account's name as `account`, the tool, arguments, `line` and the round's `card`, `mail` and `about` where it has them, then send the same call with `line` and the request's id as `approval`.
- `view` beside `complete` is the result as a pack shows it, for the chat.
- `input` means the service asks something: send the same call with `line` and `answers`, or without `answers` when nobody answered.

A plugin can bring connector packs of its own through `Packs` (`@getwizards/pi-roam-connections/contract.server`), see [docs/connector-packs.md](docs/connector-packs.md).

## Work on it

```sh
npm install --ignore-scripts
npm run check
npm test
npm run test:page
```

How changes get into the changelog, and how a release is made: [RELEASING.md](RELEASING.md).

Needs Node 26.15.1; the page tests run on Pi Roam 1.12. The tests use a fake Google, a fake Microsoft, a fake directory and fake servers, and no real account.

MIT. Parts are adapted from howaboua-agent-stuff, see [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES). The logos and names of the services belong to their owners.
