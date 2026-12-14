import type { locales } from "./locales";
import {
  Boxes,
  ShieldCheck,
  ScanEye,
  FolderSearch,
  Users,
  Monitor,
  Clock3,
  Globe,
  AppWindow,
  MessagesSquare,
  Terminal,
  Workflow,
} from "@lucide/astro";
type Copy = typeof locales.en;
export const features = [
  {
    id: "models",
    doc: "models/",
    icon: Boxes,
    topics: ["team", "development"],
    home: true,
    screen: "models",
  },
  {
    id: "review",
    doc: "review/",
    icon: ShieldCheck,
    topics: ["team", "development"],
    home: true,
    screen: "review",
  },
  {
    id: "captcha",
    doc: "browser/#captcha",
    icon: ScanEye,
    topics: ["research", "development"],
    home: false,
    screen: "browser",
  },
  {
    id: "projects",
    doc: "projects/",
    icon: FolderSearch,
    topics: ["research", "team"],
    home: true,
    screen: null,
  },
  {
    id: "team",
    doc: "team/",
    icon: Users,
    topics: ["team"],
    home: true,
    screen: null,
  },
  {
    id: "desktop",
    doc: "desktop/",
    icon: Monitor,
    topics: ["development", "team"],
    home: true,
    screen: null,
  },
  {
    id: "schedules",
    doc: "schedules/",
    icon: Clock3,
    topics: ["team"],
    home: true,
    screen: null,
  },
  {
    id: "browser",
    doc: "browser/",
    icon: Globe,
    topics: ["research", "development"],
    home: false,
    screen: null,
  },
  {
    id: "computer-use",
    doc: "browser/#computer-use",
    icon: AppWindow,
    topics: ["development"],
    home: false,
    screen: null,
  },
  {
    id: "chat",
    doc: "chat/",
    icon: MessagesSquare,
    topics: ["research"],
    home: false,
    screen: null,
  },
  {
    id: "workspace",
    doc: "workspace/",
    icon: Terminal,
    topics: ["development"],
    home: false,
    screen: null,
  },
  {
    id: "extensions",
    doc: "extensions/",
    icon: Workflow,
    topics: ["development"],
    home: false,
    screen: null,
  },
] satisfies {
  id: keyof Copy["items"];
  doc: string;
  icon: typeof Boxes;
  topics: (keyof Copy["filters"])[];
  home: boolean;
  screen: keyof Copy["screens"] | null;
}[];
export const screens = {
  chat: MessagesSquare,
  models: Boxes,
  review: ShieldCheck,
  browser: Globe,
} satisfies Record<keyof Copy["screens"], typeof Boxes>;
export const screenshot = (
  key: keyof Copy["screens"],
  lang: keyof typeof locales,
) => "/" + key + "-" + lang + ".webp";
