export interface DesktopFolder {
  id: string;
  deviceId: string;
  name: string;
  path: string;
}
export interface DesktopBrowserTab {
  id: string;
  url: string;
  title: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  httpStatus?: number | null;
  error: string | null;
}
export interface DesktopBrowserState extends DesktopBrowserTab {
  conversationId: string;
  grantId: string | null;
  activeTabId?: string | null;
  tabs?: DesktopBrowserTab[];
}
export interface DesktopBrowser {
  readonly interactions?: true;
  readonly controls?: true;
  readonly scoped?: true;
  open(conversationId: string): Promise<DesktopBrowserState>;
  prepare?(conversationId: string): Promise<string | null>;
  prepareRun?(
    conversationId: string,
  ): Promise<{ grantId: string | null; captchaEnabled?: boolean }>;
  dismiss?(conversationId: string): Promise<void>;
  tabAction?(
    id: string,
    command: "open" | "select" | "close",
    tabId?: string,
  ): Promise<DesktopBrowserState>;
  bounds(
    id: string,
    rect: { x: number; y: number; width: number; height: number } | null,
  ): Promise<void>;
  close(id: string): Promise<void>;
  shared(id: string, enabled: boolean): Promise<DesktopBrowserState>;
  userAction(
    id: string,
    command: "navigate" | "back" | "forward" | "reload",
    argument?: string,
    tabId?: string,
  ): Promise<void>;
  previewHtml?(
    conversationId: string,
    html: string,
    external: boolean,
  ): Promise<void>;
  openExternal?(id: string, url: string): Promise<void>;
  setCaptcha?(id: string, tabId: string, enabled: boolean): Promise<void>;
  onState(listener: (state: DesktopBrowserState) => void): () => void;
  onReveal?(listener: (conversationId: string) => void): () => void;
}
export interface ComputerAccess {
  visual?: boolean;
  count?: number;
  label: string;
  control: boolean;
  grant: string;
  expires: number;
}
export interface DesktopBridge {
  readonly computer?: {
    screenResume?(
      id: string,
    ): Promise<{ run: string; granted: boolean } | null>;
    clearScreenResume?(id: string): Promise<void>;
    permissions?(): Promise<{ accessibility: boolean; screen: boolean }>;
    openSettings?(
      kind: "accessibility" | "screen",
      locale: "ru" | "en",
    ): Promise<void>;
    prepare?(
      id: string,
      locale: string,
    ): Promise<{ grant: string; control: false; canRequest: true } | null>;
    start(id: string, locale: string): Promise<ComputerAccess | null>;
    state(id: string): Promise<ComputerAccess | null>;
    close(): Promise<void>;
    onWindow?(callback: (state: ComputerAccess) => void): () => void;
    onClose(callback: () => void): () => void;
  };
  readonly browser?: DesktopBrowser;
  readonly platform?: string;
  status(): Promise<{
    deviceId?: string;
    server: string;
    code?: string;
    platform?: string;
  }>;
  connect(server: string): Promise<unknown>;
  localExtensions(): Promise<{
    skills: {
      id: string;
      name: string;
      description: string;
      scope: string;
      workspaceId?: string;
      path: string;
      digest: string;
      fileCount: number;
    }[];
    mcp: {
      id: string;
      name: string;
      scope: string;
      transport: "http" | "stdio";
      command?: string[];
      endpoint?: string;
      allowedTools: string[];
      envRefs: Record<string, string>;
      enabled: boolean;
      cwd: string;
      source: string;
    }[];
    errors: { source: string; code: string }[];
  }>;
  readLocalSkill(id: string): Promise<{ path: string; base64: string }[]>;
  chooseFolder(): Promise<DesktopFolder | null>;
}
declare global {
  interface Window {
    runozaDesktop?: DesktopBridge;
  }
}
