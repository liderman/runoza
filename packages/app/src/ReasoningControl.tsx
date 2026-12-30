import type { Language } from "@runoza/ui/language";
import { translate, localize } from "@runoza/ui/language";
import { FieldHelp } from "@runoza/ui";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Button, Flex, Text } from "@gravity-ui/uikit";
import { reasoningLevels, type ReasoningProfile } from "@runoza/contracts";
import { useEventCallback } from "./useEventCallback.ts";

const labels = localize({
  ru: {
    default: "Авто",
    none: "Выключено",
    minimal: "Минимально",
    low: "Низко",
    medium: "Средне",
    high: "Высоко",
    xhigh: "Очень высоко",
    max: "Максимально",
  },
  en: {
    default: "Auto",
    none: "Off",
    minimal: "Minimal",
    low: "Low",
    medium: "Medium",
    high: "High",
    xhigh: "Very high",
    max: "Maximum",
  },
});

function effortOptions(profile?: ReasoningProfile | null) {
  const levels = reasoningLevels.filter((level) =>
    profile?.levels.includes(level),
  );
  const defaultLevel = levels.find((level) => level === profile?.defaultLevel);
  const options =
    levels.length && !defaultLevel ? (["default", ...levels] as const) : levels;
  return { options, defaultLevel };
}

export function effortLabel(
  profile: ReasoningProfile | null | undefined,
  value: string,
  locale: Language,
) {
  const { options, defaultLevel } = effortOptions(profile);
  if (!options.length) return undefined;
  const level = options.find((option) => option === value);
  return labels[locale][level ?? defaultLevel ?? "default"];
}

export function ReasoningControl({
  profile,
  value,
  onChange,
  locale,
  disabled,
}: {
  profile?: ReasoningProfile | null;
  value: string;
  onChange: (v: string) => void;
  locale: Language;
  disabled: boolean;
}) {
  const titleId = useId();
  const control = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<number>();
  const ru = locale === "ru";
  const { options, defaultLevel } = effortOptions(profile);
  const hasSlider = options.length > 1;
  const effective =
    options.find((option) => option === value) ?? defaultLevel ?? "default";
  const selected = Math.max(
    0,
    options.findIndex((option) => option === effective),
  );
  const index = Math.min(preview ?? selected, options.length - 1);
  const level = options[index] ?? "default";
  const label = labels[locale][level];
  const isMax =
    options.length > 1 && index === options.length - 1 && level !== "none";
  const title = ru
    ? "Усилие рассуждений"
    : translate(locale, "Reasoning effort");
  const commitEffort = useEventCallback((next: number) => {
    setPreview(undefined);
    const option = options[next];
    if (option !== undefined && next !== selected) onChange(option);
  });
  useEffect(() => {
    const input = control.current;
    if (!input) return;
    // Native input events preview movement. Native change commits at the end of a drag.
    const commit = () => commitEffort(input.valueAsNumber);
    input.addEventListener("change", commit);
    return () => input.removeEventListener("change", commit);
  }, [hasSlider, commitEffort]);
  if (!options.length) return null;

  return (
    <Flex className="model-picker-effort" direction="column" gap="spacing-2">
      <Flex
        alignItems="center"
        justifyContent="space-between"
        gap="spacing-2"
        wrap="wrap"
      >
        <Text id={titleId} color="secondary">
          {title}{" "}
          <Text as="span" color="primary">
            {label}
          </Text>
        </Text>
        <FieldHelp
          label={title}
          help={
            ru
              ? "Чем выше уровень, тем больше времени и токенов модель может потратить на обдумывание. «По умолчанию» возвращает настройку модели."
              : translate(
                  locale,
                  "Higher effort may use more time and tokens for reasoning. Default restores the model’s own setting.",
                )
          }
        />
        {value !== "default" && (
          <Button
            size="xs"
            view="flat-secondary"
            disabled={disabled}
            onClick={() => onChange("default")}
          >
            {ru ? "По умолчанию" : translate(locale, "Default")}
          </Button>
        )}
      </Flex>
      {hasSlider && (
        <div
          className="reasoning-slider"
          onDragStart={(event) => event.preventDefault()}
          style={
            {
              "--effort-position": index / (options.length - 1),
            } as CSSProperties
          }
        >
          <div
            className={
              isMax
                ? "reasoning-slider-rail reasoning-slider-rail--max"
                : "reasoning-slider-rail"
            }
            data-min={index === 0}
            aria-hidden="true"
          >
            <div className="reasoning-slider-fill" />
            <div className="reasoning-slider-marks">
              {options.map((option) => (
                <span key={option} />
              ))}
            </div>
          </div>
          <input
            ref={control}
            className="reasoning-slider-control"
            type="range"
            draggable={false}
            value={index}
            min={0}
            max={options.length - 1}
            step={1}
            aria-labelledby={titleId}
            aria-valuetext={label}
            disabled={disabled}
            onChange={(event) => {
              if (event.nativeEvent.type === "input")
                setPreview(event.currentTarget.valueAsNumber);
            }}
          />
        </div>
      )}
    </Flex>
  );
}
