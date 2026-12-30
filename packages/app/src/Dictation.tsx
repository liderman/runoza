import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Icon, Spin, Text, Tooltip } from "@gravity-ui/uikit";
import { Microphone, Xmark } from "@gravity-ui/icons";
import type { IdentityClient } from "@runoza/api-client";

const formats = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/webm",
];
const maxSeconds = 600;
type Phase = "idle" | "starting" | "recording" | "ready" | "finishing";
type Capture = {
  cancel: () => void;
  finish: () => void;
  analyser?: AnalyserNode;
  started: number;
};

function Level({ capture }: { capture: Capture }) {
  const [values, setValues] = useState<number[]>([]);
  useEffect(() => {
    const analyser = capture.analyser;
    if (!analyser) return;
    const samples = new Float32Array(analyser.fftSize);
    const tick = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let energy = 0;
      for (const value of samples) energy += value * value;
      const amplitude = Math.min(1, Math.sqrt(energy / samples.length) * 7);
      setValues((prev) => [...prev.slice(-79), amplitude]);
    }, 60);
    return () => clearInterval(tick);
  }, [capture]);
  return (
    <svg
      className="dictation-level"
      viewBox="0 0 320 28"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {Array.from({ length: 80 }, (_, i) => {
        const h = 2 + 24 * (values[i + values.length - 80] ?? 0);
        return (
          <rect
            key={i}
            x={i * 4}
            y={14 - h / 2}
            width="2.5"
            height={h}
            rx="1.25"
          />
        );
      })}
    </svg>
  );
}

