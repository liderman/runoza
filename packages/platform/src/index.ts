export interface PlatformAdapter {
  readPreference(key: string): string | null;
  writePreference(key: string, value: string): void;
  navigate(url: string): void;
  setLanguage(lang: string): void;
  preferredLanguage: string;
}

export type {
  DesktopBridge,
  ComputerAccess,
  DesktopBrowser,
  DesktopBrowserState,
  DesktopFolder,
} from "./desktop.ts";
