# Connections

Gmail, Google Drive, Outlook, OneDrive, Notion, Slack, Executor, Composio and other services for Pi's agents. Each account belongs to you alone unless you share it, and you decide what agents may do with it.

![The Connections page in Pi, with accounts only for you and accounts shared with the team](https://raw.githubusercontent.com/matthias/pi-roam-connections/main/.github/readme/connections.png)

It needs [Pi Roam](https://pi.dev/roam) 1.11 or newer. The whole description is in the [README on GitHub](https://github.com/matthias/pi-roam-connections#readme).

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

## Connect and find

While nothing is connected, press **Connect Accounts & Services** under a new chat. Later, press Cmd+K and type a service or an address to see where it is connected, or choose **Connections**. You can also ask your agent in a chat, such as "Connect GitHub": it shows a card with the button.

![Cmd+K in Pi with gmail typed: your own two Gmail accounts, marked Only for you, and one shared in Studio](https://raw.githubusercontent.com/matthias/pi-roam-connections/main/.github/readme/cmd-k.png)

## Services

| Service | What agents can do | At first |
| --- | --- | --- |
| **Gmail** | Search and read mail, write drafts, send | Reading and drafts allowed, sending off |
| **Google Drive** | Search and read files, create new Google Docs, Sheets and Slides | Reading allowed, creating off |
| **Google Calendar** | Find events and free times, create and change events, answer invitations | Reading allowed, changes ask first |
| **Google Docs** | Read and edit documents | Reading allowed, changes ask first |
| **Google Sheets** | Read and edit spreadsheets | Reading allowed, changes ask first |
| **Google Slides** | Read and edit presentations | Reading allowed, changes ask first |
| **Google Tasks** | Read, create, change and complete tasks | Reading allowed, changes ask first |
| **Google Contacts** | Look people up | Allowed |
| **Google Chat** | Search and read messages, write messages | Reading allowed, writing off |
| **Outlook** | Search and read mail and attachments, write drafts, send | Reading and drafts allowed, sending off |
| **Outlook Calendar** | Find events and free times, create and change events, answer invitations | Reading allowed, changes ask first |
| **OneDrive** | Search and read files | Allowed |
| **Microsoft Entra ID** | Look up people, teams and groups of your company, in what used to be called Active Directory | Allowed |
| **Notion** | Search, read, write and change pages | Asks first |
| **GitHub** | Read code, issues and pull requests, write issues, comments, files and pull requests, merge | Asks first |
| **GitLab** | Read projects, issues, merge requests and pipelines, write and change them | Asks first |
| **Cloudflare** | Look at domains, DNS, Workers, Pages and storage, and change them if you allow that at Cloudflare | Asks first, each time for code |
| **Composio** | Use the apps you connected at Composio | Asks first, each time an app is used |
| **Executor** | Use the apps you connected at Executor, such as an issue tracker or a database | Asks first, each time for code and general tools |
| **Figma** | Read files, comments and versions, make pictures of frames, write comments | Asks first |
| **gSales** | Read customers, offers, invoices, contracts and articles | Asks first |
| **Slack** | Search and read messages, files and canvases, write messages and canvases | Asks first |
| **HubSpot** | Search and read contacts, companies, deals and campaigns, change them | Asks first |
| **Asana** | Search and read tasks, projects and goals, create and change them | Asks first |
| **X** | Search and read posts, publish a post | Reading asks first, posting off |
| **LinkedIn** | Publish a post on your own profile | Posting off |

Also listed, with a sign-in on their own page: Linear, Canva, monday.com, Atlassian (Jira and Confluence), ClickUp, Todoist, Airtable, Calendly, Fireflies, Stripe, Mollie, Webflow, Brevo, Trello, Typeform, Miro, Attio and Granola.

Any other service with a public MCP server can be added by search or by its address.

## Who may use an account, and who says yes

- **Only me**: agents use the account only in chats that are yours alone, and only you answer their questions.
- **Share with the team**: agents use it in every chat of the place you share it with. Editors and Admins there answer.
- Where a rule says **Ask first**, Pi shows what will go out, field by field, and waits. **Allow once** counts for that one call. For what just reads, the menu beside it has **Allow in this chat** and **Always allow**, for that app or service.
- Sending mail and writing in Chat are off until a person switches them on. Then a person sees every message whole before it goes out.
- Changes in Calendar, Docs, Sheets, Slides and Tasks always ask first.

## More

- [Connect your first account](https://github.com/matthias/pi-roam-connections#connect)
- [Personal and shared](https://github.com/matthias/pi-roam-connections#personal-and-shared)
- [The confirm dialog](https://github.com/matthias/pi-roam-connections#the-confirm-dialog)
- [What this doesn't protect](https://github.com/matthias/pi-roam-connections#what-this-doesnt-protect)
- [Add a service](https://github.com/matthias/pi-roam-connections#add-a-service)
- [Use it from another plugin](https://github.com/matthias/pi-roam-connections#for-other-plugins)
- [Write a connector pack](https://github.com/matthias/pi-roam-connections/blob/main/docs/connector-packs.md)
- [Report a problem](https://github.com/matthias/pi-roam-connections/issues)

[Executor](https://executor.sh) is made by Rhys Sullivan ([@RhysSullivan](https://x.com/RhysSullivan) on X) and [open source](https://github.com/UsefulSoftwareCo/executor).

MIT. Parts are adapted from howaboua-agent-stuff, see [THIRD-PARTY-NOTICES](https://github.com/matthias/pi-roam-connections/blob/main/THIRD-PARTY-NOTICES). The logos and names of the services belong to their owners.