export function useDictation(
  api: IdentityClient,
  locale: Language,
  draftKey: string,
  disabled: boolean,
  onText: (text: string) => void,
) {
  const s = (ru: string, en: string) =>
    locale === "ru" ? ru : translate(locale, en);
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const ref = useRef<Capture | null>(null);
  const onResult = useRef(onText);
  onResult.current = onText;
  useEffect(() => {
    setPhase("idle");
    setError("");
    const cancel = () => ref.current?.cancel();
    window.addEventListener("pagehide", cancel);
    return () => {
      window.removeEventListener("pagehide", cancel);
      cancel();
    };
  }, [draftKey, api]);
  useEffect(() => {
    if (disabled) ref.current?.cancel();
  }, [disabled]);
  const start = async () => {
    if (ref.current || disabled) return;
    setError("");
    const mime =
      typeof MediaRecorder !== "undefined" &&
      formats.find((f) => MediaRecorder.isTypeSupported(f));
    if (!mime || !navigator.mediaDevices?.getUserMedia) {
      setError(
        s(
          "Микрофон недоступен. Откройте чат по HTTPS или в приложении с поддержкой записи.",
          "Microphone unavailable. Open the chat over HTTPS or in an app with recording support.",
        ),
      );
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    let path = "",
      chunks = 0;
    let stream: MediaStream | undefined,
      recorder: MediaRecorder | undefined,
      context: AudioContext | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let queue = Promise.resolve();
    let finishing = false,
      limitReached = false,
      ready = false;
    const release = () => {
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      stream = undefined;
      void context?.close().catch(() => {});
      context = undefined;
    };
    const close = (message = "", completed = false) => {
      if (signal.aborted) return;
      controller.abort();
      ref.current = null;
      if (recorder?.state === "recording") recorder.stop();
      release();
      if (path && !completed) void api.request(path, "DELETE").catch(() => {});
      setPhase("idle");
      setError(message);
    };
    const failed = (e?: unknown) => {
      const code = e instanceof Error ? e.message : "";
      if (code === "DICTATION_DISABLED")
        close(
          s(
            "Диктовка отключена. Выберите провайдера в настройках ассистента.",
            "Dictation is off. Choose a provider in assistant settings.",
          ),
        );
      else if (
        (e instanceof Error || e instanceof DOMException) &&
        ["NotAllowedError", "SecurityError"].includes(e.name)
      )
        close(
          s(
            "Разрешите доступ к микрофону в настройках браузера или системы.",
            "Allow microphone access in browser or system settings.",
          ),
        );
      else if (
        (e instanceof Error || e instanceof DOMException) &&
        ["NotFoundError", "NotReadableError"].includes(e.name)
      )
        close(
          s(
            "Не удалось включить микрофон. Проверьте подключение устройства.",
            "Could not start the microphone. Check your audio device.",
          ),
        );
      else if (code === "RECORDING_EXPIRED")
        close(
          s(
            "Срок хранения записи истёк. Продиктуйте сообщение ещё раз.",
            "Recording expired. Please dictate again.",
          ),
        );
      else if (code === "DICTATION_CHANGED")
        close(
          s(
            "Настройки диктовки изменились. Запись не отправлена провайдеру.",
            "Dictation settings changed. No audio was sent to the provider.",
          ),
        );
      else if (code === "AUDIO_LIMIT")
        close(
          s(
            "Запись слишком большая. Попробуйте более короткую фразу.",
            "Recording too large. Try a shorter message.",
          ),
        );
      else
        close(
          s(
            "Не удалось распознать речь. Проверьте подключение и модель диктовки.",
            "Could not transcribe speech. Check your connection and dictation model.",
          ),
        );
    };
    const transcribe = () => {
      void queue
        .then(async () => {
          if (signal.aborted) return;
          const { text } = await api.request<{ text: string }>(
            path + "/finish",
            "POST",
            { chunks },
            { signal },
          );
          if (signal.aborted) return;
          close(
            text
              ? ""
              : s(
                  "Речь не обнаружена. Попробуйте ещё раз.",
                  "No speech detected. Please try again.",
                ),
            true,
          );
          if (text) onResult.current(text);
        })
        .catch(failed);
    };
    const capture: Capture = {
      started: 0,
      cancel: () => close(),
      finish: () => {
        if (
          finishing ||
          signal.aborted ||
          !recorder ||
          (!ready && recorder.state !== "recording")
        )
          return;
        finishing = true;
        setPhase("finishing");
        if (ready) transcribe();
        else {
          recorder.stop();
          release();
        }
      },
    };
    ref.current = capture;
    setPhase("starting");
    setSeconds(0);
    try {
      // Create the meter in the click gesture for browsers with autoplay restrictions.
      if (typeof AudioContext !== "undefined") {
        context = new AudioContext();
        void context.resume().catch(() => {});
      }
      const { id } = await api.request<{ id: string }>(
        "/dictation",
        "POST",
        { mime: mime.split(";")[0] },
        { signal },
      );
      path = "/dictation/" + id;
      if (signal.aborted) {
        void api.request(path, "DELETE").catch(() => {});
        return;
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      if (signal.aborted) {
        release();
        return;
      }
      if (context) {
        capture.analyser = context.createAnalyser();
        capture.analyser.fftSize = 1024;
        context.createMediaStreamSource(stream).connect(capture.analyser);
      }
      recorder = new MediaRecorder(stream, {
        mimeType: mime,
        audioBitsPerSecond: 64000,
      });
      recorder.onerror = () => failed();
      recorder.ondataavailable = ({ data }) => {
        if (!data.size || signal.aborted) return;
        // A sleeping browser may deliver several timeslices as one large blob.
        for (let offset = 0; offset < data.size; offset += 512 * 1024) {
          const blob = data.slice(offset, offset + 512 * 1024);
          const index = chunks++;
          queue = queue
            .then(async () => {
              if (!signal.aborted)
                await api.request(path + "/" + index, "PUT", blob, { signal });
            })
            .catch(failed);
        }
      };
      recorder.onstop = () => {
        if (signal.aborted) return;
        if (limitReached && !finishing && chunks) {
          ready = true;
          setPhase("ready");
          return;
        }
        if (!finishing || !chunks) {
          failed();
          return;
        }
        transcribe();
      };
      recorder.start(1000);
      capture.started = Date.now();
      setPhase("recording");
      timer = setInterval(() => {
        const elapsed = Math.floor((Date.now() - capture.started) / 1000);
        setSeconds(Math.min(maxSeconds, elapsed));
        if (elapsed >= maxSeconds && recorder?.state === "recording") {
          limitReached = true;
          recorder.stop();
          release();
        }
      }, 500);
    } catch (e) {
      failed(e);
    }
  };
  const cancel = s("Отменить диктовку", "Cancel dictation");
  const label = s("Диктовать", "Dictate");
  const starting = phase === "starting";
  const active = phase !== "idle";
  return {
    active,
    error: error && (
      <Alert theme="warning" message={error} onClose={() => setError("")} />
    ),
    button: (
      <Tooltip content={starting ? cancel : label}>
        <Button
          className="agent-composer-submit"
          view="flat-secondary"
          size="m"
          disabled={disabled}
          aria-label={starting ? cancel : label}
          aria-busy={starting}
          onClick={() => (starting ? ref.current?.cancel() : void start())}
        >
          {starting ? <Spin size="xs" /> : <Icon data={Microphone} size={18} />}
        </Button>
      </Tooltip>
    ),
    bar:
      ref.current &&
      (phase === "recording" || phase === "ready" || phase === "finishing") ? (
        <div className="agent-composer-toolbar dictation-bar">
          <Tooltip content={cancel}>
            <Button
              view="flat-secondary"
              aria-label={cancel}
              onClick={() => ref.current?.cancel()}
            >
              <Icon data={Xmark} />
            </Button>
          </Tooltip>
          {phase !== "finishing" ? (
            <>
              <Text className="dictation-time">
                {Math.floor(seconds / 60)}:
                {String(seconds % 60).padStart(2, "0")}
              </Text>
              {phase === "ready" ? (
                <Text>{s("Лимит 10 мин", "10 min limit")}</Text>
              ) : (
                <Level capture={ref.current} />
              )}
              <Button view="action" onClick={() => ref.current?.finish()}>
                {s("Готово", "Done")}
              </Button>
            </>
          ) : (
            <>
              <Spin size="s" />
              <span role="status">{s("Распознаю речь…", "Transcribing…")}</span>
            </>
          )}
        </div>
      ) : null,
  };
}
