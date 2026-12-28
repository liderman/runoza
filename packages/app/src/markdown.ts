import type { MarkdownRenderer } from "@gravity-ui/aikit";
import type { ComponentProps } from "react";

// Markdown from models and skill authors is untrusted. Keep HTML sanitization
// on, but drop styles entirely so Diplodoc never needs to parse them with Cheerio.
export const markdownOptions = {
  allowHTML: false,
  disableLiquid: true,
  enableMarkdownAttrs: false,
  needToSanitizeHtml: true,
  sanitizeOptions: {
    disableStyleSanitizer: true,
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      code: ["class"],
      pre: ["class"],
      span: ["class"],
      div: ["class"],
      ol: ["start"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
  },
} satisfies NonNullable<
  ComponentProps<typeof MarkdownRenderer>["transformOptions"]
>;
