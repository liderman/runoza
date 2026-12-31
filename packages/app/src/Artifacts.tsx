import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Card,
  Dialog,
  Flex,
  Icon,
  Label,
  Select,
  Text,
  TextInput,
  Tooltip,
} from "@gravity-ui/uikit";
import {
  Layers,
  ArrowsRotateLeft,
  ArrowUpRightFromSquare,
  Copy,
  CopyCheck,
  TrashBin,
  Persons,
  Magnifier,
} from "@gravity-ui/icons";
import type { IdentityClient } from "@runoza/api-client";
import type { Language } from "@runoza/ui/language";
import { artifactLabels } from "./artifact-locales.ts";

type Access = "private" | "organization" | "public";
type Role = "viewer" | "editor";
interface Site {
  id: string;
  name: string;
  description: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  role: Role | "owner";
  url: string | null;
  hasDraft: boolean;
  visibility: Access;
  members: { email: string; role: Role }[];
}
export function Artifacts({
  api,
  locale,
  userId,
}: {
  api: IdentityClient;
  locale: Language;
  userId: string;
}) {
  const t = artifactLabels[locale];
  const [filter, setFilter] = useState("");
  const [modal, setModal] = useState<{
    id: string;
    action: "share" | "delete";
  }>();
  const [visibility, setVisibility] = useState<Access>("private");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("viewer");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const query = useQuery({
    queryKey: ["artifacts", userId],
    queryFn: ({ signal }) =>
      api.request<{ artifacts: Site[] }>("/artifacts", "GET", undefined, {
        signal,
      }),
    refetchOnWindowFocus: "always",
  });
  const items = query.data?.artifacts ?? [];
  const shown = items.filter((s) =>
    [s.name, s.author, s.description].some((v) =>
      v.toLowerCase().includes(filter.trim().toLowerCase()),
    ),
  );
  const selected = items.find((s) => s.id === modal?.id);
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const audience = (s: Site, v = s.visibility) =>
    v === "private" && (s.members.length || s.role !== "owner")
      ? t.invited
      : t[v];
  function close() {
    if (!busy) {
      setModal(undefined);
      setError("");
    }
  }
  async function change(
    action: "delete" | "visibility" | "member",
    body?: unknown,
  ) {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    try {
      const remove = action === "delete";
      await api.request(
        "/artifacts/" + selected.id + (remove ? "" : "/" + action),
        remove ? "DELETE" : "PUT",
        body,
      );
      if (remove) setModal(undefined);
      if (action === "member") setEmail("");
      await query.refetch();
    } catch (e) {
      setError(
        (e as { code?: string }).code === "ARTIFACT_USER"
          ? t.userError
          : t.error,
      );
    } finally {
      setBusy(false);
    }
  }
  function roleSelect(
    value: Role,
    update: (value: Role) => void,
    label = t.role,
  ) {
    return (
      <Select
        aria-label={label}
        disabled={busy}
        value={[value]}
        onUpdate={([v]) => {
          if (v === "editor" || v === "viewer") update(v);
        }}
        options={["viewer", "editor"].map((v) => ({
          value: v,
          content: t[v as Role],
        }))}
      />
    );
  }
  return (
    <Flex direction="column" gap="spacing-5" minWidth="0">
      <Flex alignItems="center" justifyContent="space-between" gap="spacing-3">
        <Flex alignItems="center" gap="spacing-2">
          <Text as="h1" variant="header-2">
            {t.title}
          </Text>
          {query.isSuccess && <Label>{items.length}</Label>}
        </Flex>
        <Tooltip content={t.refresh}>
          <Button
            aria-label={t.refresh}
            loading={query.isFetching}
            view="flat"
            onClick={() => void query.refetch()}
          >
            <Icon data={ArrowsRotateLeft} />
          </Button>
        </Tooltip>
      </Flex>
      <Text color="secondary">{t.hint}</Text>
      {(query.isError || (!modal && error)) && (
        <Alert theme="danger" message={error || t.error} />
      )}
      {!!items.length && (
        <TextInput
          size="l"
          hasClear
          startContent={<Icon data={Magnifier} />}
          placeholder={t.search}
          aria-label={t.search}
          value={filter}
          onUpdate={setFilter}
        />
      )}
      {query.isSuccess && !shown.length && (
        <Card view="outlined">
          <Flex
            direction="column"
            alignItems="center"
            gap="spacing-3"
            padding="spacing-8"
          >
            <Text color="secondary">
              <Icon data={Layers} size={32} />
            </Text>
            <Text variant="subheader-2">{items.length ? t.none : t.empty}</Text>
          </Flex>
        </Card>
      )}
      {shown.map((s) => (
        <Card view="outlined" key={s.id}>
          <Flex
            direction="column"
            padding="spacing-4"
            gap="spacing-3"
            style={{ overflowWrap: "anywhere" }}
          >
            <Flex alignItems="center" wrap="wrap" gap="spacing-2">
              <Text as="h2" variant="subheader-3" style={{ margin: 0 }}>
                {s.name}
              </Text>
              <Label theme={s.visibility === "public" ? "info" : "normal"}>
                {audience(s)}
              </Label>
              <Label theme="utility">{t[s.role]}</Label>
              {s.hasDraft && (
                <Label theme="warning">{s.url ? t.changes : t.draft}</Label>
              )}
            </Flex>
            {s.description && (
              <Text style={{ whiteSpace: "pre-wrap" }}>{s.description}</Text>
            )}
            <Flex gap="spacing-3" wrap="wrap">
              {[
                [t.author, s.author],
                [t.created, date.format(new Date(s.createdAt))],
                [t.updated, date.format(new Date(s.updatedAt))],
              ].map(([label, value]) => (
                <Text key={label} variant="caption-2" color="secondary">
                  {label} <bdi>{value}</bdi>
                </Text>
              ))}
            </Flex>
            <Flex gap="spacing-2" alignItems="center" wrap="wrap">
              {s.url && (
                <>
                  <Button
                    view="action"
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Icon data={ArrowUpRightFromSquare} />
                    {t.open}
                  </Button>
                  <Tooltip content={copied === s.id ? t.copied : t.copy}>
                    <Button
                      aria-label={copied === s.id ? t.copied : t.copy}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(s.url!);
                          setCopied(s.id);
                          setTimeout(
                            () => setCopied((id) => (id === s.id ? "" : id)),
                            2000,
                          );
                        } catch {
                          setError(t.error);
                        }
                      }}
                    >
                      <Icon data={copied === s.id ? CopyCheck : Copy} />
                    </Button>
                  </Tooltip>
                </>
              )}
              {s.role === "owner" && (
                <>
                  <Button
                    onClick={() => {
                      setError("");
                      setVisibility(s.visibility);
                      setRole("viewer");
                      setEmail("");
                      setModal({ id: s.id, action: "share" });
                    }}
                  >
                    <Icon data={Persons} />
                    {t.access}
                  </Button>
                  <Box marginInlineStart="auto">
                    <Tooltip content={t.delete}>
                      <Button
                        view="flat-danger"
                        aria-label={t.delete + " " + s.name}
                        onClick={() => {
                          setError("");
                          setModal({ id: s.id, action: "delete" });
                        }}
                      >
                        <Icon data={TrashBin} />
                      </Button>
                    </Tooltip>
                  </Box>
                </>
              )}
            </Flex>
          </Flex>
        </Card>
      ))}
      {selected && modal && (
        <Dialog
          open
          hasCloseButton={!busy}
          maxWidth="s"
          onOpenChange={(open) => {
            if (!open) close();
          }}
        >
          <Dialog.Header
            caption={modal.action === "delete" ? t.delete : t.access}
          />
          <Dialog.Body>
            <Flex
              direction="column"
              gap="spacing-4"
              minWidth="0"
              style={{ overflowWrap: "anywhere" }}
            >
              <Text variant="subheader-2">{selected.name}</Text>
              {error && <Alert theme="danger" message={error} />}
              {modal.action === "delete" ? (
                <Text>{t.confirm}</Text>
              ) : (
                <>
                  <Text variant="subheader-1">{t.general}</Text>
                  <Flex wrap="wrap" gap="spacing-2">
                    <Select
                      aria-label={t.general}
                      disabled={busy}
                      value={[visibility]}
                      onUpdate={([v]) => setVisibility(v as Access)}
                      options={(
                        ["private", "organization", "public"] as const
                      ).map((v) => ({
                        value: v,
                        content: audience(selected, v),
                      }))}
                    />
                    <Button
                      view="action"
                      disabled={visibility === selected.visibility || busy}
                      onClick={() => void change("visibility", { visibility })}
                    >
                      {t.save}
                    </Button>
                  </Flex>
                  {visibility === "public" && (
                    <Alert theme="warning" message={t.warning} />
                  )}
                  <Text variant="subheader-1">{t.people}</Text>
                  <Text color="secondary">{t.roles}</Text>
                  <TextInput
                    type="email"
                    aria-label={t.email}
                    disabled={busy}
                    value={email}
                    onUpdate={setEmail}
                    placeholder={t.email}
                  />
                  <Flex gap="spacing-2" wrap="wrap">
                    {roleSelect(role, setRole)}
                    <Button
                      disabled={!email.trim() || busy}
                      onClick={() =>
                        void change("member", { email: email.trim(), role })
                      }
                    >
                      {t.add}
                    </Button>
                  </Flex>
                  {selected.members.map((m) => (
                    <Flex
                      key={m.email}
                      wrap="wrap"
                      alignItems="center"
                      gap="spacing-2"
                    >
                      <Text>
                        <bdi>{m.email}</bdi>
                      </Text>
                      {roleSelect(
                        m.role,
                        (v) =>
                          void change("member", { email: m.email, role: v }),
                        t.role + " " + m.email,
                      )}
                      <Button
                        disabled={busy}
                        view="flat-danger"
                        onClick={() =>
                          void change("member", {
                            email: m.email,
                            role: "remove",
                          })
                        }
                      >
                        {t.remove}
                      </Button>
                    </Flex>
                  ))}
                </>
              )}
            </Flex>
          </Dialog.Body>
          {modal.action === "delete" && (
            <Dialog.Footer
              textButtonCancel={t.cancel}
              textButtonApply={t.delete}
              propsButtonApply={{ view: "outlined-danger", loading: busy }}
              onClickButtonCancel={close}
              onClickButtonApply={() => void change("delete")}
            />
          )}
        </Dialog>
      )}
    </Flex>
  );
}
