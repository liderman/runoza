export default {
  name: "English",
  prefix: "/",
  openSource: "Open source",
  features: "Features",
  docs: "Documentation",
  releases: "Releases",
  start: "Install",
  title: "Open-source AI workspace for web and desktop",
  heading: ["Your team’s own", "AI cloud"],
  sub: "Host Runóza on your own server. Use models on your GPUs for internal documents and connect cloud APIs for public work. Access the same chats and projects on web and desktop.",
  filters: {
    all: "All features",
    chat: "Chats and tasks",
    research: "Documents and research",
    development: "Agent tools",
    team: "Administration and access",
  },
  featureSearch: "Search features",
  noFeatures: "No matches. Change the search or choose another category.",
  menu: "Menu",
  language: "Language",
  skip: "Skip to content",
  intro: "How teams use Runóza",
  more: "Explore all features",
  guide: "Read the guide",
  headline: "Runóza features",
  lead: "Explore how your team can work with documents, run code and review agent actions. Each workflow links to its setup guide.",
  source: "Source code",
  sidebar: {
    start: "Get started",
    use: "Chat and files",
    agent: "Working with agents",
    models: "Models and APIs",
    admin: "Administration",
  },
  privacy: {
    title: "What leaves your server?",
    local:
      "Runóza stores conversations and files in your infrastructure. If documents must stay on the company network, use local models for chat, dictation, action review and image tools. For chat titles, choose a local model or disable the extra request.",
    cloud:
      "A cloud provider receives the context of each request. This can include chat history, file excerpts and command output. Review search and MCP connections too, and restrict outbound traffic.",
    link: "Plan a pilot deployment",
  },
  install: {
    downloadFor: "Download for",
    desktop: "Download desktop",
    platforms: "Other platforms",
    close: "Close",
    connection:
      "Connects to your Runóza server. Match the desktop release to the server version.",
    releases: "All releases",
    recommended: "Recommended",
    size: "MiB",
    macHelp:
      "Open Apple menu → About This Mac. Choose Apple Silicon for M-series chips.",
    preview:
      "Unsigned build without auto-updates. Verify SHA-256 before extracting.",
    pair: "How to connect your computer",
    docker: "Host it with Docker Compose",
    instructions:
      "For a new local install, use Docker Compose v2, curl and OpenSSL. Paste into a Linux or macOS shell to create a runoza folder, verify the release files and generate six secrets on your machine.",
    https: "For team access, configure HTTPS and PUBLIC_ORIGIN.",
    configure: "Server setup",
    upgrade: "Upgrade an existing installation",
    open: "Then open",
    create:
      ", use BOOTSTRAP_TOKEN from runoza/.env to create the administrator and ",
    models: "connect a model",
    copy: "Copy",
    done: "Copied",
    select: "Copy selection",
  },
  agentInstall: {
    copy: "Copy install prompt",
    copied: "Prompt copied",
    caption: "Let your AI agent install Runóza",
    preview: "Preview prompt",
    title: "Install with an AI agent",
    instructions:
      "Paste this prompt into a chat with an agent that has terminal access. It will ask where to install Runóza and verify the setup.",
    manual: "Text selected. Copy it manually.",
    label: "Latest stable release",
    pause: "Pause the ray animation",
    play: "Resume the ray animation",
    prompt: [
      "Install and configure Runóza. Find the latest stable release in the official repository {repo} and tell me which version you chose.",
      "Read the current documentation at {guide} and the requirements and instructions for the chosen release. If the site and release disagree, follow the instructions for that version.",
      "Ask where I want to deploy the app. Check the environment, available resources and any existing installation. If Runóza is already installed, propose a safe upgrade plan with a backup and wait for my confirmation.",
      "Follow the official installation instructions and verify the integrity of the downloaded files. Store secrets securely and keep them out of chat and logs.",
      "Help me configure access, create an administrator, connect my chosen models and set up the features I need. Ask for my preferences when there is a choice. I will enter credentials myself. Ask before exposing the app publicly or making paid requests.",
      "Verify that the system works. Report the installed version, application URL, check results and instructions for ongoing maintenance.",
    ],
  },
  gallery: "Runóza interface",
  zoom: "Enlarge",
  screens: {
    widgets: {
      title: "Interactive answers",
      caption:
        "Select a bar to ask about that week. Update the chart in the next reply or publish a private copy.",
    },
    chat: {
      title: "Conversations",
      caption:
        "Planning a private beta with a local model. The same conversation is available in the desktop app.",
    },
    models: {
      title: "Models",
      caption:
        "Search the catalog by name, ID or connection. This example includes a local model server and OpenRouter.",
    },
    review: {
      title: "Auto-approval",
      caption:
        "Two local models are configured to review actions. They share a call budget per run. Timeout and output token limits apply to each attempt.",
    },
    browser: {
      title: "Browser",
      caption:
        "Browser settings show a dedicated CAPTCHA model. If the check requires a person, they can take over in the same tab.",
    },
  },
  items: {
    memory: {
      title: "Personal and project memory",
      text: "Save a preference once or pin a team decision. Switch chat models and keep the same records on your own server.",
      detail:
        "Review suggestions, inspect sources and forget outdated information. Full-text search works without an embedding model.",
    },
    widgets: {
      title: "Interactive answers",
      text: "Select a bar to ask about that week. Update the chart in the next reply or publish a private copy.",
    },
    models: {
      title: "Model catalog",
      text: "Connect OpenRouter alongside your own OpenAI-compatible endpoint. Administrators can search by name, group or ID and enable the matching models in bulk. In chat, filter by provider and adjust reasoning effort on supported models.",
      detail:
        "Refreshes preserve manual settings. New models stay disabled until an administrator enables them. Providers without discovery support can be configured by model ID.",
    },
    review: {
      title: "Action review",
      text: "In “Approve for me” mode, saved rules apply first. A separate model checks eligible actions against your request. A backup can step in if the primary check fails. You decide if review does not grant permission.",
      detail:
        "When an agent runs a test, the reviewer sees the entire command, including pipelines and inline scripts. Both reviewers count toward the same budget. Once it’s spent, Runóza asks the user.",
    },
    captcha: {
      title: "Browser verification",
      text: "Assign a dedicated model for CAPTCHA checks. The main agent pauses during verification. When a site requires a person, the user can step in through the same embedded tab.",
      detail:
        "Screenshot analysis has its own model setting. A text model can handle the conversation while a vision model reads a diagram in a manual. The screenshot goes to the vision provider.",
    },
    projects: {
      title: "Document search",
      text: "Index contracts in a project and select a collection for your question. Ask when a renewal notice is due. Open a citation to verify the answer against the source passage and surrounding paragraphs.",
    },
    team: {
      title: "Roles and single sign-on",
      text: "Connect an OIDC provider or use local accounts. Project owners assign editors and viewers. Organization administrators manage features and review access changes in the audit log.",
    },
    desktop: {
      title: "Web and desktop",
      text: "Open a chat on your company server in a browser and continue in the macOS, Windows or Linux app. To work in a local repository, select a folder before the first request in a new chat.",
    },
    schedules: {
      title: "Scheduled tasks",
      text: "Choose manual runs or a schedule, time zone and missed-run rules. Review history or retry a task. Server jobs run with the browser closed. Local jobs need a paired computer online.",
    },
    browser: {
      title: "Browser Use",
      text: "The desktop agent reads pages, follows links and fills forms in the embedded browser under the chat’s approval settings. This requires Code outside Plan mode. Closing the panel or switching chats revokes access.",
    },
    "computer-use": {
      title: "Computer Use",
      text: "On macOS 14 and later, enable Code and select windows for reading outside Plan mode. Enable control and visual access separately. Sharing ends after 15 minutes, when you lock the screen or when you switch chats.",
    },
    chat: {
      title: "Conversation branches",
      text: "Edit an earlier question while preserving the original branch. Start a separate chat from a selected message in the same project, or compact a long thread.",
    },
    workspace: {
      title: "Code execution",
      text: "Each user gets a home directory in a shared Linux terminal intended for trusted teams. In a local workspace, commands run with the user’s operating system permissions.",
    },
    extensions: {
      title: "MCP tools",
      text: "Connect a remote HTTP service or a local stdio process. Configure credentials, select tools and respond to questions in chat. Administrators control access to internal addresses.",
    },
    transcription: {
      title: "Transcribe audio files",
      text: "Ask the agent to transcribe a recording in your workspace. It uses the speech recognition provider configured for dictation.",
    },
    dictation: {
      title: "Message dictation",
      text: "Use the microphone to turn speech into a draft you can edit. Administrators choose a speech recognition service independently of the chat model.",
    },
    messages: {
      title: "Chats and drafts",
      text: "Find a chat by its title or project. Choose a model and reasoning effort, attach files and send your request. Switch chats without losing the text of your draft.",
    },
    queue: {
      title: "Follow-ups and queue",
      text: "Send a clarification while the agent works. Requests with different settings wait for a separate run. Pause the queue, edit pending requests or remove them.",
    },
    context: {
      title: "Context and token usage",
      text: "See how much space history, instructions and tools take. Inspect provider usage and cache information. Use /compaction to summarize a long conversation while keeping its full history.",
    },
    activity: {
      title: "Run history",
      text: "Expand a run to see steps, tool results and reasoning when the provider supplies it. Answer a question, stop work or continue an interrupted task.",
    },
    plans: {
      title: "Plan before acting",
      text: "Let the agent investigate without writing files or executing commands. Edit steps, identify blockers and approve the plan to begin work. Track progress in the conversation.",
    },
    delegation: {
      title: "Subagents and research",
      text: "Split a project review among helpers and inspect their tasks and results in chat. Administrators can enable a dedicated read-only research tool.",
    },
    collaboration: {
      title: "Shared projects",
      text: "Keep team conversations and files together. Set instructions for new replies, add members by email and decide who can edit materials.",
    },
    library: {
      title: "File library and attachments",
      text: "Keep files in a personal library or project. Drag in uploads, preview text and choose up to ten attachments for a message.",
    },
    results: {
      title: "Results and versions",
      text: "Download files from replies. Runóza shows the latest result for each path and groups distinct earlier versions. Download workspace files directly without publishing them to chat.",
    },
    vision: {
      title: "Image analysis",
      text: "Ask the assistant to read small text in a screenshot, zoom in on a diagram or compare a result with references. A separately configured vision model handles the images.",
    },
    generation: {
      title: "Image generation",
      text: "Describe a scene, format and background. Administrators select the generator and cap attempts. Download results from the reply or refine them in the same conversation.",
    },
    editing: {
      title: "References and masks",
      text: "Combine photos or replace an object. A mask confines edits to a selected area. With vision enabled, the agent can compare drafts with the original and refine the result.",
    },
    web: {
      title: "Web search",
      text: "Search with Exa and ask for source links. The agent can read pages found during this run. Use the embedded browser for an arbitrary URL.",
    },
    scratch: {
      title: "Agent files without a terminal",
      text: "The agent can take notes, keep large tool results and read them in parts even when code is disabled. Ask it to export a file to a workspace for further processing.",
    },
    terminal: {
      title: "File editor and terminals",
      text: "Create folders, upload files, edit text and run several terminals beside the chat. Stopping the environment ends commands and preserves files.",
    },
    changes: {
      title: "Discuss changes",
      text: "Check the path, status and checksums for new edits. For older entries with saved text, compare versions and attach selected lines to a follow-up.",
    },
    rollback: {
      title: "File recovery API",
      text: "An optional server API can check older edits with saved revisions and accept separate confirmation to restore them. Use backups or version control for current edits.",
    },
    skills: {
      title: "Skills and skill sets",
      text: "Browse skills and sets on separate tabs. Open a card to inspect authors, tools and files, follow a set member or leave a like. Search for skills to include in a set and describe it in Markdown. Administrators choose which items to install and pin by default.",
    },
    builtins: {
      title: "Built-in skills",
      text: "Choose from 24 skills in six sets covering documents, development, research, images, browser and computer use, and data analysis. Use a slash command or let the agent choose.",
    },
    versions: {
      title: "Skill imports and versions",
      text: "Choose a ZIP, folder or multiple files. Preview instructions and metadata from SKILL.md before publishing. The agent can read supporting files and run scripts within workspace permissions. Earlier versions remain available.",
    },
    rules: {
      title: "Permissions and blocks",
      text: "Allow a single action or save a rule for a conversation, folder or site. Set an expiry, explain a refusal, block a repeat or revoke permissions.",
    },
    trust: {
      title: "Workspace trust",
      text: "Decide what the agent may do in a local folder or server project. Allow file reads and decide separately whether it may run builds and tests.",
    },
    diagnostics: {
      title: "Reviewer diagnostics",
      text: "Try sample cases or recent actions from your own chats without executing commands. Examine seven days of decisions before changing reviewer settings.",
    },
    assistant: {
      title: "Assistant behavior",
      text: "Choose a chat title model, configure image tools and limit time, steps, subagent depth and file storage. Check the hints beside each limit in settings.",
    },
    accounts: {
      title: "Personal account",
      text: "Choose your language and a light or dark theme. Manage passwords, SSO, sessions and paired devices. Export conversations and file metadata as NDJSON.",
    },
    administration: {
      title: "Organization controls",
      text: "Create, disable or delete accounts and reset local passwords. Toggle chat, code, project search, tasks, skills, MCP and interactive forms separately. Review changes in the activity log.",
    },
    providers: {
      title: "API connections",
      text: "Choose a cloud API or enter an endpoint manually. Test the catalog and a model reply, rotate a key or temporarily disable the provider while keeping its model settings.",
    },
    "model-options": {
      title: "Per-model settings",
      text: "Set the context window and output limit for a model ID. Configure reasoning effort parameters and image formats. Choose whether to list the model in chat.",
    },
    modes: {
      title: "Agent modes",
      text: "Choose Ask me to make decisions yourself or delegate reviews. Full access skips routine approval prompts for your runs in this chat. Explicit blocks and device restrictions still apply.",
    },
    pairing: {
      title: "Pair a computer",
      text: "Compare the code in the app and browser, confirm the connection and check device status. Revoke a computer’s access independently of browser sessions.",
    },
    tasks: {
      title: "Task history and run policies",
      text: "Set a run limit, a maximum wait and a pause on failure. Open the conversation from history, stop work or retry an unsuccessful run with current settings.",
    },
    parallel: {
      title: "Parallel reads",
      text: "When batching is enabled, the agent can look up skills, inspect MCP schemas and read saved results concurrently. Check the timing and status of each operation in the activity log.",
    },
    verification: {
      title: "Verification results",
      text: "Recognized checks show a status and exit code when available. Expand the output to verify which tests actually ran. For uncertain outcomes, check the files before retrying.",
    },
    recovery: {
      title: "Interrupted runs",
      text: "With the model journal enabled, Runóza can resume from a saved step. Check unconfirmed results before continuing to avoid repeating a write or submission.",
    },
    "mcp-access": {
      title: "MCP authentication and access",
      text: "Connect with OAuth or a personal token. Allow specific tools, refresh the catalog and pin tool schemas. Administrators manage exceptions for internal addresses.",
    },
    "mcp-forms": {
      title: "MCP tool questions",
      text: "Check the recipient and answer a form in chat, decline or cancel. Only the person who started the run can answer. Interactive forms are disabled for tasks and Full access.",
    },
    "local-sources": {
      title: "Local MCP sources",
      text: "Connect a program from config.toml in the desktop app. Inspect its command and arguments, reference environment variables and refresh the registration after edits. Use the CLI to test it.",
    },
    upgrades: {
      title: "Upgrades and recovery",
      text: "Back up the database, objects, terminal volumes and keys. Update Compose and check service health. If a rollback requires older data, restore a consistent backup.",
    },
    marketplace: {
      title: "Plugin catalog imports",
      text: "Inspect marketplace.json with the CLI. Import skills from local directories or HTTPS Git repositories. Review and connect entries from .mcp.json separately.",
    },
    audit: {
      title: "Activity log",
      text: "Check the type and time of the latest 100 organization events, including permission changes, updates to models and connections, reviewer decisions and task dispatches.",
    },
    titles: {
      title: "Chat titles",
      text: "Let a fast model suggest titles or select a specific provider and model. The provider may receive attachment text. To avoid a separate request, use the start of the message or rename the chat yourself.",
    },
    deployment: {
      title: "Self-hosting",
      text: "Deploy with Docker Compose, set the public address and configure terminal resources. Use the bundled PostgreSQL and RustFS or connect an external database and S3.",
    },
  },
};
