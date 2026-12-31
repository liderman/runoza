import { russianLabels } from "./ru-locales.ts";
import { afterEach, expect, test, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { createIdentityClient } from "../../packages/api-client/src/index";
import { useDictation } from "../../packages/app/src/Dictation";
import { NavigationGuard } from "../../packages/app/src/NavigationGuard";
import { AssistantSettings } from "../../packages/app/src/AssistantSettings";

const media = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (media) Object.defineProperty(navigator, "mediaDevices", media);
  else Reflect.deleteProperty(navigator, "mediaDevices");
});
function setup(locale: "ru" | "en" = "en", theme: "light" | "dark" = "dark") {
  const stop = vi.fn();
  const stream = { getTracks: () => [{ stop }] };
  let accept!: (s: typeof stream) => void, reject!: (error: Error) => void;
  const permission = new Promise<typeof stream>((resolve, deny) => {
    accept = resolve;
    reject = deny;
  });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: () => permission },
  });
  const calls: string[] = [];
  const onText = vi.fn();
  class Recorder {
    static isTypeSupported = (v: string) => v.includes("webm");
    state = "inactive";
    ondataavailable!: (e: { data: Blob }) => void;
    onstop!: () => void;
    start() {
      this.state = "recording";
      this.ondataavailable({ data: new Blob(["first"]) });
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable({ data: new Blob(["last"]) });
      this.onstop();
    }
  }
  vi.stubGlobal("MediaRecorder", Recorder);
  const api = createIdentityClient(
    "https://example.test",
    async (url, options) => {
      const path = new URL(String(url)).pathname.slice(7);
      calls.push(options?.method + " " + path);
      if (path.endsWith("finish")) {
        expect(JSON.parse(String(options?.body))).toEqual({ chunks: 2 });
        return Response.json({ text: "Hello!" });
      }
      return Response.json({ id: "r" });
    },
  );
  function Harness({ chat }: { chat: string }) {
    const d = useDictation(api, locale, chat, false, onText);
    return (
      <ThemeProvider theme={theme}>
        {d.error}
        {d.bar ?? d.button}
      </ThemeProvider>
    );
  }
  const view = render(<Harness chat="first" />);
  return {
    calls,
    onText,
    stop,
    permit: () => accept(stream),
    deny: () => reject(new DOMException("blocked", "NotAllowedError")),
    navigate: () => view.rerender(<Harness chat="second" />),
  };
}
for (const [locale, theme] of [
  ["ru", "dark"],
  ["en", "light"],
] as const) {
  test(`dictation ${locale} ${theme} waits for permission, streams before Done, includes the last blob`, async () => {
    const user = userEvent.setup();
    const recording = setup(locale, theme);
    await user.click(
      screen.getByRole("button", {
        name: locale === "ru" ? russianLabels["Dictate"] : "Dictate",
      }),
    );
    expect(screen.getByRole("button").getAttribute("aria-busy")).toBe("true");
    await act(async () => recording.permit());
    await waitFor(() =>
      expect(recording.calls).toEqual([
        "POST /dictation",
        "PUT /dictation/r/0",
      ]),
    );
    expect(document.querySelectorAll(".dictation-level rect").length).toBe(80);
    await user.click(
      screen.getByRole("button", {
        name: locale === "ru" ? russianLabels["Done"] : "Done",
      }),
    );
    await waitFor(() =>
      expect(recording.onText).toHaveBeenCalledWith("Hello!"),
    );
    expect(recording.stop).toHaveBeenCalledOnce();
    expect(recording.calls.slice(2)).toEqual([
      "PUT /dictation/r/1",
      "POST /dictation/r/finish",
    ]);
  });
}
test("a late microphone grant after navigation releases the stream", async () => {
  const recording = setup();
  await userEvent.click(screen.getByRole("button"));
  recording.navigate();
  await act(async () => recording.permit());
  expect(recording.stop).toHaveBeenCalledOnce();
  expect(recording.calls).toEqual(["POST /dictation", "DELETE /dictation/r"]);
  expect(recording.onText).not.toHaveBeenCalled();
});
test("cancelling never transcribes", async () => {
  const recording = setup();
  await userEvent.click(screen.getByRole("button"));
  await act(async () => recording.permit());
  await userEvent.click(
    screen.getByRole("button", { name: "Cancel dictation" }),
  );
  expect(recording.stop).toHaveBeenCalledOnce();
  expect(recording.calls.at(-1)).toBe("DELETE /dictation/r");
  expect(recording.onText).not.toHaveBeenCalled();
});
test("microphone denial restores the mic and explains how to retry", async () => {
  const recording = setup();
  await userEvent.click(screen.getByRole("button"));
  await act(async () => recording.deny());
  expect(await screen.findByText(/Allow microphone access/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Dictate" })).toBeTruthy();
  expect(recording.calls.at(-1)).toBe("DELETE /dictation/r");
});
test("assistant settings save an independent transcription model", async () => {
  const user = userEvent.setup();
  let stored: Record<string, unknown> = {
    title_mode: "off",
    max_agent_steps: 96,
    max_parallel_runs: 10,
  };
  const api = createIdentityClient(
    "https://example.test",
    async (_url, options) => {
      if (options?.method === "PUT") stored = JSON.parse(String(options.body));
      return Response.json({
        settings: stored,
        models: [],
        dictationProviders: [
          { id: "router", kind: "openrouter", name: "OpenRouter" },
          { id: "local", kind: "compatible", name: "LiteLLM" },
        ],
      });
    },
  );
  render(
    <ThemeProvider theme="light">
      <NavigationGuard>
        <AssistantSettings api={api} locale="en" />
      </NavigationGuard>
    </ThemeProvider>,
  );
  await user.click(await screen.findByLabelText("Speech recognition provider"));
  await user.click(await screen.findByText("OpenRouter"));
  const field = (await screen.findByLabelText(
    "Speech recognition model",
  )) as HTMLInputElement;
  expect(field.value).toBe("openai/whisper-large-v3-turbo");
  await user.clear(field);
  await user.type(field, "openai/whisper-1");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(stored.dictation_model).toBe("openai/whisper-1"));
  expect(stored.dictation_provider_id).toBe("router");
});

test("the time limit stops the microphone and waits for explicit Done before transcription", async () => {
  const recording = setup();
  await userEvent.click(screen.getByRole("button"));
  await act(async () => recording.permit());
  const later = Date.now() + 601000;
  vi.spyOn(Date, "now").mockReturnValue(later);
  await screen.findByText("10 min limit", {}, { timeout: 2500 });
  expect(recording.stop).toHaveBeenCalledOnce();
  expect(recording.calls.at(-1)).toBe("PUT /dictation/r/1");
  expect(recording.onText).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(recording.onText).toHaveBeenCalledWith("Hello!"));
});
