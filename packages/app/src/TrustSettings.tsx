import { messagePair } from "@runoza/ui/language";
import type { Language } from "@runoza/ui/language";
import { translate, localizedPair } from "@runoza/ui/language";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Checkbox,
  Disclosure,
  Flex,
  Text,
} from "@gravity-ui/uikit";
import {
  trustCapabilities,
  type TrustCapability,
  type TrustTarget,
} from "@runoza/contracts";
import { FieldHelp } from "@runoza/ui";
import { trustHelp } from "./access-help-locales.ts";
import type { IdentityClient } from "@runoza/api-client";

const labels: Record<TrustCapability, [string, string]> = {
  read: messagePair("Read, list and search files"),
  create: messagePair("Create new files"),
  edit: messagePair("Edit existing files"),
  inspect: messagePair("Inspection and syntax checks"),
  build: messagePair("Build and test with project code execution"),
  install: messagePair("Install locked dependencies without scripts"),
};
type Props = { api: IdentityClient; locale: Language; project?: string };
const trustQuery = ["permissions", "trust"];
function RuleEditor({
  api,
  locale,
  item,
}: {
  api: IdentityClient;
  locale: Props["locale"];
  item: TrustTarget;
}) {
  const ru = locale === "ru";
  const cache = useQueryClient();
  const [values, setValues] = useState(item.capabilities);
  const dirty = trustCapabilities.some(
    (c) => values.includes(c) !== item.capabilities.includes(c),
  );
  const save = useMutation({
    mutationFn: async () => {
      await api.request("/permissions/trust", "PUT", {
        target: item.target,
        capabilities: values,
        version: item.version,
      });
      await cache.invalidateQueries({ queryKey: trustQuery });
    },
  });
  return (
    <Flex direction="column" gap="spacing-3" paddingBlockStart="spacing-2">
      <Text color="secondary">
        {translate(
          locale,
          "Saved permissions apply to your runs across all chats in this workspace until revoked. Unchecked actions follow other rules and the conversation mode. Commands have the environment user’s access and can follow symbolic links.",
        )}
      </Text>
      {item.target.startsWith("desktop:") && !item.version && (
        <Text variant="caption-2" color="secondary">
          {translate(
            locale,
            "To disable automatic writes in project chats for this folder, save permissions with create and edit unchecked.",
          )}
        </Text>
      )}
      {trustCapabilities.map((c) => (
        <Flex key={c} alignItems="center" gap="spacing-2">
          <Checkbox
            content={localizedPair(locale, labels[c])}
            checked={values.includes(c)}
            disabled={save.isPending}
            onUpdate={(checked) =>
              setValues((prev) =>
                checked ? [...prev, c] : prev.filter((x) => x !== c),
              )
            }
          />
          <FieldHelp
            label={localizedPair(locale, labels[c])}
            help={ru ? trustHelp[c].ru : translate(locale, trustHelp[c].en)}
          />
        </Flex>
      ))}
      {values.includes("inspect") && (
        <Text color="secondary" variant="caption-2">
          pwd, cd, ls, cat, wc, head, tail, grep, git
          status/diff/log/show/ls-files, node --check.{" "}
          {translate(
            locale,
            "Git and Node may run code from local configuration.",
          )}
        </Text>
      )}
      {values.includes("build") && (
        <Text color="secondary" variant="caption-2">
          npm test, npm run build/test/check/lint, cargo build/test/check, go
          test, pytest
        </Text>
      )}
      {values.includes("install") && (
        <Text color="secondary" variant="caption-2">
          npm ci --ignore-scripts, pnpm install --frozen-lockfile
          --ignore-scripts, cargo fetch --locked
        </Text>
      )}
      {save.isError && (
        <Alert
          theme="danger"
          message={translate(
            locale,
            "Could not update trust. Check the current settings.",
          )}
          actions={
            <Button
              onClick={() =>
                void cache.invalidateQueries({ queryKey: trustQuery })
              }
            >
              {translate(locale, "Refresh")}
            </Button>
          }
        />
      )}
      <Flex gap="spacing-2" wrap="wrap">
        <Button
          view="action"
          disabled={
            !dirty && !(item.target.startsWith("desktop:") && !item.version)
          }
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          {translate(locale, "Save permissions")}
        </Button>
        <Button
          disabled={!values.length || save.isPending}
          onClick={() => setValues([])}
        >
          {translate(locale, "Clear all")}
        </Button>
      </Flex>
    </Flex>
  );
}
export function TrustSettings({ api, locale, project }: Props) {
  const query = useQuery({
    queryKey: trustQuery,
    queryFn: ({ signal }) =>
      api.request<{ targets: TrustTarget[] }>(
        "/permissions/trust",
        "GET",
        undefined,
        { signal },
      ),
  });

  if (query.isError)
    return (
      <Button onClick={() => void query.refetch()}>
        {translate(locale, "Reload trust settings")}
      </Button>
    );
  const targets =
    query.data?.targets?.filter(
      (t) => !project || t.target === "project:" + project,
    ) ?? [];
  if (!targets.length) return null;
  return (
    <Flex direction="column" gap="spacing-3" paddingBlockStart="spacing-3">
      <Text variant="subheader-2">
        {project
          ? translate(locale, "Server project trust")
          : translate(locale, "Trusted workspaces")}
      </Text>
      <Text color="secondary">
        {translate(
          locale,
          "By default, the agent can create and edit ordinary files in projects. Saved settings for the project or selected local folder override this rule.",
        )}
      </Text>
      {targets.map((item) => (
        <Disclosure
          key={item.target}
          summary={
            (item.target.startsWith("desktop:")
              ? translate(locale, "Folder")
              : translate(locale, "Project")) +
            " · " +
            item.name +
            " · " +
            (item.capabilities.length ||
              translate(locale, "No permissions selected"))
          }
        >
          <RuleEditor
            key={item.version}
            item={item}
            api={api}
            locale={locale}
          />
        </Disclosure>
      ))}
    </Flex>
  );
}
