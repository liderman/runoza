import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Dialog, Flex, Select, Text } from "@gravity-ui/uikit";
import { Field, FieldLabel } from "@runoza/ui";
import type { IdentityClient } from "@runoza/api-client";
import type { FileView } from "@runoza/contracts";
type Collection = { id: string; name: string; fileIds: string[] };
export function useCollections(
  api: IdentityClient,
  project: string,
  enabled = true,
) {
  return useQuery({
    queryKey: ["project-collections", project],
    enabled: Boolean(project) && enabled,
    queryFn: async ({ signal }) =>
      (
        await api.request<{ collections: Collection[] }>(
          "/projects/" + project + "/collections",
          "GET",
          undefined,
          { signal },
        )
      ).collections,
  });
}
export function ProjectCollections({
  api,
  project,
  files,
  locale,
  readOnly,
}: {
  api: IdentityClient;
  project: string;
  files: FileView[];
  locale: Language;
  readOnly: boolean;
}) {
  const ru = locale === "ru",
    q = useCollections(api, project),
    client = useQueryClient();
  const [draft, setDraft] = useState<Collection | null>(null),
    [remove, setRemove] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  function open(c: Collection) {
    setDraft(c);
    setError("");
    setRemove(false);
  }
  async function save() {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      await api.request(
        "/projects/" +
          project +
          "/collections" +
          (draft.id ? "/" + draft.id : ""),
        remove ? "DELETE" : draft.id ? "PUT" : "POST",
        remove
          ? undefined
          : { name: draft.name.trim(), fileIds: draft.fileIds },
      );
      await client.invalidateQueries({
        queryKey: ["project-collections", project],
      });
      setDraft(null);
    } catch (e) {
      setError(
        (e as { code?: string }).code === "COLLECTION_NAME_TAKEN"
          ? translate(locale, "This name is already in use")
          : translate(locale, "Could not save collection"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Flex direction="column" gap="spacing-2">
      <Flex alignItems="center" gap="spacing-2">
        <Text variant="subheader-1">{translate(locale, "Collections")}</Text>
        {!readOnly && (
          <Button
            size="s"
            onClick={() => open({ id: "", name: "", fileIds: [] })}
          >
            {translate(locale, "Create collection")}
          </Button>
        )}
      </Flex>
      {q.isError && (
        <Alert
          theme="danger"
          message={translate(locale, "Could not load collections")}
        />
      )}
      <Flex wrap="wrap" gap="spacing-2">
        {q.data?.map((c) =>
          readOnly ? (
            <Text key={c.id}>
              {c.name} · {c.fileIds.length}
            </Text>
          ) : (
            <Button key={c.id} size="s" onClick={() => open({ ...c })}>
              {c.name} · {c.fileIds.length}
            </Button>
          ),
        )}
      </Flex>
      <Dialog
        open={!!draft}
        onOpenChange={(o) => {
          if (!o && !busy) setDraft(null);
        }}
      >
        <Dialog.Header
          caption={
            remove
              ? translate(locale, "Delete collection?")
              : translate(locale, "File collection")
          }
        />
        <Dialog.Body>
          {draft &&
            (!remove ? (
              <Flex direction="column" gap="spacing-3">
                <Field
                  label={
                    ru
                      ? ruCopy.ProjectCollections.Name
                      : translate(locale, "Name")
                  }
                  help={translate(
                    locale,
                    "Use a name unique to this project, such as Contracts 2026. Members will see it when choosing where to search.",
                  )}
                  value={draft.name}
                  onChange={(name) => setDraft({ ...draft, name })}
                  maxLength={120}
                />
                <FieldLabel
                  label={translate(locale, "Collection files")}
                  help={translate(
                    locale,
                    "Choose TXT, MD or PDF files or leave the collection empty for now. Removing a file from the selection keeps it in the project.",
                  )}
                />
                <Select
                  aria-label={translate(locale, "Collection files")}
                  multiple
                  filterable
                  width="max"
                  value={draft.fileIds}
                  onUpdate={(fileIds) => setDraft({ ...draft, fileIds })}
                  options={files
                    .filter(
                      (f) =>
                        f.status === "ready" && /\.(pdf|txt|md)$/i.test(f.name),
                    )
                    .map((f) => ({ value: f.id, content: f.name }))}
                />
                <Text color="secondary">
                  {translate(
                    locale,
                    "Search uses collection files with indexing enabled.",
                  )}
                </Text>
                {draft.id && (
                  <Button view="flat-danger" onClick={() => setRemove(true)}>
                    {translate(locale, "Delete collection")}
                  </Button>
                )}
              </Flex>
            ) : (
              <Text>
                {draft.name} ·{" "}
                {translate(locale, "Files will stay in the project.")}
              </Text>
            ))}
          {error && <Alert theme="danger" message={error} />}
        </Dialog.Body>
        <Dialog.Footer
          loading={busy}
          propsButtonApply={{ disabled: !draft?.name.trim() }}
          textButtonApply={
            remove ? translate(locale, "Delete") : translate(locale, "Save")
          }
          textButtonCancel={translate(locale, "Cancel")}
          onClickButtonCancel={() => setDraft(null)}
          onClickButtonApply={() => void save()}
        />
      </Dialog>
    </Flex>
  );
}
