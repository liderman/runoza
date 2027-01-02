import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useDictation } from "./Dictation.tsx";
import {
  WidgetChips,
  WidgetContext,
  branchWidgets,
  referenceInputForWidget,
  type DraftSelection,
} from "./widget-context.tsx";
import { widgetReferenceLabel } from "./widget-messages.ts";
import type { WidgetMode, WidgetReference } from "@runoza/contracts";
import { MoveConversation } from "./MoveConversation.tsx";
import { approvalClient } from "./approval-session.ts";
import { RunPlanProgress } from "./RunPlan.tsx";
import type { RunPlan } from "@runoza/contracts";
import {
  ConversationQueuePanel,
  useConversationQueue,
  useQueueSubmission,
} from "./ConversationQueue.tsx";
import type { QueuedInputContent } from "@runoza/contracts";
import {
  RevisionComposerContext,
  ReferenceChips,
} from "./revision-composer.tsx";
import {
  referenceInput,
  MAX_REVISION_REFERENCES,
  type RevisionReference,
} from "@runoza/contracts";
import {
  useConversationDraft,
  useDraftAcknowledgement,
  useAdoptConversationDraft,
  useDraftPatch,
} from "./conversation-drafts.tsx";
import { useCapabilities } from "./capabilities.tsx";
import { LoadingPanel, FieldHelp, FieldLabel } from "@runoza/ui";
import { ChatHistory } from "./ChatHistory.tsx";
import { useEventCallback } from "./useEventCallback.ts";
import { useQuery } from "@tanstack/react-query";
import { ExtensionPicker } from "./ExtensionPicker.tsx";
import { useCollections } from "./ProjectCollections.tsx";
import { SourceEvidence, type SourceSelection } from "./SourceEvidence.tsx";
import { ComposerAddMenu } from "./ComposerAddMenu.tsx";
import { useSkillCommands, SkillCommandList } from "./SkillCommands.tsx";
import { ConversationHeader } from "./ConversationHeader.tsx";
import { ComposerModeMenu } from "./ComposerModeMenu.tsx";
import { ComposerModelPicker } from "./ComposerModelPicker.tsx";
import { ConversationInfo } from "./ConversationInfo.tsx";
import { CodeWorkspace } from "./CodeWorkspace.tsx";
import { ComputerResume } from "./ComputerResume.tsx";
import { ComputerButton } from "./ComputerButton.tsx";
import { BrowserPanel } from "./BrowserPanel.tsx";
import { ContextMeter } from "./ContextMeter.tsx";
import {
  Xmark,
  ArrowUp,
  CircleStop,
  ChevronDown,
  LayoutSplitSideContentRight,
  CircleInfo,
  Globe,
} from "@gravity-ui/icons";
import { useDirtyGuard, useNavigationGuard } from "./NavigationGuard.tsx";
import { uxText } from "./ux-locales.ts";
import { isImageAttachment } from "@runoza/contracts";
import { FilesPanel, uploadFile } from "./Resources.tsx";
import { resourceText } from "./resource-locales.ts";
import type { ProjectView } from "@runoza/contracts";
import { useContext, useEffect, useRef, useState } from "react";
import {
  Portal,
  Button,
  Select,
  Flex,
  Alert,
  Dialog,
  TextInput,
  TextArea,
  Text,
  Menu,
  MenuItem,
  MenuTrigger,
  Box,
  Icon,
  Tooltip,
  Card,
  FilePreview,
} from "@gravity-ui/uikit";
import type {
  ConversationPreferences,
  ChatSnapshot,
  ChatRun,
  Conversation,
  ModelChoice,
  ChatMessage,
  FileView,
} from "@runoza/contracts";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import { chatText } from "./chat-locales.ts";
export function ChatWorkspace({
  api,
  locale,
  onExpired,
  onConfigure,
  initialChat,
  preferenceScope,
  initialProject = "",
  onConversationsChange,
  onProjectsChange,
  conversationTitle,
  onSelect,
}: {
  api: IdentityClient;
  locale: Language;
  onExpired: () => void;
  onConfigure?: () => void;
  initialChat: string | null;
  preferenceScope?: string;
  initialProject?: string;
  conversationTitle?: string;
  onProjectsChange?: () => Promise<void>;
  onConversationsChange: (chats: Conversation[]) => void;
  onSelect: (id: string | null) => void;
}) {
  const draftKey = initialChat ?? "new:" + initialProject;
  const capabilities = useCapabilities(api);
  const adoptDraft = useAdoptConversationDraft(draftKey);
  const patchDraft = useDraftPatch();
  const captureDraft = useDraftAcknowledgement(draftKey, [
    "prompt",
    "revision-references",
    "widget-selections",
  ]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const selectConversation = (next: string | null) => {
    if (next && !initialChat) {
      adoptDraft(next);
      saveWidgetMode(next, widgetMode);
      saveMemoryMode(next, memoryMode);
    }
    onSelect(next);
  };
  const [selected, setSelected, hasChoice] = useConversationDraft(
    draftKey + ":model",
    "",
  );
  const [reasoning, setReasoning] = useConversationDraft(
    draftKey + ":reasoning",
    "default",
  );
  const [planning, setPlanning] = useConversationDraft(
    draftKey + ":planning",
    false,
  );
  const [prompt, setPrompt] = useConversationDraft(draftKey + ":prompt", "");
  const [revisionReferences, setRevisionReferences] = useConversationDraft<
    RevisionReference[]
  >(draftKey + ":revision-references", []);
  const [selections, setSelections] = useConversationDraft<DraftSelection[]>(
    draftKey + ":widget-selections",
    [],
  );
  // Only saved conversations have a preference. Never inherit the old device-wide mode.
  const widgetModeKey = (chatId: string) =>
    `runoza.widget-mode:${preferenceScope}:${chatId}`;
  function saveWidgetMode(chatId: string, mode: WidgetMode) {
    if (!preferenceScope) return;
    try {
      const key = widgetModeKey(chatId);
      if (mode === "auto") localStorage.removeItem(key);
      else localStorage.setItem(key, mode);
    } catch {}
  }
  type MemoryMode = "off" | "read" | "write";
  const memoryKey = (chat: string) =>
    "runoza.memory-mode:" + preferenceScope + ":" + chat;
  function saveMemoryMode(chat: string, mode: MemoryMode) {
    if (!preferenceScope) return;
    try {
      localStorage.setItem(memoryKey(chat), mode);
    } catch {}
  }
  const [memoryMode, setMemoryMode] = useState<MemoryMode>(() => {
    try {
      const mode =
        initialChat &&
        preferenceScope &&
        localStorage.getItem(memoryKey(initialChat));
      if (mode === "read" || mode === "off") return mode;
    } catch {}
    return "write";
  });
  const [widgetMode, setWidgetMode] = useState<WidgetMode>(() => {
    if (!initialChat || !preferenceScope) return "auto";
    try {
      const mode = localStorage.getItem(widgetModeKey(initialChat));
      if (mode === "text" || mode === "requested") return mode;
    } catch {}
    return "auto";
  });
  const promptControl = useRef<HTMLTextAreaElement>(null);
  const [searchProject, setSearchProject] = useConversationDraft(
    draftKey + ":search-project",
    false,
  );
  const [collectionId, setCollection] = useConversationDraft(
    draftKey + ":collection",
    "",
  );
  const [source, setSource] = useState<SourceSelection | null>(null);
  const sourceTrigger = useRef<HTMLElement | null>(null);
  function openSource(selection: SourceSelection, trigger: HTMLElement) {
    sourceTrigger.current = trigger;
    setSource(selection);
  }
  function closeSource() {
    const trigger = sourceTrigger.current;
    const fallback =
      source && "source-" + source.message + "-" + source.ordinal;
    setSource(null);
    requestAnimationFrame(() => {
      const inline =
        trigger?.tagName === "A" && source
          ? document.querySelector<HTMLElement>(
              `[data-citation-message="${source.message}"] a[href="#source-${source.ordinal}"]`,
            )
          : null;
      const target = trigger?.isConnected
        ? trigger
        : inline || (fallback && document.getElementById(fallback));
      if (target) target.focus({ preventScroll: true });
    });
  }
  const [fileIds, setFileIds] = useConversationDraft<string[]>(
    draftKey + ":files",
    [],
  );
  // New chats share the last explicit choices, even when a project draft
  // already exists or a preference write is still in flight.
  const [choices, remember] = useConversationDraft<ConversationPreferences>(
    "chat:choices",
    {},
  );
  const choiceChanged = useRef(Boolean(initialChat && hasChoice));
  const hydrated = useRef<string | null>(null);
  const choiceWrites = useRef(Promise.resolve());
  const persistChoice = (value: ConversationPreferences) => {
    choiceChanged.current = true;
    const tuple = selected
      ? (() => {
          const [providerId, model] = JSON.parse(selected);
          return { providerId, model };
        })()
      : {};
    const next = { ...tuple, reasoning, ...value };
    remember((previous) => ({ ...previous, ...next }));
    choiceWrites.current = choiceWrites.current.then(async () => {
      try {
        if (initialChat)
          await api.request(
            "/conversations/" + initialChat + "/preferences",
            "PATCH",
            next,
          );
        await api.request("/chat/preferences", "PATCH", next);
      } catch (error) {
        report(error);
      }
    });
  };
  const [skillVersionIds, setSkillVersionIds] = useConversationDraft<string[]>(
    draftKey + ":skills",
    [],
  );
  const [mcpConnectionIds, setMcpConnectionIds] = useConversationDraft<
    string[]
  >(draftKey + ":mcp", []);
  const commands = useSkillCommands({
    api,
    conversationId: initialChat,
    projectId: initialProject,
    prompt,
    setPrompt,
    enabled: capabilities.flags.skills === true,
    enableCompaction: true,
    locale,
    onChoose: (id) => setSkillVersionIds((ids) => [...new Set([...ids, id])]),
  });
  const [approvalMode, setApprovalMode] = useState<"ask" | "arbiter" | "full">(
    (!initialChat && choices.approvalMode) || "ask",
  );
  const [confirmFullAccess, setConfirmFullAccess] = useState(false);
  const permissionOptions = useQuery({
    queryKey: ["permissions", "options"],
    queryFn: ({ signal }) =>
      api.request<{ arbiterEnabled: boolean }>(
        "/permissions/options",
        "GET",
        undefined,
        { signal },
      ),
    staleTime: 30000,
    refetchInterval: 30000,
  });
  const effectiveApprovalMode =
    approvalMode === "arbiter" &&
    permissionOptions.data?.arbiterEnabled === false
      ? "ask"
      : approvalMode;
  const approvalUnavailable =
    approvalMode === "arbiter" && !permissionOptions.data;
  const fullAccessLabel = translate(locale, "Full access");
  const approvalConversation = useRef<string | null>(null);
  const u = uxText(locale);
  const t = chatText(locale),
    rt = resourceText(locale);
  const [projects, setProjects] = useState<ProjectView[]>([]),
    [projectId] = useState(initialProject),
    [uploading, setUploading] = useState(false),
    [attachmentError, setAttachmentError] = useState(""),
    [showFiles, setShowFiles] = useState(false),
    [extensionKind, setExtensionKind] = useState<"skill" | "mcp" | null>(null);

  const [chats, setChats] = useState<Conversation[]>([]),
    [keyboardMode, setKeyboardMode] = useState(false),
    [snapshot, setSnapshot] = useState<ChatSnapshot | null>(null),
    [id, setId] = useState(initialChat),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [contextError, setContextError] = useState(""),
    [reconnecting, setReconnecting] = useState(false);
  const defaultsQuery = useQuery({
    queryKey: ["chat", "preferences"],
    queryFn: ({ signal }) =>
      api.request<{
        preferences: ConversationPreferences;
      }>("/chat/preferences", "GET", undefined, { signal }),
    enabled: !initialChat,
    staleTime: 0,
  });
  const defaultProvider =
    choices.providerId ?? defaultsQuery.data?.preferences?.providerId;
  const defaultModel = choices.model ?? defaultsQuery.data?.preferences?.model;
  const hasDefaultModel = Boolean(defaultProvider && defaultModel);
  useEffect(() => {
    if (initialChat) return;
    const prefs = { ...defaultsQuery.data?.preferences, ...choices };
    if (!choiceChanged.current && prefs.providerId && prefs.model) {
      setSelected(JSON.stringify([prefs.providerId, prefs.model]));
      setReasoning(prefs.reasoning ?? "default");
    }
    if (prefs.approvalMode) setApprovalMode(prefs.approvalMode);
  }, [defaultsQuery.data, choices, initialChat]);
  const modelsQuery = useQuery({
    queryKey: ["models", "enabled"],
    queryFn: ({ signal }) =>
      api.request<{ models: ModelChoice[] }>("/models", "GET", undefined, {
        signal,
      }),
    refetchInterval: 10000,
    refetchOnWindowFocus: true,
  });
  const models = modelsQuery.data?.models ?? [];
  const selectedModel = models.find(
    (model) => JSON.stringify([model.providerId, model.id]) === selected,
  );
  const modelAvailable = Boolean(
    selected &&
      models.some((m) => JSON.stringify([m.providerId, m.id]) === selected),
  );
  useEffect(() => {
    if (
      !selected &&
      (initialChat || !hasDefaultModel) &&
      models[0] &&
      ((!initialChat && defaultsQuery.isSuccess) || (initialChat && snapshot))
    )
      setSelected(JSON.stringify([models[0].providerId, models[0].id]));
  }, [
    modelsQuery.data,
    selected,
    Boolean(snapshot),
    defaultsQuery.isSuccess,
    hasDefaultModel,
  ]);
  const [moving, move] = useState(false);
  const [dialog, setDialog] = useState<"rename" | "delete" | "edit" | null>(
      null,
    ),
    [draft, setDraft] = useState(""),
    [editing, setEditing] = useState<ChatMessage | null>(null);
  useEffect(() => {
    if (
      snapshot?.conversation.id &&
      approvalConversation.current !== snapshot.conversation.id
    ) {
      approvalConversation.current = snapshot.conversation.id;
      setApprovalMode(
        snapshot.preferences?.approvalMode ??
          snapshot.conversation.approval_mode ??
          "ask",
      );
    }
  }, [snapshot?.conversation.id]);
  const title =
    conversationTitle ?? snapshot?.conversation.title ?? t("newChat");
  const scopeProject = id
    ? (snapshot?.conversation.project_id ?? "")
    : projectId;
  const collectionQuery = useCollections(api, scopeProject, searchProject);
  const readOnly =
    snapshot?.conversation.accessRole === "viewer" ||
    (!id && projects.find((p) => p.id === projectId)?.role === "viewer");
  const dictation = useDictation(
    api,
    locale,
    draftKey,
    readOnly || busy || !selected,
    (text) => {
      setPrompt((old) => old + (old && !/\s$/.test(old) ? " " : "") + text);
      requestAnimationFrame(() =>
        promptControl.current?.focus({ preventScroll: true }),
      );
    },
  );
  const [panelOpen, setPanelOpen] = useConversationDraft(
    draftKey + ":panel",
    false,
  );
  const [infoOpen, setInfoOpen] = useState(false),
    fileGuard = useRef<object | undefined>(undefined),
    infoTrigger = useRef<HTMLButtonElement>(null),
    navigation = useNavigationGuard();
  const localTarget = Boolean(snapshot?.conversation.desktop_workspace_id);
  const targetLabel = localTarget
    ? translate(locale, "Local: ") +
      (snapshot?.conversation.desktop_workspace_name ?? "")
    : translate(locale, "Runóza server");
  async function createWorkspaceChat() {
    await choiceWrites.current;
    const chat = await api.request<Conversation>("/conversations", "POST", {
      title: t("newChat"),
      ...(projectId ? { projectId } : {}),
    });
    const [providerId, model] = selected ? JSON.parse(selected) : [];
    await api.request("/conversations/" + chat.id + "/preferences", "PATCH", {
      providerId,
      model,
      reasoning,
      approvalMode: effectiveApprovalMode,
    });
    return chat;
  }
  async function chooseTarget(local: boolean) {
    await action(async () => {
      const folder = local ? await window.runozaDesktop?.chooseFolder() : null;
      if (local && !folder) return;
      let conversationId = id;
      if (!conversationId) {
        const c = await createWorkspaceChat();
        conversationId = c.id;
        current.current = c.id;
        setId(c.id);
      }
      await api.request(
        "/conversations/" + conversationId + "/target",
        "POST",
        { workspaceId: folder?.id ?? null },
      );
      await load(conversationId);
      await list();
      selectConversation(conversationId);
    });
  }

  const attachmentQuery = useQuery({
    queryKey: ["files", scopeProject],
    queryFn: ({ signal }) =>
      api
        .request<{
          files: FileView[];
        }>(
          "/files" + (scopeProject ? "?projectId=" + scopeProject : ""),
          "GET",
          undefined,
          { signal },
        )
        .then((x) => x.files),
    enabled: fileIds.length > 0 || searchProject,
  });
  const [compactWorkspace, setCompactWorkspace] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1050px)");
    const update = () => setCompactWorkspace(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const panelTrigger = useRef<HTMLButtonElement>(null);
  const browserTrigger = useRef<HTMLButtonElement>(null);
  const computerBridge = window.runozaDesktop?.computer;
  const [startComputer, setStartComputer] = useConversationDraft(
    draftKey + ":computer-start",
    false,
  );
  const browserBridge = window.runozaDesktop?.browser;
  const [openBrowserOnEntry, setOpenBrowserOnEntry] = useConversationDraft(
    draftKey + ":browser-open-on-entry",
    false,
  );
  const [browserConversation, setBrowserConversation] = useState<
    string | undefined
  >(() => (openBrowserOnEntry ? (initialChat ?? undefined) : undefined));
  useEffect(() => {
    if (openBrowserOnEntry) setOpenBrowserOnEntry(false);
  }, [openBrowserOnEntry]);
  const [browserGrant, setBrowserGrant] = useState<string | null>(null);
  const browserOpen = Boolean(id && browserConversation === id);
  useEffect(() => {
    if (browserConversation && browserConversation !== id)
      setBrowserConversation(undefined);
  }, [browserConversation, id]);
  const codeEnabled = capabilities.flags.code === true;
  const executionEnabled =
    codeEnabled &&
    (localTarget || capabilities.runtime?.serverConfigured !== false);
  const composerGuard = useDirtyGuard(
    Boolean(
      prompt.trim() ||
        fileIds.length ||
        revisionReferences.length ||
        searchProject ||
        (dialog === "edit" && draft !== (editing?.content ?? "")) ||
        (dialog === "rename" && draft !== title),
    ),
    () => {
      setPrompt("");
      setFileIds([]);
      setRevisionReferences([]);
      setSearchProject(false);
      setDialog(null);
    },
  );
  const [subscription, setSubscription] = useState(0);

  const pending = useRef<{ signature: string; requestId: string } | null>(null);
  const current = useRef(id);
  current.current = id;
  const generation = useRef(0);
  const stream = useRef<AbortController | null>(null);
  const active = snapshot?.runs.find((r) =>
    ["queued", "running"].includes(r.status),
  );
  const queue = useConversationQueue(api, id, (chatId) => {
    if (current.current === chatId) setSubscription((n) => n + 1);
  });
  const queueSubmission = useQueueSubmission(api, id, draftKey, (chatId) => {
    if (current.current === chatId) setSubscription((n) => n + 1);
  });
  const pendingMessages = queue.items.filter(
    (item) => item.status === "queued" || item.status === "needs_attention",
  );
  const queueWaiting = pendingMessages.length > 0;
  const waitingForLater = pendingMessages.some(
    (item) =>
      !active || queue.state?.paused || item.input.steerRunId !== active.id,
  );
  const followupLabel = queue.state?.paused
    ? translate(locale, "Add to paused queue")
    : translate(locale, "Send update");
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const queueSelection: Partial<QueuedInputContent> = {
    timeZone,
    ...(selected
      ? {
          providerId: JSON.parse(selected)[0] as string,
          model: JSON.parse(selected)[1] as string,
        }
      : {}),
    reasoning,
    approvalMode: effectiveApprovalMode,
    mode: executionEnabled ? "code" : "chat",
    executionTarget: executionEnabled ? "server" : undefined,
    intent: executionEnabled && planning ? "plan" : "execute",
    skillVersionIds,
    mcpConnectionIds,
  };
  async function enqueueDraft(content: string) {
    if (
      !id ||
      !modelAvailable ||
      approvalUnavailable ||
      readOnly ||
      busy ||
      !content.trim()
    )
      return false;
    await queueSubmission.submit({
      ...queueSelection,
      steerRunId:
        active &&
        !active.compaction_only &&
        !searchProject &&
        !fileIds.length &&
        !revisionReferences.length &&
        queueSelection.providerId === active.provider_id &&
        queueSelection.model === active.model
          ? active.id
          : undefined,
      content,
      providerId: JSON.parse(selected)[0] as string,
      model: JSON.parse(selected)[1] as string,
      searchProject,
      collectionId: searchProject ? collectionId || undefined : undefined,
      fileIds,
      revisionReferences: revisionReferences.map(referenceInput),
    });
    return undefined;
  }
  function report(e: unknown) {
    if (e instanceof IdentityApiError && e.status === 401) onExpired();
    setContextError("");
    if (
      e instanceof IdentityApiError &&
      ["CONTEXT_LIMIT", "EXTENSION_CONTEXT_LIMIT"].includes(e.code) &&
      e.details
    ) {
      const d = e.details;
      if (
        [d.inputTokens, d.inputBudget, d.contextTokens, d.outputTokens].every(
          (x) => typeof x === "number" && Number.isFinite(x),
        )
      )
        setContextError(
          translate(
            locale,
            "Estimated input: {0} tokens; available: {1}. Model context: {2}; response reserve: {3}. Reduce history/schemas or check the model context and output settings.",
            d.inputTokens,
            d.inputBudget,
            d.contextTokens,
            d.outputTokens,
          ),
        );
    }
    setError(e instanceof IdentityApiError ? e.code : "error");
  }
  async function list() {
    const data = (
      await api.request<{ conversations: Conversation[] }>("/conversations")
    ).conversations;
    setChats(data);
    onConversationsChange(data);
  }
  async function load(chatId: string) {
    const data = await api.request<ChatSnapshot>("/conversations/" + chatId);
    if (current.current === chatId) {
      setSnapshot(data);
      if (hydrated.current !== chatId) {
        hydrated.current = chatId;
        if (!choiceChanged.current) {
          const p = data.preferences;
          const last = data.runs.at(-1);
          if (p?.providerId && p.model) {
            setSelected(JSON.stringify([p.providerId, p.model]));
            setReasoning(p.reasoning ?? "default");
          } else if (last)
            setSelected(JSON.stringify([last.provider_id, last.model]));
        }
      }
    }
    return data;
  }
  async function action(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const transfer = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      transfer.current?.abort();
    },
    [draftKey],
  );
  function attachItems(items: FileList | File[]) {
    if (busy || readOnly || transfer.current || !items.length) return;
    const incoming = Array.from(items);
    const abort = new AbortController();
    transfer.current = abort;
    setAttachmentError("");
    void action(async () => {
      let ids = [...fileIds];
      try {
        for (const file of incoming) {
          if (ids.length >= 10) {
            setAttachmentError("attachmentLimit");
            break;
          }
          if (!file.size || file.size > 67108864) {
            setAttachmentError("tooLarge");
            continue;
          }
          const ready = await uploadFile(api, file, scopeProject, abort.signal);
          if (!ready.readable && !isImageAttachment(ready)) {
            setAttachmentError("notAttached");
            continue;
          }
          ids = [...ids, ready.id];
          setFileIds(ids);
        }
        await attachmentQuery.refetch();
      } finally {
        transfer.current = null;
      }
    });
  }
  function chooseApproval(value: "ask" | "arbiter" | "full") {
    void action(async () => {
      if (id)
        await api.request("/conversations/" + id + "/preferences", "PATCH", {
          approvalMode: value,
        });
      remember((previous) => ({ ...previous, approvalMode: value }));
      setApprovalMode(value);
      setPlanning(false);
      setConfirmFullAccess(false);
      await api.request("/chat/preferences", "PATCH", { approvalMode: value });
    });
  }
  useEffect(() => {
    void Promise.all([
      list(),
      api
        .request<{ projects: ProjectView[] }>("/projects")
        .then((v) => setProjects(v.projects)),
    ])
      .catch(report)
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    setSnapshot((old) => (old?.conversation.id === id ? old : null));
    setError("");
    const epoch = ++generation.current;
    const controller = new AbortController();
    stream.current?.abort();
    stream.current = controller;
    if (id)
      void (async () => {
        try {
          const data = await load(id);
          const run = data.runs.find((r) =>
            ["queued", "running"].includes(r.status),
          );
          if (!run || controller.signal.aborted) return;
          let cursor = run.seq;
          let done = false;
          while (!done && !controller.signal.aborted) {
            try {
              await api.events(
                "/runs/" + run.id + "/events",
                cursor,
                (event) => {
                  if (event.seq <= cursor || epoch !== generation.current)
                    return;
                  cursor = event.seq;
                  done = !["queued", "running"].includes(event.status);
                  setReconnecting(false);
                  setSnapshot((s) =>
                    s
                      ? {
                          ...s,
                          messages: s.messages.map((m) =>
                            m.id === run.assistant_message_id
                              ? {
                                  ...m,
                                  content: event.content,
                                  reasoning: event.reasoning ?? m.reasoning,
                                  parts: event.parts ?? m.parts,
                                  widgets: event.widgets ?? m.widgets,
                                }
                              : m,
                          ),
                          runs: s.runs.map((r) =>
                            r.id === run.id ? { ...r, ...event } : r,
                          ),
                        }
                      : s,
                  );
                },
                controller.signal,
              );
              if (!done && !controller.signal.aborted) {
                const latest = await load(id);
                done = !latest.runs.some(
                  (r) =>
                    r.id === run.id && ["queued", "running"].includes(r.status),
                );
                if (!done) throw Error("Reconnect");
              }
            } catch (e) {
              if (controller.signal.aborted) return;
              if (
                e instanceof IdentityApiError &&
                [401, 403, 404].includes(e.status)
              ) {
                report(e);
                return;
              }
              setReconnecting(true);
              await new Promise((resolve) => setTimeout(resolve, 1500));
            }
          }
          if (!controller.signal.aborted) {
            await load(id);
            await list();
          }
        } catch (e) {
          if (!controller.signal.aborted) report(e);
        }
      })();
    return () => {
      controller.abort();
    };
  }, [id, subscription]);
  // The run ID starts a subscription after a successful POST. Switching chats cancels only the subscriber.
  const isCompactionPrompt = /^\/compaction(?:\s|$)/.test(prompt.trim());
  async function send(
    content: string,
    retryMessageId?: string,
    parentId?: string | null,
    options: {
      preserveDraft?: boolean;
      planAcceptance?: { runId: string; version: number };
    } = {},
  ) {
    const draftAck = captureDraft();
    const command =
      !retryMessageId && /^\/compaction(?:\s+([\s\S]*))?$/.exec(content.trim());
    if (command && active && id && !busy && !readOnly) {
      let accepted = false;
      await action(async () => {
        await api.request("/conversations/" + id + "/compaction", "POST", {
          requestId: crypto.randomUUID(),
          focus: (command[1] ?? "").slice(0, 2000),
        });
        if (!options.preserveDraft) draftAck.acknowledge({ prompt: "" });
        await load(id);
        accepted = true;
      });
      return accepted ? undefined : false;
    }
    if (
      !command &&
      !retryMessageId &&
      parentId === undefined &&
      !options.planAcceptance &&
      (active || queueWaiting)
    ) {
      if (selections.length) {
        setContextError(
          translate(locale, "Wait for the current response to finish."),
        );
        return false;
      }
      return enqueueDraft(content);
    }
    if (
      !modelAvailable ||
      (!command && approvalUnavailable) ||
      busy ||
      active ||
      readOnly
    )
      return false;
    const widgetSelections =
      retryMessageId || command || options.planAcceptance
        ? []
        : parentId !== undefined
          ? (editing?.widget_refs ?? []).map(referenceInputForWidget)
          : selections.map((s) => s.input);
    const sendingReferences =
      !retryMessageId && !command && !options.planAcceptance
        ? (parentId !== undefined
            ? (editing?.revision_references ?? [])
            : revisionReferences
          ).map(referenceInput)
        : [];
    let successful = false;
    await action(async () => {
      const [providerId, model] = JSON.parse(selected);
      let chatId = id;
      if (!chatId) {
        const c = await api.request<Conversation>("/conversations", "POST", {
          title: content.slice(0, 80) || t("newChat"),
          ...(projectId ? { projectId } : {}),
        });
        chatId = c.id;
        current.current = chatId;
        setId(chatId);
      }
      await choiceWrites.current;
      await api.request("/conversations/" + chatId + "/preferences", "PATCH", {
        providerId,
        model,
        reasoning,
        ...(!initialChat ? { approvalMode } : {}),
      });
      const browserRequested =
        !command &&
        !retryMessageId &&
        codeEnabled &&
        (!planning || options.planAcceptance);
      const preparedBrowser =
        browserRequested && browserBridge?.prepareRun
          ? await browserBridge.prepareRun(chatId).catch(() => undefined)
          : undefined;
      const browserCaptchaEnabled = preparedBrowser?.captchaEnabled;
      const sharedBrowser = !browserRequested
        ? null
        : preparedBrowser
          ? preparedBrowser.grantId
          : browserBridge?.prepare
            ? await browserBridge.prepare(chatId).catch(() => null)
            : browserOpen
              ? browserGrant
              : null;
      const access =
        sharedBrowser && computerBridge
          ? await computerBridge.state(chatId)
          : null;
      const computer = access
        ? {
            grant: access.grant,
            control: access.control,
            visual: !!access.visual,
            ...(computerBridge?.prepare && access.control
              ? { canRequest: true }
              : {}),
          }
        : sharedBrowser && computerBridge?.prepare
          ? ((await computerBridge.prepare(chatId, locale).catch(() => null)) ??
            undefined)
          : undefined;
      const signature = JSON.stringify([
        chatId,
        computer,
        executionEnabled || sharedBrowser ? "server" : null,
        planning,
        options.planAcceptance,
        providerId,
        model,
        reasoning,
        approvalMode,
        skillVersionIds,
        mcpConnectionIds,
        content,
        retryMessageId,
        parentId,
        fileIds,
        sendingReferences,
        widgetMode,
        memoryMode,
        widgetSelections,
        searchProject,
        collectionId,
        sharedBrowser,
        browserCaptchaEnabled,
      ]);
      if (pending.current?.signature !== signature)
        pending.current = { signature, requestId: crypto.randomUUID() };
      await api
        .request<ChatRun>("/conversations/" + chatId + "/runs", "POST", {
          requestId: pending.current.requestId,
          timeZone,
          approvalClient,
          ...((executionEnabled || sharedBrowser) && !command
            ? { executionTarget: "server" }
            : {}),
          ...(sharedBrowser ? { browserGrant: sharedBrowser } : {}),
          ...(sharedBrowser && browserCaptchaEnabled !== undefined
            ? { browserCaptchaEnabled }
            : {}),
          ...(computer
            ? {
                computer: {
                  ...computer,
                  ...(computerBridge?.screenResume &&
                  (computer.control ||
                    ("canRequest" in computer && computer.canRequest))
                    ? { canRequestVisual: true }
                    : {}),
                },
              }
            : {}),
          ...(sharedBrowser && browserBridge?.tabAction
            ? { browserTabs: true }
            : {}),
          ...(sharedBrowser && browserBridge?.scoped
            ? { browserScope: true }
            : {}),
          ...(sharedBrowser && browserBridge?.controls
            ? { browserControls: true }
            : {}),
          ...(sharedBrowser && browserBridge?.interactions
            ? { browserInteractions: true }
            : {}),
          ...(options.planAcceptance
            ? { planAcceptance: options.planAcceptance }
            : executionEnabled && planning && !command
              ? { intent: "plan" }
              : {}),
          providerId,
          model,
          reasoning,
          approvalMode: effectiveApprovalMode,
          widgetMode,
          ...(capabilities.flags.memory ? { memoryMode } : {}),
          ...(widgetSelections.length ? { widgetSelections } : {}),
          skillVersionIds: options.planAcceptance ? [] : skillVersionIds,
          mcpConnectionIds: options.planAcceptance ? [] : mcpConnectionIds,
          ...(retryMessageId
            ? { retryMessageId }
            : {
                content,
                searchProject:
                  command || options.planAcceptance
                    ? false
                    : parentId !== undefined
                      ? editing?.search_project
                      : searchProject,
                collectionId:
                  command || options.planAcceptance
                    ? undefined
                    : parentId !== undefined
                      ? (editing?.search_collection ?? undefined)
                      : searchProject
                        ? collectionId || undefined
                        : undefined,
                ...(sendingReferences.length
                  ? { revisionReferences: sendingReferences }
                  : {}),
                fileIds:
                  command || options.planAcceptance
                    ? []
                    : parentId !== undefined
                      ? (editing?.attachments ?? []).map((f) => f.id)
                      : fileIds,
                ...(parentId !== undefined ? { parentId } : {}),
              }),
        })
        .catch(async (error) => {
          if (
            error instanceof IdentityApiError &&
            error.code === "APPROVAL_MODE_CHANGED"
          ) {
            const updated = await load(chatId);
            if (current.current === chatId)
              setApprovalMode(
                updated.preferences?.approvalMode ??
                  updated.conversation.approval_mode ??
                  "ask",
              );
          }
          throw error;
        });
      pending.current = null;
      if (!retryMessageId && parentId === undefined && !options.planAcceptance)
        draftAck.acknowledge({
          ...(!command
            ? { "revision-references": [], "widget-selections": [] }
            : {}),
          ...(!options.preserveDraft ? { prompt: "" } : {}),
        });
      if (
        !command &&
        !retryMessageId &&
        parentId === undefined &&
        !options.planAcceptance
      ) {
        setFileIds([]);
        setSearchProject(false);
        setSkillVersionIds([]);
      }
      await load(chatId);
      setSubscription((n) => n + 1);
      await list();
      successful = true;
      if (
        !options.preserveDraft &&
        !retryMessageId &&
        parentId === undefined &&
        mounted.current &&
        current.current === chatId
      ) {
        // A later draft remains dirty after the earlier request was accepted.
        const entry = navigation.entries.get(composerGuard);
        if (
          entry &&
          draftAck.unchanged() &&
          (!command ||
            !(revisionReferences.length || fileIds.length || searchProject))
        )
          entry.dirty = false;
        selectConversation(chatId);
      }
    });
    return successful ? undefined : false;
  }
  const historyFork = useEventCallback((messageId: string) => {
    void action(async () => {
      if (!id) return;
      const next = await api.request<
        Conversation & {
          draft?: string;
          draftRevisionReferences?: RevisionReference[];
          draftWidgetReferences?: {
            reference: WidgetReference;
            family: string;
          }[];
        }
      >("/conversations/" + id + "/fork", "POST", { messageId });
      current.current = next.id;
      setId(next.id);
      patchDraft(next.id, {
        prompt: next.draft ?? "",
        "revision-references": next.draftRevisionReferences ?? [],
        "widget-selections": (next.draftWidgetReferences ?? []).map(
          ({ reference, family }) => ({
            label: widgetReferenceLabel(reference),
            input: referenceInputForWidget(reference),
            family,
            version: reference.version,
          }),
        ),
        model: selected,
        reasoning,
        files: [],
      });
      await load(next.id);
      await list();
      selectConversation(next.id);
    });
  });
  const historyVersion = useEventCallback((headId: string) => {
    void action(async () => {
      if (id) {
        await api.request("/conversations/" + id, "PATCH", { headId });
        await load(id);
      }
    });
  });
  const historyEdit = useEventCallback((message: ChatMessage) => {
    setEditing(message);
    setDraft(message.content);
    setDialog("edit");
  });
  const historyRetry = useEventCallback((parentId?: string) => {
    void send("", parentId);
  });
  const historySource = useEventCallback(openSource);
  const historyError = useEventCallback(() => setError("COPY_FAILED"));
  const dismissRunError = useEventCallback((runId: string) => {
    void action(async () => {
      await api.request("/runs/" + runId + "/dismiss-error", "POST");
      if (id) await load(id);
    });
  });
  const executeSavedPlan = useEventCallback((plan: RunPlan) =>
    send(translate(locale, "Start implementation"), undefined, undefined, {
      preserveDraft: true,
      planAcceptance: { runId: plan.runId, version: plan.version },
    }),
  );
  const continueTask = useEventCallback(() => {
    void send(
      translate(
        locale,
        "Continue the unfinished task from where it stopped. Reuse collected evidence and saved results. Do not repeat completed actions; first check what remains and complete the task.",
      ),
      undefined,
      undefined,
      { preserveDraft: true },
    );
  });
  const lastRun = snapshot?.runs.find(
    (r) => r.assistant_message_id === snapshot.conversation.head_id,
  );

  function closeBrowser() {
    if (browserOpen && id) void browserBridge?.dismiss?.(id).catch(() => {});
    setBrowserConversation(undefined);
  }
  const revealBrowser = useEventCallback((conversationId: string) => {
    if (current.current !== conversationId || readOnly) return;
    const reveal = () => {
      if (current.current !== conversationId) return;
      setInfoOpen(false);
      setPanelOpen(false);
      setBrowserConversation(conversationId);
      if (!initialChat)
        patchDraft(conversationId, { "browser-open-on-entry": true });
    };
    if (panelOpen) navigation.navigate(reveal, fileGuard.current);
    else reveal();
  });
  useEffect(
    () => browserBridge?.onReveal?.(revealBrowser),
    [browserBridge, revealBrowser],
  );

  async function openWorkspace() {
    await action(async () => {
      if (!id) {
        const c = await createWorkspaceChat();
        current.current = c.id;
        setId(c.id);
        await list();
      }
      closeBrowser();
      setInfoOpen(false);
      setPanelOpen(true);
      if (current.current) selectConversation(current.current);
    });
  }
  async function openBrowser() {
    await action(async () => {
      let conversationId = id;
      if (!conversationId) {
        const c = await createWorkspaceChat();
        conversationId = c.id;
        current.current = c.id;
        setId(c.id);
        await list();
      }
      setInfoOpen(false);
      setPanelOpen(false);
      setBrowserConversation(conversationId);
      if (!initialChat)
        patchDraft(conversationId, { "browser-open-on-entry": true });
      selectConversation(conversationId);
    });
  }
  const headerHost = useContext(ConversationHeader);
  const toolbar = (
    <Flex
      className="conversation-toolbar"
      gap="spacing-3"
      alignItems="center"
      justifyContent="space-between"
      padding={headerHost ? "spacing-2" : "spacing-4"}
      minWidth="0"
    >
      <Flex
        direction={headerHost ? "row" : "column"}
        alignItems={headerHost ? "center" : undefined}
        minWidth="0"
        flex="1"
        gap={headerHost ? "spacing-3" : "spacing-1"}
      >
        <Text variant={headerHost ? "body-2" : "subheader-2"} ellipsis>
          {title}
        </Text>
        {scopeProject && (
          <Text variant="caption-2" color="secondary" ellipsis>
            {projects.find((p) => p.id === scopeProject)?.name}
          </Text>
        )}
      </Flex>
      <Flex
        className="conversation-header-actions"
        gap="spacing-1"
        alignItems="center"
        flexShrink={0}
      >
        {computerBridge && codeEnabled && !readOnly && (
          <ComputerButton
            bridge={computerBridge}
            locale={locale}
            id={initialChat}
            busy={busy}
            autoStart={startComputer}
            consumed={() => setStartComputer(false)}
            create={() =>
              void action(async () => {
                const c = await api.request<Conversation>(
                  "/conversations",
                  "POST",
                  { title: t("newChat"), ...(projectId ? { projectId } : {}) },
                );
                current.current = c.id;
                setId(c.id);
                await list();
                patchDraft(c.id, { "computer-start": true });
                selectConversation(c.id);
              })
            }
          />
        )}
        {browserBridge && !readOnly && (
          <Button
            ref={browserTrigger}
            view="flat"
            selected={browserOpen}
            disabled={busy}
            aria-label={translate(locale, "Embedded browser")}
            title={translate(locale, "Embedded browser")}
            onClick={() => {
              if (browserOpen) closeBrowser();
              else if (panelOpen)
                navigation.navigate(
                  () => void openBrowser(),
                  fileGuard.current,
                );
              else void openBrowser();
            }}
          >
            <Icon data={Globe} />
          </Button>
        )}
        {codeEnabled && !readOnly && (
          <Button
            ref={panelTrigger}
            view="flat"
            selected={panelOpen}
            disabled={busy}
            aria-label={translate(locale, "Files & terminal")}
            title={translate(locale, "Files & terminal")}
            onClick={() =>
              panelOpen
                ? navigation.navigate(
                    () => setPanelOpen(false),
                    fileGuard.current,
                  )
                : void openWorkspace()
            }
          >
            <Icon data={LayoutSplitSideContentRight} />
          </Button>
        )}
        <Button
          ref={infoTrigger}
          view="flat"
          selected={infoOpen}
          aria-label={translate(locale, "Conversation information")}
          title={translate(locale, "Conversation information")}
          onClick={() => {
            const toggle = () => {
              closeBrowser();
              setPanelOpen(false);
              setInfoOpen(!infoOpen);
            };
            if (panelOpen) navigation.navigate(toggle, fileGuard.current);
            else toggle();
          }}
        >
          <Icon data={CircleInfo} />
        </Button>
        {id && (
          <Menu trigger={<MenuTrigger aria-label={u("conversationActions")} />}>
            <MenuItem
              disabled={readOnly || busy}
              onClick={() => {
                setDraft(title);
                setDialog("rename");
              }}
            >
              {t("rename")}
            </MenuItem>
            {snapshot?.conversation.canMove && (
              <MenuItem
                disabled={busy || Boolean(active) || uploading}
                onClick={() => move(true)}
              >
                {translate(locale, "Move or share chat")}
              </MenuItem>
            )}
            <MenuItem
              theme="danger"
              disabled={readOnly || busy || Boolean(active)}
              onClick={() => setDialog("delete")}
            >
              {t("remove")}
            </MenuItem>
          </Menu>
        )}
      </Flex>
    </Flex>
  );
  return (
    <RevisionComposerContext.Provider
      value={
        id
          ? {
              conversationId: id,
              disabled:
                readOnly ||
                busy ||
                revisionReferences.length >= MAX_REVISION_REFERENCES,
              add: (reference) => {
                if (
                  current.current !== id ||
                  readOnly ||
                  busy ||
                  revisionReferences.length >= MAX_REVISION_REFERENCES
                )
                  return false;
                setRevisionReferences((refs) =>
                  refs.some(
                    (r) =>
                      JSON.stringify(referenceInput(r)) ===
                      JSON.stringify(referenceInput(reference)),
                  )
                    ? refs
                    : [...refs, reference].slice(0, MAX_REVISION_REFERENCES),
                );
                const focusComposer = () => {
                  if (compactWorkspace) setPanelOpen(false);
                  requestAnimationFrame(() => {
                    if (mounted.current && current.current === id)
                      promptControl.current?.focus({ preventScroll: true });
                  });
                };
                if (panelOpen && compactWorkspace && fileGuard.current)
                  navigation.navigate(focusComposer, fileGuard.current);
                else focusComposer();
                return true;
              },
            }
          : null
      }
    >
      <div
        onKeyDownCapture={(e) => {
          if (e.key === "Tab") setKeyboardMode(true);
        }}
        onPointerMove={() => setKeyboardMode(false)}
        className={
          "conversation-layout" +
          (panelOpen ? " conversation-layout_panel" : "")
        }
      >
        <div
          className="chat-workspace"
          inert={(panelOpen || infoOpen) && compactWorkspace}
        >
          {headerHost ? (
            <Portal container={headerHost}>{toolbar}</Portal>
          ) : (
            toolbar
          )}
          {capabilities.error && (
            <Alert
              theme="warning"
              message={translate(
                locale,
                "Could not refresh feature availability. New actions are checked by the server.",
              )}
            />
          )}
          {codeEnabled && !executionEnabled && (
            <Alert
              theme="info"
              message={translate(
                locale,
                "No server execution environment is configured. Chat and HTTP MCP remain available; choose a folder in the desktop client for local commands.",
              )}
            />
          )}
          {readOnly && <Alert theme="info" message={rt("readOnly")} />}
          {error && (
            <Alert
              theme="danger"
              onClose={() => setError("")}
              message={
                [
                  "FILE_UNAVAILABLE",
                  "FILE_NOT_READABLE",
                  "ATTACHMENT_LIMIT",
                ].includes(error)
                  ? rt(error)
                  : ["CONTEXT_LIMIT", "EXTENSION_CONTEXT_LIMIT"].includes(
                        error,
                      ) && contextError
                    ? contextError
                    : t(error)
              }
            />
          )}
          {defaultsQuery.isError && !initialChat && (
            <Alert
              theme="warning"
              message={translate(
                locale,
                "Could not load your default model. Retry or choose a model manually.",
              )}
              actions={
                <Button onClick={() => void defaultsQuery.refetch()}>
                  {translate(locale, "Retry")}
                </Button>
              }
            />
          )}
          {modelsQuery.isError && (
            <Alert
              theme="warning"
              message={translate(
                locale,
                "Could not refresh the model catalog.",
              )}
              actions={
                <Button onClick={() => void modelsQuery.refetch()}>
                  {translate(locale, "Retry")}
                </Button>
              }
            />
          )}
          {!modelsQuery.isPending && selected && !modelAvailable && (
            <Alert
              theme="warning"
              message={translate(
                locale,
                "The selected model is disabled or unavailable. Choose a replacement; your draft is preserved.",
              )}
            />
          )}
          {approvalMode === "arbiter" && effectiveApprovalMode === "ask" && (
            <Alert
              theme="info"
              message={translate(
                locale,
                "The administrator disabled the reviewer. Actions will require your approval.",
              )}
            />
          )}
          {approvalUnavailable && permissionOptions.isError && (
            <Alert
              theme="warning"
              message={translate(
                locale,
                "Could not verify reviewer availability.",
              )}
              actions={
                <Button onClick={() => void permissionOptions.refetch()}>
                  {translate(locale, "Retry")}
                </Button>
              }
            />
          )}
          {reconnecting && <Alert theme="info" message={t("reconnecting")} />}
          {!loading &&
            !modelsQuery.isPending &&
            !modelsQuery.isError &&
            !models.length && (
              <Alert
                theme="info"
                message={
                  <>
                    {t("noModels")}{" "}
                    {onConfigure && (
                      <Button onClick={onConfigure}>{t("configure")}</Button>
                    )}
                  </>
                }
              />
            )}
          {source && id && (
            <SourceEvidence
              key={source.message + source.ordinal}
              api={api}
              conversation={id}
              locale={locale}
              source={source}
              onClose={closeSource}
            />
          )}
          <Box
            flex="1"
            minHeight="0"
            className="conversation-history"
            paddingInline={{ xs: "spacing-3", m: "spacing-6" }}
          >
            {loading ? (
              <LoadingPanel label={t("loading")} />
            ) : !snapshot?.conversation.head_id ? (
              <Flex
                direction="column"
                alignItems="center"
                justifyContent="center"
                height="100%"
                padding="spacing-6"
                gap="spacing-3"
              >
                <Text as="h1" variant="display-1">
                  {translate(locale, "What shall we work on?")}
                </Text>
                <Text color="secondary">
                  {scopeProject
                    ? projects.find((p) => p.id === scopeProject)?.name
                    : t("emptyHint")}
                </Text>
              </Flex>
            ) : (
              <WidgetContext.Provider
                value={{
                  api,
                  id: snapshot!.conversation.id,
                  locale,
                  versions: branchWidgets(snapshot!),
                  readOnly,
                  attach:
                    readOnly || busy
                      ? undefined
                      : (file) => attachItems([file]),
                  add:
                    readOnly || busy || selections.length >= 6
                      ? undefined
                      : (entry, draft) => {
                          setSelections((list) => {
                            const rest = list.filter(
                              (old) =>
                                old.input.key !== entry.input.key ||
                                (!old.live &&
                                  !(
                                    entry.input.values &&
                                    old.input.values &&
                                    old.input.panel === entry.input.panel
                                  )),
                            );
                            return rest.length >= 6 ? list : [...rest, entry];
                          });
                          if (entry.live) return;
                          if (draft)
                            setPrompt((text) =>
                              text.split("\n").includes(draft)
                                ? text
                                : [text, draft].filter(Boolean).join("\n"),
                            );
                          requestAnimationFrame(() =>
                            promptControl.current?.focus(),
                          );
                        },
                }}
              >
                <ChatHistory
                  memory={capabilities.flags.memory}
                  api={api}
                  snapshot={snapshot!}
                  locale={locale}
                  readOnly={readOnly}
                  busy={busy}
                  canRetry={Boolean(selected)}
                  keyboardMode={keyboardMode}
                  targetLabel={targetLabel}
                  onFork={historyFork}
                  onVersion={historyVersion}
                  onEdit={historyEdit}
                  onRetry={historyRetry}
                  onSource={historySource}
                  onError={historyError}
                  onDismissError={dismissRunError}
                  onExecutePlan={!readOnly ? executeSavedPlan : undefined}
                  planDisabled={
                    readOnly ||
                    busy ||
                    Boolean(active) ||
                    !modelAvailable ||
                    approvalUnavailable
                  }
                  onContinue={!readOnly ? continueTask : undefined}
                />
              </WidgetContext.Provider>
            )}
          </Box>
          <Box
            className="conversation-composer"
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes("Files"))
                event.preventDefault();
            }}
            onDrop={(event) => {
              if (event.dataTransfer.files.length) {
                event.preventDefault();
                attachItems(event.dataTransfer.files);
              }
            }}
            onPaste={(event) => {
              if (event.clipboardData.files.length) {
                event.preventDefault();
                attachItems(event.clipboardData.files);
              }
            }}
            paddingInline={{ xs: "spacing-3", m: "spacing-6" }}
            paddingBlockEnd="spacing-3"
            width="100%"
            maxWidth="54rem"
            marginInline="auto"
          >
            {active?.mode === "code" &&
              active.intent !== "plan" &&
              !active.compaction_only &&
              Boolean(active.plan_version || active.accepted_plan) && (
                <RunPlanProgress
                  compact={compactWorkspace}
                  key={active.id}
                  api={api}
                  run={active}
                  locale={locale}
                />
              )}
            <Card view="outlined" padding="spacing-3">
              <Flex direction="column" gap="spacing-2">
                {searchProject && scopeProject && (
                  <Flex alignItems="center" gap="spacing-2" wrap="wrap">
                    <Button
                      size="s"
                      view="outlined"
                      onClick={() => setSearchProject(false)}
                      aria-label={translate(locale, "Remove project search")}
                    >
                      {translate(locale, "Search")} ·{" "}
                      {projects.find((p) => p.id === scopeProject)?.name ??
                        translate(locale, "Project")}{" "}
                      <Icon data={Xmark} />
                    </Button>
                    {Boolean(collectionQuery.data?.length || collectionId) && (
                      <>
                        <Select
                          size="s"
                          aria-label={translate(locale, "Search scope")}
                          value={[collectionId || "all"]}
                          onUpdate={(v) =>
                            setCollection(v[0] === "all" ? "" : (v[0] ?? ""))
                          }
                          options={[
                            {
                              value: "all",
                              content: translate(locale, "All project files"),
                            },
                            ...(collectionQuery.data ?? []).map((c) => ({
                              value: c.id,
                              content: c.name,
                            })),
                          ]}
                        />
                        <FieldHelp
                          label={translate(locale, "Search scope")}
                          help={translate(
                            locale,
                            "By default, search covers all indexed project files. A collection narrows this message’s search. Matching excerpts go to the model.",
                          )}
                        />
                      </>
                    )}
                    {attachmentQuery.data &&
                      attachmentQuery.data.length < 200 &&
                      !attachmentQuery.data.some((f) => f.searchable) && (
                        <Text color="secondary">
                          {translate(
                            locale,
                            "Make a file searchable in Project → Files first.",
                          )}
                        </Text>
                      )}
                  </Flex>
                )}
                {computerBridge?.screenResume &&
                  id &&
                  lastRun &&
                  lastRun.id === snapshot?.runs.at(-1)?.id &&
                  codeEnabled &&
                  !readOnly && (
                    <ComputerResume
                      key={id + lastRun.id}
                      bridge={computerBridge}
                      id={id}
                      run={lastRun.id}
                      locale={locale}
                      disabled={
                        !!(
                          active ||
                          busy ||
                          queueWaiting ||
                          editing ||
                          planning ||
                          prompt.trim() ||
                          fileIds.length ||
                          revisionReferences.length ||
                          searchProject ||
                          !modelAvailable ||
                          approvalUnavailable
                        )
                      }
                      resume={() => send(translate(locale, "Continue"))}
                    />
                  )}
                {attachmentError && (
                  <Alert
                    theme="danger"
                    message={rt(attachmentError)}
                    onClose={() => setAttachmentError("")}
                  />
                )}
                {fileIds.length > 0 && (
                  <Flex
                    gap="spacing-2"
                    wrap="wrap"
                    className="composer-attachments"
                  >
                    {fileIds.map((fileId, index) => {
                      const f = attachmentQuery.data?.find(
                        (f) => f.id === fileId,
                      );
                      const name = f?.name ?? translate(locale, "Attachment");
                      const preview =
                        f && isImageAttachment(f)
                          ? api.url("/files/" + fileId + "/content?inline=1")
                          : undefined;
                      return (
                        <Flex
                          key={fileId}
                          alignItems="center"
                          gap="spacing-1"
                          minWidth="0"
                          maxWidth="100%"
                          borderColor="generic"
                          borderWidth={1}
                          borderRadius="m"
                          paddingInlineEnd="spacing-1"
                        >
                          <FilePreview
                            key={preview ?? name}
                            view="compact"
                            file={new File([], name, { type: f?.mediaType })}
                            imageSrc={preview}
                          />
                          <Flex
                            direction="column"
                            minWidth="0"
                            maxWidth="10rem"
                          >
                            <Text variant="body-1" ellipsis title={name}>
                              {index + 1}. {name}
                            </Text>
                            {f && (
                              <Text
                                variant="caption-2"
                                color="secondary"
                                ellipsis
                              >
                                {new Intl.NumberFormat(locale).format(f.size)} B
                              </Text>
                            )}
                          </Flex>
                          <Button
                            size="s"
                            view="flat"
                            disabled={busy}
                            aria-label={
                              translate(locale, "Remove attachment ") + name
                            }
                            onClick={() =>
                              setFileIds((ids) =>
                                ids.filter((id) => id !== fileId),
                              )
                            }
                          >
                            <Icon data={Xmark} />
                          </Button>
                        </Flex>
                      );
                    })}
                  </Flex>
                )}
                {active?.compaction_state &&
                  ["pending", "running"].includes(active.compaction_state) && (
                    <Alert
                      theme="info"
                      message={
                        locale === "ru"
                          ? active.compaction_state === "pending"
                            ? ruCopy.ChatWorkspace.compactionQueued
                            : ruCopy.ChatWorkspace.compacting
                          : active.compaction_state === "pending"
                            ? translate(
                                locale,
                                "Compaction queued after the current step.",
                              )
                            : translate(
                                locale,
                                "Compacting context. History and tool results are preserved.",
                              )
                      }
                    />
                  )}
                <SkillCommandList commands={commands} locale={locale} />
                {skillVersionIds.length > 0 && (
                  <Flex gap="spacing-1" wrap="wrap">
                    {skillVersionIds.map((id) => (
                      <Button
                        key={id}
                        view="outlined"
                        size="s"
                        disabled={busy || readOnly}
                        onClick={() =>
                          setSkillVersionIds((ids) =>
                            ids.filter((x) => x !== id),
                          )
                        }
                      >
                        {commands.catalog.data?.extensions.find(
                          (x) => x.versionId === id,
                        )?.name ?? translate(locale, "Skill")}{" "}
                        <Icon data={Xmark} size={12} />
                      </Button>
                    ))}
                  </Flex>
                )}
                {mcpConnectionIds.length > 0 && (
                  <Flex gap="spacing-1" wrap="wrap">
                    {mcpConnectionIds.map((connectionId) => (
                      <Button
                        key={connectionId}
                        view="outlined"
                        size="s"
                        disabled={busy || readOnly}
                        aria-label={
                          translate(locale, "Remove MCP reference: ") +
                          (commands.catalog.data?.extensions.find(
                            (x) => x.kind === "mcp" && x.id === connectionId,
                          )?.name ?? connectionId)
                        }
                        onClick={() =>
                          setMcpConnectionIds((ids) =>
                            ids.filter((id) => id !== connectionId),
                          )
                        }
                      >
                        MCP ·{" "}
                        {commands.catalog.data?.extensions.find(
                          (x) => x.kind === "mcp" && x.id === connectionId,
                        )?.name ?? translate(locale, "Connection")}
                        <Icon data={Xmark} size={12} />
                      </Button>
                    ))}
                  </Flex>
                )}
                {selections.length > 0 && snapshot && (
                  <WidgetChips
                    entries={selections}
                    versions={branchWidgets(snapshot)}
                    locale={locale}
                    remove={(i) =>
                      setSelections((list) =>
                        list.filter((_, idx) => i !== idx),
                      )
                    }
                  />
                )}
                {revisionReferences.length > 0 && (
                  <ReferenceChips
                    references={revisionReferences}
                    locale={locale}
                    disabled={busy || readOnly}
                    remove={(index) =>
                      setRevisionReferences((refs) =>
                        refs.filter((_, i) => i !== index),
                      )
                    }
                  />
                )}
                {prompt.length > 32000 && (
                  <Alert
                    theme="warning"
                    message={translate(
                      locale,
                      "Shorten your message to 32,000 characters before sending.",
                    )}
                  />
                )}
                {dictation.error}
                <TextArea
                  controlRef={promptControl}
                  value={prompt}
                  onUpdate={setPrompt}
                  placeholder={t("prompt")}
                  minRows={1}
                  maxRows={4}
                  view="clear"
                  disabled={readOnly || busy || !selected}
                  controlProps={{
                    ...commands.inputProps,
                    "aria-label": t("prompt"),
                    maxLength: 32000,
                  }}
                  onKeyDown={(e) => {
                    if (
                      (dictation.active || prompt.length > 32000) &&
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      return;
                    }
                    if (commands.onKeyDown(e)) return;
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      if (prompt.trim()) void send(prompt);
                    }
                  }}
                />
                {dictation.bar ?? (
                  <div className="agent-composer-toolbar">
                    <ComposerAddMenu
                      locale={locale}
                      memoryMode={
                        capabilities.flags.memory ? memoryMode : undefined
                      }
                      onMemoryModeChange={(mode) => {
                        setMemoryMode(mode);
                        if (id) saveMemoryMode(id, mode);
                      }}
                      widgetMode={widgetMode}
                      onWidgetModeChange={(mode) => {
                        setWidgetMode(mode);
                        if (id) saveWidgetMode(id, mode);
                      }}
                      onSearchProject={
                        scopeProject &&
                        capabilities.flags.projectSearch !== false &&
                        !searchProject
                          ? () => {
                              setCollection("");
                              setSearchProject(true);
                            }
                          : undefined
                      }
                      attachmentCount={fileIds.length}
                      disabled={readOnly || busy}
                      onChoose={(item) => {
                        if (item === "attachments") {
                          setAttachmentError("");
                          setShowFiles(true);
                        } else setExtensionKind(item);
                      }}
                    />
                    {(executionEnabled ||
                      codeEnabled ||
                      capabilities.flags.mcp === true) && (
                      <>
                        <ComposerModeMenu
                          locale={locale}
                          approval={
                            active?.approval_mode ?? effectiveApprovalMode
                          }
                          arbiterEnabled={
                            permissionOptions.data?.arbiterEnabled === true
                          }
                          planAvailable={executionEnabled}
                          planning={executionEnabled && planning}
                          canSetApproval={
                            !active && (!id || snapshot?.conversation.id === id)
                          }
                          disabled={
                            busy ||
                            readOnly ||
                            (!executionEnabled &&
                              (Boolean(active) ||
                                Boolean(
                                  id && snapshot?.conversation.id !== id,
                                )))
                          }
                          onPlanToggle={() => setPlanning(!planning)}
                          onApproval={(value) => {
                            if (
                              value === effectiveApprovalMode &&
                              value === approvalMode
                            )
                              setPlanning(false);
                            else if (value === "full")
                              setConfirmFullAccess(true);
                            else chooseApproval(value);
                          }}
                        />
                        <FieldHelp
                          label={translate(locale, "Agent mode")}
                          help={translate(
                            locale,
                            "Ask me leaves approvals to you. A reviewer can decide for you, while Full access skips routine prompts in this chat. Plan mode explores the task without writing files or running commands.",
                          )}
                        />
                      </>
                    )}
                    <div className="agent-composer-actions">
                      <ComposerModelPicker
                        locale={locale}
                        models={models}
                        selectedModel={selectedModel}
                        reasoning={reasoning}
                        disabled={busy || readOnly}
                        onModel={({ providerId, id: model }) => {
                          setSelected(JSON.stringify([providerId, model]));
                          setReasoning("default");
                          persistChoice({
                            providerId,
                            model,
                            reasoning: "default",
                          });
                        }}
                        onReasoning={(value) => {
                          setReasoning(value);
                          persistChoice({ reasoning: value });
                        }}
                      />
                      {active && (
                        <Tooltip content={t("stop")}>
                          <Button
                            className="agent-composer-submit"
                            view={prompt.trim() ? "flat-secondary" : "action"}
                            size="m"
                            aria-label={t("stop")}
                            disabled={readOnly || busy}
                            onClick={() =>
                              void action(async () => {
                                await api.request(
                                  "/runs/" + active.id + "/cancel",
                                  "POST",
                                );
                                if (id) await load(id);
                              })
                            }
                          >
                            <Icon data={CircleStop} />
                          </Button>
                        </Tooltip>
                      )}
                      {dictation.button}
                      {(!active || Boolean(prompt.trim())) && (
                        <Tooltip
                          content={
                            active && !isCompactionPrompt
                              ? followupLabel
                              : t("send")
                          }
                        >
                          <Button
                            className="agent-composer-submit"
                            view="action"
                            size="m"
                            aria-label={
                              active && !isCompactionPrompt
                                ? followupLabel
                                : t("send")
                            }
                            disabled={
                              readOnly ||
                              busy ||
                              dictation.active ||
                              prompt.length > 32000 ||
                              Boolean(queueSubmission.pending) ||
                              !modelAvailable ||
                              approvalUnavailable ||
                              !prompt.trim()
                            }
                            onClick={() => void send(prompt)}
                          >
                            <Icon data={ArrowUp} />
                          </Button>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                )}
              </Flex>
            </Card>
            <Flex
              gap="spacing-1"
              wrap="wrap"
              alignItems="center"
              justifyContent="space-between"
              className="composer-utilities"
            >
              {" "}
              {codeEnabled && (
                <Flex alignItems="center">
                  <Menu
                    trigger={
                      <Button
                        view="flat"
                        disabled={busy || Boolean(active) || readOnly}
                        aria-label={
                          translate(locale, "Work in: ") + targetLabel
                        }
                      >
                        <span
                          className="agent-target-label"
                          title={targetLabel}
                        >
                          {translate(locale, "Work in: ") + targetLabel}
                        </span>
                        <Icon data={ChevronDown} />
                      </Button>
                    }
                  >
                    <Menu.Item
                      selected={!localTarget}
                      disabled={
                        Boolean(snapshot?.runs.length) || Boolean(active)
                      }
                      onClick={() => void chooseTarget(false)}
                    >
                      {translate(locale, "Runóza server")}
                    </Menu.Item>
                    {window.runozaDesktop && (
                      <Menu.Item
                        selected={localTarget}
                        disabled={
                          Boolean(snapshot?.runs.length) || Boolean(active)
                        }
                        onClick={() => void chooseTarget(true)}
                      >
                        {translate(locale, "Local · choose folder…")}
                      </Menu.Item>
                    )}
                    {localTarget && !window.runozaDesktop && (
                      <Menu.Item selected disabled>
                        {targetLabel}
                      </Menu.Item>
                    )}
                    {Boolean(snapshot?.runs.length) && (
                      <Menu.Item disabled>
                        {translate(
                          locale,
                          "Start a new conversation to change location",
                        )}
                      </Menu.Item>
                    )}
                    <Menu.Divider />
                    <Menu.Item onClick={() => void openWorkspace()}>
                      {translate(locale, "Open workspace")}
                    </Menu.Item>
                  </Menu>
                  <FieldHelp
                    label={translate(locale, "Work in")}
                    help={translate(
                      locale,
                      "Choose where commands run before the first run. A local folder requires the desktop app and uses your OS permissions. Start a new chat to change location later.",
                    )}
                  />
                </Flex>
              )}
              <Flex gap="spacing-1" wrap="wrap" alignItems="center">
                {" "}
                <ContextMeter
                  key={(active ?? lastRun)?.id ?? "empty"}
                  run={active ?? lastRun}
                  locale={locale}
                  configuredWindow={selectedModel?.contextLength}
                  sameModel={Boolean(
                    (active ?? lastRun) &&
                      selectedModel?.id === (active ?? lastRun)?.model &&
                      selectedModel?.providerId ===
                        (active ?? lastRun)?.provider_id,
                  )}
                  disabled={readOnly || busy || !modelAvailable}
                  onCompact={
                    id
                      ? () => {
                          void send("/compaction", undefined, undefined, {
                            preserveDraft: true,
                          });
                        }
                      : undefined
                  }
                />
                {id &&
                  (waitingForLater ||
                    queueSubmission.pending?.uncertain ||
                    queueSubmission.error) && (
                    <ConversationQueuePanel
                      key={id}
                      api={api}
                      id={id}
                      locale={locale}
                      readOnly={readOnly}
                      queue={queue}
                      submission={queueSubmission}
                      selection={modelAvailable ? queueSelection : undefined}
                    />
                  )}
              </Flex>
            </Flex>
            <Flex justifyContent="center" paddingBlockStart="spacing-2">
              <Text variant="caption-2" color="secondary">
                {t("disclaimer")}
              </Text>
              {lastRun?.usage && lastRun.usage.reported !== false && (
                <Tooltip
                  content={t("tokens") + ": " + lastRun.usage.totalTokens}
                >
                  <Text variant="caption-2" color="secondary">
                    {" "}
                    · {t("tokens")}:{" "}
                    {new Intl.NumberFormat(locale).format(
                      lastRun.usage.totalTokens,
                    )}
                  </Text>
                </Tooltip>
              )}
            </Flex>
          </Box>
          <ExtensionPicker
            api={api}
            locale={locale}
            projectId={scopeProject}
            conversationId={id ?? initialChat}
            workspace={codeEnabled}
            disabled={readOnly}
            onTry={(item, example) => {
              if (item.kind === "skill" && item.versionId)
                setSkillVersionIds((ids) => [
                  ...new Set([...ids, item.versionId!]),
                ]);
              if (item.kind === "mcp")
                setMcpConnectionIds((ids) => [...new Set([...ids, item.id])]);
              setPrompt((text) =>
                text.trim() ? text + "\n\n" + example : example,
              );
              requestAnimationFrame(() => promptControl.current?.focus());
            }}
            selection={{
              kind: extensionKind,
              onClose: () => setExtensionKind(null),
            }}
          />
          <Dialog
            open={confirmFullAccess}
            onOpenChange={setConfirmFullAccess}
            maxWidth="s"
          >
            <Dialog.Header caption={fullAccessLabel} />
            <Dialog.Body>
              <Alert
                theme="warning"
                message={translate(
                  locale,
                  "Full access will apply to this and new chats until you change the mode. The agent can execute commands and invoke available tools without confirmation. In a local workspace, commands run on your computer.",
                )}
              />
            </Dialog.Body>
            <Dialog.Footer
              textButtonCancel={translate(locale, "Cancel")}
              textButtonApply={translate(locale, "Enable full access")}
              propsButtonApply={{ disabled: busy }}
              onClickButtonCancel={() => setConfirmFullAccess(false)}
              onClickButtonApply={() => chooseApproval("full")}
            />
          </Dialog>
          <Dialog
            open={showFiles}
            maxWidth="l"
            onOpenChange={(open) => {
              if (!uploading) setShowFiles(open);
            }}
          >
            <Dialog.Header caption={rt("attachments")} />
            <Dialog.Body>
              {(!id || snapshot) && (
                <FilesPanel
                  key={scopeProject + ":" + (id ?? "new")}
                  api={api}
                  locale={locale}
                  onExpired={onExpired}
                  projectId={scopeProject}
                  readOnly={readOnly}
                  selected={fileIds}
                  onSelect={setFileIds}
                  onUploading={setUploading}
                />
              )}
            </Dialog.Body>
            <Dialog.Footer
              textButtonApply={
                translate(locale, "Done") +
                (fileIds.length ? ` (${fileIds.length})` : "")
              }
              propsButtonApply={{ disabled: uploading }}
              onClickButtonApply={() => setShowFiles(false)}
            />
          </Dialog>
          {moving && id && (
            <MoveConversation
              api={api}
              locale={locale}
              id={id}
              source={scopeProject}
              projects={projects}
              onClose={() => move(false)}
              onMoved={() => {
                move(false);
                setFileIds([]);
                setCollection("");
                setSearchProject(false);
                void action(async () => {
                  await Promise.all([
                    load(id),
                    list(),
                    onProjectsChange?.(),
                    api
                      .request<{ projects: ProjectView[] }>("/projects")
                      .then((result) => setProjects(result.projects)),
                  ]);
                });
              }}
            />
          )}
          <Dialog
            open={dialog !== null}
            onOpenChange={(open) => {
              if (!open) setDialog(null);
            }}
          >
            <Dialog.Header
              caption={t(
                dialog === "rename"
                  ? "rename"
                  : dialog === "delete"
                    ? "remove"
                    : "branch",
              )}
            />
            <Dialog.Body>
              {error && <Alert theme="danger" message={t(error)} />}
              {dialog === "delete" ? (
                <Text>{t("removeHint")}</Text>
              ) : dialog === "edit" ? (
                <div className="stack">
                  <Text>{t("branchHint")}</Text>
                  <TextArea
                    minRows={5}
                    aria-label={t("prompt")}
                    value={draft}
                    onUpdate={setDraft}
                    controlProps={{ maxLength: 32000 }}
                  />
                </div>
              ) : (
                <>
                  <FieldLabel
                    label={t("title")}
                    help={translate(
                      locale,
                      "Choose a name for the chat list. Project members can see it. Messages stay unchanged.",
                    )}
                  />
                  <TextInput
                    aria-label={t("title")}
                    value={draft}
                    onUpdate={setDraft}
                    controlProps={{ maxLength: 200 }}
                  />
                </>
              )}
            </Dialog.Body>
            <Dialog.Footer
              textButtonCancel={t("cancel")}
              textButtonApply={t(dialog === "delete" ? "remove" : "save")}
              loading={busy}
              propsButtonApply={{
                disabled: dialog !== "delete" && !draft.trim(),
              }}
              onClickButtonCancel={() => setDialog(null)}
              onClickButtonApply={() => {
                if (dialog === "edit") {
                  void send(draft, undefined, editing?.parent_id ?? null).then(
                    (v) => {
                      if (v !== false) setDialog(null);
                    },
                  );
                } else
                  void action(async () => {
                    if (!id) return;
                    if (dialog === "delete") {
                      await api.request("/conversations/" + id, "DELETE");
                      setId(null);
                      setSnapshot(null);
                      selectConversation(null);
                    } else {
                      await api.request("/conversations/" + id, "PATCH", {
                        title: draft,
                      });
                      await load(id);
                    }
                    await list();
                    setDialog(null);
                  });
              }}
            />
          </Dialog>
        </div>
        {infoOpen && (
          <ConversationInfo
            api={api}
            snapshot={snapshot}
            selectedModel={selectedModel}
            locale={locale}
            onClose={() => {
              setInfoOpen(false);
              infoTrigger.current?.focus();
            }}
          />
        )}
        {panelOpen && id && (
          <CodeWorkspace
            desktopId={snapshot?.conversation.desktop_workspace_id ?? null}
            key={id}
            api={api}
            conversationId={id}
            guardKeyRef={fileGuard}
            reviewRun={lastRun?.mode === "code" ? lastRun : undefined}
            locale={locale}
            onClose={() => {
              setPanelOpen(false);
              panelTrigger.current?.focus();
            }}
          />
        )}
        {browserBridge && browserOpen && id && !readOnly && (
          <BrowserPanel
            key={id}
            bridge={browserBridge}
            conversationId={id}
            locale={locale}
            enableAgent={codeEnabled}
            onGrant={setBrowserGrant}
            onClose={() => {
              closeBrowser();
              browserTrigger.current?.focus();
            }}
            api={api}
          />
        )}
      </div>
    </RevisionComposerContext.Provider>
  );
}
