import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Checkbox,
  Dialog,
  Flex,
  Select,
  Text,
  TextArea,
  TextInput,
  useFileInput,
} from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import {
  categoryNames,
  skillCategories,
  skillCategory,
  localizedSkillDescription,
  type LibraryEntry,
  type SkillCategory,
  type SkillDocument,
} from "@runoza/contracts";
import { Field, FieldLabel } from "@runoza/ui";
import { useNavigationGuard, useDirtyGuard } from "./NavigationGuard.tsx";
import { extensionHelp } from "./extension-help-locales.ts";
import { SkillDocumentView, SkillMarkdown } from "./SkillDocumentView.tsx";
import {
  importPackage,
  inspectSkill,
  readPackage,
  type FileData,
} from "./skill-upload.ts";

type Package = { doc: SkillDocument; files: FileData[] };
type Props = {
  api: IdentityClient;
  locale: Language;
  items: LibraryEntry[];
  set: boolean;
  onClose: () => void;
  onPublish: (name: string) => void;
  replace?: { id: string; visibility: string; project_id: string | null };
};
export function SkillPublicationDialog({
  api,
  locale,
  items,
  set,
  onClose,
  onPublish,
  replace,
}: Props) {
  const ru = locale === "ru",
    t = (a: string, b: string) => (ru ? a : translate(locale, b)),
    h = extensionHelp(locale);
  const cache = useQueryClient();
  const guard = useNavigationGuard();
  const [name, setName] = useState(""),
    [description, setDescription] = useState(""),
    [category, choose] = useState<SkillCategory>("General");
  const [query, search] = useState(""),
    [members, select] = useState<string[]>([]),
    [pack, load] = useState<Package>();
  const [reading, read] = useState(false),
    [busy, save] = useState(false),
    [error, showError] = useState("");
  const changed = !!(
    name ||
    description ||
    members.length ||
    category !== "General"
  );
  const key = useDirtyGuard(set && changed, onClose);
  const cancel = () => {
    if (!busy) guard.navigate(onClose, key);
  };
  const categoryLabel = (c: SkillCategory) =>
    ru ? skillCategories[c] : translate(locale, c);
  const words = query.toLowerCase().trim().split(/\s+/);
  const matches = items
    .filter(
      (s) =>
        !s.isSet &&
        s.available &&
        words.every((w) =>
          [
            s.name,
            s.author,
            s.description,
            s.source === "builtin"
              ? translate(locale, localizedSkillDescription(s, locale))
              : s.description,
            s.category,
            categoryLabel(skillCategory(s.category)),
          ]
            .join(" ")
            .toLowerCase()
            .includes(w),
        ),
    )
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const prepare = async (files: File[]) => {
    if (!files.length || reading || busy) return;
    read(true);
    showError("");
    load(undefined);
    try {
      const data = await readPackage(files);
      const doc = inspectSkill(data);
      choose(skillCategory(doc.manifest.category));
      load({ doc, files: data });
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      showError(
        code === "SKILL_MANIFEST_INVALID"
          ? translate(
              locale,
              "Check SKILL.md. Include a YAML header between --- lines with name and description, followed by instructions. Use lowercase letters, digits and single hyphens in the name.",
            )
          : code === "SKILL_MANIFEST_MISSING"
            ? translate(locale, "No SKILL.md found in the selected files.")
            : code === "SKILL_MANIFEST_MULTIPLE"
              ? translate(
                  locale,
                  "Multiple SKILL.md files found. Choose a single skill folder.",
                )
              : code === "SKILL_PACKAGE_LIMIT"
                ? translate(
                    locale,
                    "Use up to 128 files, 10 MiB each and 20 MiB in total.",
                  )
                : translate(
                    locale,
                    "Cannot read the package. Check the ZIP, duplicate paths and files outside the skill folder.",
                  ),
      );
    } finally {
      read(false);
    }
  };
  const zip = useFileInput({ onUpdate: prepare }),
    files = useFileInput({ onUpdate: prepare }),
    folder = useFileInput({ onUpdate: prepare });
  const valid = set
    ? !!(name.trim() && description.trim() && members.length)
    : !!pack;
  async function publish() {
    if (!valid || busy || reading) return;
    save(true);
    showError("");
    try {
      if (set)
        await api.request("/skills/library", "POST", {
          name: name.trim(),
          description: description.trim(),
          members,
          category,
        });
      else if (pack)
        await importPackage(api, pack.files, {
          category,
          visibility:
            replace?.visibility === "personal"
              ? "personal"
              : replace?.visibility === "project"
                ? "project"
                : "organization",
          ...(replace
            ? {
                skillId: replace.id,
                ...(replace.project_id
                  ? { projectId: replace.project_id }
                  : {}),
              }
            : {}),
        });
      await cache.invalidateQueries({ queryKey: ["extensions"] });
      onPublish(pack?.doc.name ?? name.trim());
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      showError(
        translate(
          locale,
          "Could not publish. Check permissions, size and package contents.",
        ) + (/^\w+$/.test(code) ? " (" + code + ")" : ""),
      );
      save(false);
    }
  }
  const input = translate(locale, "Description");
  const fileChoice = translate(locale, "Choose files");
  const folderChoice = translate(locale, "Choose folder");
  return (
    <Dialog
      open
      fullWidth
      maxWidth="l"
      onOpenChange={(v) => {
        if (!v) cancel();
      }}
      hasCloseButton={!busy}
    >
      <Dialog.Header
        caption={
          replace
            ? t(
                ruCopy.SkillPublicationDialog["New skill version"],
                "New skill version",
              )
            : set
              ? translate(locale, "Create set")
              : translate(locale, "Publish skill")
        }
      />
      <Dialog.Body>
        <Flex gap="spacing-3" direction="column" className="skill-document">
          <Text color="secondary">
            {replace
              ? translate(
                  locale,
                  "Upload the complete package for the same audience. Earlier versions remain in history.",
                )
              : translate(
                  locale,
                  "Everyone in this organization can see your publication. Leave out private data and credentials.",
                )}
          </Text>
          {set ? (
            <>
              <Field
                label={t(ruCopy.SkillPublicationDialog.Name, "Name")}
                help={h("setName")}
                maxLength={100}
                value={name}
                onChange={setName}
              />
              <FieldLabel
                label={input + " · Markdown"}
                help={h("description")}
                required
              />
              <TextArea
                minRows={4}
                maxRows={10}
                controlProps={{ "aria-label": input, maxLength: 4000 }}
                placeholder={translate(
                  locale,
                  "When to use this set and how to get started",
                )}
                value={description}
                onUpdate={setDescription}
              />
              {description.trim() && (
                <details>
                  <summary>{translate(locale, "Preview description")}</summary>
                  <SkillMarkdown content={description} />
                </details>
              )}
            </>
          ) : (
            <>
              <Text>
                {translate(
                  locale,
                  "Choose a ZIP, folder or files containing one SKILL.md. Use a ZIP or folder to preserve subdirectories.",
                )}
              </Text>
              <Flex gap="spacing-2" wrap="wrap">
                <input {...zip.controlProps} aria-label="ZIP" accept=".zip" />
                <Button
                  {...zip.triggerProps}
                  disabled={busy || reading}
                  view="outlined-action"
                >
                  {translate(locale, "Choose ZIP")}
                </Button>
                <input
                  {...folder.controlProps}
                  multiple
                  aria-label={folderChoice}
                  ref={(node) => {
                    const ref = folder.controlProps.ref;
                    if (typeof ref === "function") ref(node);
                    else if (ref) ref.current = node;
                    if (node) node.setAttribute("webkitdirectory", "");
                  }}
                />
                <Button {...folder.triggerProps} disabled={busy || reading}>
                  {folderChoice}
                </Button>
                <input
                  {...files.controlProps}
                  multiple
                  aria-label={fileChoice}
                />
                <Button {...files.triggerProps} disabled={busy || reading}>
                  {fileChoice}
                </Button>
              </Flex>
              <Text color="secondary" variant="caption-2">
                {translate(
                  locale,
                  "Up to 128 files, 10 MiB per file, 20 MiB total. Publishing does not run scripts.",
                )}
              </Text>
              {reading && <Text>{translate(locale, "Checking files…")}</Text>}
              {pack && (
                <>
                  <Text variant="header-1">{pack.doc.name}</Text>
                  <SkillMarkdown content={pack.doc.description} />
                </>
              )}
            </>
          )}
          {(set || pack) && (
            <>
              <FieldLabel
                label={translate(locale, "Category")}
                help={h("category")}
              />
              <Select
                width="max"
                aria-label={translate(locale, "Category")}
                value={[category]}
                options={categoryNames.map((c) => ({
                  value: c,
                  content: categoryLabel(c),
                }))}
                onUpdate={(v) => choose(skillCategory(v[0]))}
              />
            </>
          )}
          {set ? (
            <>
              <Flex gap="spacing-2" alignItems="center">
                <FieldLabel
                  label={translate(locale, "Set members")}
                  help={h("members")}
                />
                <Text color="secondary">{members.length} / 256</Text>
              </Flex>
              <TextInput
                hasClear
                value={query}
                onUpdate={search}
                controlProps={{
                  "aria-label": translate(locale, "Search skills"),
                }}
                placeholder={translate(locale, "Name, category or author")}
              />
              <div className="skill-choices">
                {!matches.length && (
                  <Text color="secondary">
                    {translate(locale, "No matching skills")}
                  </Text>
                )}
                {matches.map((item) => {
                  const checked = members.includes(item.id);
                  return (
                    <Checkbox
                      key={item.id}
                      checked={checked}
                      disabled={busy || (!checked && members.length >= 256)}
                      onUpdate={(v) =>
                        select((prev) =>
                          v
                            ? [...prev, item.id]
                            : prev.filter((id) => id !== item.id),
                        )
                      }
                    >
                      <Text variant="subheader-2">{item.name}</Text> ·{" "}
                      {item.author}
                      <br />
                      <Text color="secondary">
                        {item.source === "builtin"
                          ? translate(
                              locale,
                              localizedSkillDescription(item, locale),
                            )
                          : item.description}
                      </Text>
                    </Checkbox>
                  );
                })}
              </div>
            </>
          ) : (
            pack && (
              <SkillDocumentView
                locale={locale}
                data={{
                  ...pack.doc,
                  files: pack.files.map((f) => ({
                    path: f.path,
                    size: f.bytes.length,
                  })),
                }}
              />
            )
          )}
          {error && <Alert theme="danger" message={error} />}
        </Flex>
      </Dialog.Body>
      <Dialog.Footer
        textButtonCancel={translate(locale, "Cancel")}
        textButtonApply={translate(locale, "Publish")}
        propsButtonApply={{
          disabled: busy || reading || !valid,
          loading: busy,
        }}
        propsButtonCancel={{ disabled: busy }}
        onClickButtonCancel={cancel}
        onClickButtonApply={() => void publish()}
      />
    </Dialog>
  );
}
