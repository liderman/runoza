import { addLanguageKeysets } from "@gravity-ui/uikit/i18n";
import { translatedLabels } from "./language.ts";
import { Button, Select, Tooltip } from "@gravity-ui/uikit";
import type { Ref } from "react";
import { languages, type Language } from "./language.ts";

const names = {
  en: "Language",
  ru: "Язык",
  es: "Idioma",
  "pt-br": "Idioma",
  "zh-cn": "语言",
  ja: "言語",
  ar: "اللغة",
};
const options = Object.entries(languages).map(([value, label]) => ({
  value,
  content: <bdi lang={value}>{label}</bdi>,
}));

export function LanguagePicker({
  locale,
  onChange,
  compact = false,
  disabled = false,
}: {
  locale: Language;
  onChange: (locale: Language) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const title = names[locale] + " · " + languages[locale];
  return (
    <Select
      value={[locale]}
      options={options}
      disabled={disabled}
      popupWidth="fit"
      onUpdate={([value]) => {
        if (value && Object.hasOwn(languages, value))
          onChange(value as Language);
      }}
      renderControl={({ triggerProps, ref }) => (
        <Tooltip content={title}>
          <Button
            {...triggerProps}
            ref={ref as Ref<HTMLButtonElement>}
            disabled={disabled}
            view={compact ? "flat" : "normal"}
            aria-label={title}
          >
            {compact ? locale.slice(0, 2).toUpperCase() : languages[locale]}
          </Button>
        </Tooltip>
      )}
    />
  );
}

// Gravity ships English and Russian. Register the built-in controls used by the app.
const controls = {
  Tabs: { label_more: "More" },
  Toaster: { "label_close-button": "Close" },
  UserLabel: { "label_remove-button": "Remove" },
  Drawer: { close: "Close" },
  Pagination: {
    button_previous: "Previous",
    button_next: "Next",
    button_first: "First",
    "label_input-placeholder": "Page #",
    "label_page-of": "of",
    label_select_size: "Select page size",
  },
  Popup: { close: "Close" },
  ClipboardButton: { startCopy: "Copy", endCopy: "Copied" },
  ActionsPanel: { label_close: "Close", label_more: "Show more" },
  Alert: { label_close: "Close" },
  Accordion: { label: "Accordion" },
  FileDropZone: {
    "label_title-single": "Drag the file here or select it",
    "button_select-file-single": "Select a file",
    "label_title-multiple": "Drag the files here or select them",
    "button_select-file-multiple": "Select files",
  },
  DefinitionList: { label_note: "Note" },
  Dialog: { close: "Close dialog" },
  NumberInput: { label_increment: "Increment", label_decrement: "Decrement" },
  Select: {
    label_clear: "Clear",
    "label_show-error-info": "Show popup with error info",
    label_filter: "Filter",
  },
  Modal: { close: "Close" },
  FilePreview: { "label_image-preview-error": "Failed to load image" },
  Breadcrumbs: { breadcrumbs: "Breadcrumbs", label_more: "Show more" },
};
for (const lang of Object.keys(languages) as Language[]) {
  if (lang === "en" || lang === "ru") continue;
  addLanguageKeysets(
    lang,
    Object.fromEntries(
      Object.entries(controls).map(([name, labels]) => [
        name,
        translatedLabels(lang, labels),
      ]),
    ),
  );
}
