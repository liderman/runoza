// Trust only URLs returned by successful built-in publications in this run.
// In particular, models occasionally drop one UTF-8 byte in a percent-encoded slug.
export function publicationLinks(text: string, links: Set<string>) {
  for (const link of links) {
    const url = new URL(link);
    const hash = /-([0-9a-f]{20})\/$/.exec(url.pathname)?.[1];
    if (!hash) continue;
    text = text.replace(
      /https?:\/\/[^\s<>()[\]"']+?\/a\/[%\p{L}\p{N}-]+-[a-f0-9]{20}\/?/gu,
      (raw) => {
        if (
          raw.startsWith(url.origin + "/a/") &&
          raw.replace(/\/$/, "").endsWith("-" + hash)
        )
          return link;
        return raw;
      },
    );
    if (!text.includes(link)) text += "\n\n" + link;
  }
  return text;
}
