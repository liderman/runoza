import { memoryLabels } from "./memory-locales.ts";
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  Flex,
  Icon,
  Loader,
  Select,
  Text,
  TextInput,
} from "@gravity-ui/uikit";
import { Xmark } from "@gravity-ui/icons";
import type { ProjectView } from "@runoza/contracts";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import { translate, type Language } from "@runoza/ui/language";
import { resourceText } from "./resource-locales.ts";
import { uxText } from "./ux-locales.ts";

type Member = { email: string; role: "editor" | "viewer" };
const blank = (): Member => ({ email: "", role: "viewer" });

export function MoveConversation({
  api,
  locale,
  id,
  source,
  projects,
  onClose,
  onMoved,
}: {
  api: IdentityClient;
  locale: Language;
  id: string;
  source: string;
  projects: ProjectView[];
  onClose: () => void;
  onMoved: () => void;
}) {
  const t = (s: string) => translate(locale, s);
  const r = resourceText(locale);
  const u = uxText(locale);
  const [target, choose] = useState("");
  const [name, rename] = useState("");
  const [invites, edit] = useState<Member[]>([blank()]);
  const [audience, loaded] = useState<Member[]>();
  const [error, fail] = useState("");
  const [busy, saving] = useState(false);
  const creating = target === "new",
    personal = target === "personal";
  const existing = target && !creating && !personal;
  const members = creating
    ? invites.map(({ email, role }) => ({ email: email.trim(), role }))
    : (audience ?? []);
  const invalid =
    !target ||
    (creating &&
      (!name.trim() ||
        members.some((m) => !m.email) ||
        new Set(members.map((m) => m.email.toLowerCase())).size !==
          members.length)) ||
    (existing && !audience);
  useEffect(() => {
    if (!existing) return;
    let active = true;
    void api
      .request<{ members: Member[] }>("/projects/" + target + "/members")
      .then((result) => {
        if (active)
          loaded(result.members.map(({ email, role }) => ({ email, role })));
      })
      .catch(() => {
        if (active)
          fail(t("Access changed. Reopen this dialog and check the members."));
      });
    return () => {
      active = false;
    };
  }, [target, locale, api]);
  async function submit() {
    if (busy || invalid) return;
    saving(true);
    fail("");
    try {
      await api.request("/conversations/" + id + "/move", "POST", {
        source,
        members,
        ...(creating
          ? { name: name.trim() }
          : personal
            ? {}
            : { projectId: target }),
      });
      onMoved();
    } catch (e) {
      const code = e instanceof IdentityApiError ? e.code : "";
      fail(
        code === "MOVE_BUSY"
          ? t(
              "Finish active work, clear the queue, close terminals and disconnect local folders or schedules first.",
            )
          : code === "PROJECT_OWNER" || (creating && code === "NOT_FOUND")
            ? u("memberMissing")
            : code === "MOVE_CHANGED"
              ? t("Access changed. Reopen this dialog and check the members.")
              : t("Changes could not be saved"),
      );
      saving(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!busy && !open) onClose();
      }}
    >
      <Dialog.Header caption={t("Move or share chat")} />
      <Dialog.Body>
        <form
          id="move-chat"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          style={{ width: "min(450px, 76vw)" }}
        >
          <Flex direction="column" gap="spacing-3" minWidth="0">
            <Text>
              {t(
                "Access follows the project. All branches, comments and the chat workspace move with this chat. Library files stay where they are.",
              )}
            </Text>
            <Select
              aria-label={r("project")}
              width="max"
              placeholder={r("project")}
              value={target ? [target] : []}
              disabled={busy}
              onUpdate={([v]) => {
                loaded(undefined);
                fail("");
                choose(v);
              }}
              options={[
                { value: "new", content: r("newProject") },
                ...(source
                  ? [{ value: "personal", content: u("personalChat") }]
                  : []),
                ...projects
                  .filter((p) => p.role === "owner" && p.id !== source)
                  .map((p) => ({
                    value: p.id,
                    content:
                      p.name + (p.shared ? " · " + t("Shared project") : ""),
                  })),
              ]}
            />
            {creating && (
              <>
                <TextInput
                  autoFocus
                  placeholder={r("name")}
                  controlProps={{
                    "aria-label": r("name"),
                    maxLength: 160,
                    required: true,
                  }}
                  value={name}
                  onUpdate={rename}
                  disabled={busy}
                />
                <Text variant="caption-2" color="secondary">
                  {r("memberEmailHelp")}
                </Text>
                {invites.map((member, index) => {
                  const change = (patch: Partial<Member>) =>
                    edit(
                      invites.map((m, i) =>
                        i === index ? { ...m, ...patch } : m,
                      ),
                    );
                  return (
                    <Flex key={index} wrap gap="spacing-1" alignItems="center">
                      <Flex flex="1 1 190px" minWidth="0">
                        <TextInput
                          type="email"
                          placeholder={r("email")}
                          value={member.email}
                          disabled={busy}
                          onUpdate={(email) => change({ email })}
                          controlProps={{
                            "aria-label": r("email"),
                            required: true,
                            maxLength: 254,
                          }}
                        />
                      </Flex>
                      <Select
                        aria-label={r("members")}
                        value={[member.role]}
                        disabled={busy}
                        options={["viewer", "editor"].map((value) => ({
                          value,
                          content: r(value),
                        }))}
                        onUpdate={([role]) =>
                          change({
                            role: role === "editor" ? "editor" : "viewer",
                          })
                        }
                      />
                      <Button
                        view="flat"
                        disabled={busy}
                        aria-label={t("Remove")}
                        onClick={() =>
                          edit(invites.filter((_, i) => i !== index))
                        }
                      >
                        <Icon data={Xmark} />
                      </Button>
                    </Flex>
                  );
                })}
                <Button
                  view="outlined"
                  disabled={busy}
                  onClick={() => edit([...invites, blank()])}
                >
                  {t("Add member")}
                </Button>
              </>
            )}
            {existing && !audience && !error && <Loader size="s" />}
            {existing &&
              audience &&
              audience.map((m) => (
                <Text key={m.email}>
                  <bdi>{m.email}</bdi> · {r(m.role)}
                </Text>
              ))}
            {!!target && (!existing || audience) && (
              <Alert
                theme={members.length ? "warning" : "info"}
                message={
                  members.length
                    ? t(
                        "Everyone listed will see the full chat history. Editors can also reply and use the chat workspace.",
                      )
                    : t("Only you will have access.")
                }
              />
            )}
            {!!target && (
              <Alert theme="warning" message={memoryLabels(locale)("move")} />
            )}
            {error && <Alert theme="danger" message={error} />}
          </Flex>
        </form>
      </Dialog.Body>
      <Dialog.Footer
        textButtonCancel={r("cancel")}
        textButtonApply={creating ? t("Create and move") : t("Move chat")}
        loading={busy}
        onClickButtonCancel={onClose}
        propsButtonApply={{
          type: "submit",
          form: "move-chat",
          disabled: Boolean(invalid),
        }}
      />
    </Dialog>
  );
}
