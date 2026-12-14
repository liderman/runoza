export default {
  name: "English",
  prefix: "/",
  features: "Features",
  docs: "Documentation",
  releases: "Releases",
  start: "Install",
  title: "Open-source AI workspace for web and desktop",
  heading: ["Your team’s own", "AI cloud"],
  sub: "Host Runóza on your own server. Use models on your GPUs for internal documents and connect cloud APIs for public work. Access the same chats and projects on web and desktop.",
  filters: {
    all: "All features",
    research: "Documents and research",
    development: "Agent tools",
    team: "Administration and access",
  },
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
    use: "Using Runóza",
    admin: "Administration",
  },
  privacy: {
    title: "What leaves your server?",
    local:
      "Runóza stores conversations and files in your infrastructure. If documents must stay on the company network, use local models for chat, action review and image analysis.",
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
      "Unsigned preview without auto-updates. Verify SHA-256 before extracting.",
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
  guideTitle: "Setup assistant",
  choose: "Where would you like to start?",
  paths: {
    server: {
      title: "Host a server",
      text: "Start locally with Docker Compose. Before inviting colleagues, configure HTTPS and set PUBLIC_ORIGIN to your server’s public URL.",
      label: "Docker Compose commands",
    },
    desktop: {
      title: "Connect to an existing server",
      text: "Open the server address in your browser. To work with local folders, download the desktop app matching your server release and pair it through your browser.",
      label: "Choose a desktop build",
    },
    models: {
      title: "Connect a model",
      text: "An administrator adds an OpenAI-compatible API endpoint or connects OpenRouter. Enable the models you want in the catalog to make them available in chat.",
      label: "Configure a provider",
    },
  },
  tips: {
    server: "Docker Compose starts the server",
    desktop: "You’ll need your server URL",
  },
  gallery: "Runóza interface",
  zoom: "Enlarge",
  screens: {
    chat: {
      title: "Conversations",
      hint: "One history across web and desktop",
      caption:
        "Planning a private beta with local Qwen3. The same conversation is available in the desktop app.",
    },
    models: {
      title: "Models",
      hint: "Only enabled models appear in chat",
      caption:
        "Search the catalog by name, ID or connection. This example includes a local model server and OpenRouter.",
    },
    review: {
      title: "Auto-approval",
      hint: "Assign up to two reviewers",
      caption:
        "Two local models are configured to review actions. The administrator sets a call budget, timeout and output token limit per review.",
    },
    browser: {
      title: "Browser",
      hint: "A dedicated model for CAPTCHA checks",
      caption:
        "Browser settings show a dedicated CAPTCHA model. If the check requires a person, they can take over in the same tab.",
    },
  },
  items: {
    models: {
      title: "Model catalog",
      text: "Connect OpenRouter alongside your own OpenAI-compatible endpoint. Administrators can search by name, group or ID and enable the matching models in bulk. In chat, filter by provider and adjust reasoning effort on supported models.",
      detail:
        "Refreshes preserve manual settings. New models stay disabled until an administrator enables them. Providers without discovery support can be configured by model ID.",
    },
    review: {
      title: "Action review",
      text: "In “Approve for me” mode, saved rules apply first. A separate model evaluates eligible actions against your request and can get a second opinion. High risk or a failed review requires your decision.",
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
      text: "Schedule a Monday briefing. Server jobs run with the browser closed. A local job needs its paired computer online with access to the original folder.",
    },
    browser: {
      title: "Browser Use",
      text: "The desktop agent reads pages, follows links and fills forms in visible tabs under the chat’s approval settings. Closing the panel or switching chats revokes access.",
    },
    "computer-use": {
      title: "Computer Use",
      text: "On macOS 14 and later, select windows for read access. Enable control and visual access separately. Sharing ends after 15 minutes, when you lock the screen or when you switch chats.",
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
      title: "Skills and MCP",
      text: "Package a review checklist in SKILL.md and call it with a slash command. Compare skill versions and connect remote MCP tools or a local server in a desktop workspace.",
    },
  },
};
