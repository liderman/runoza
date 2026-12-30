import { translate } from "@runoza/ui/language";
import { useState } from "react";
import { FieldHelp, FieldLabel } from "@runoza/ui";
import { accessHelp } from "./access-help.ts";
import {
  Button,
  TextInput,
  Dialog,
  Flex,
  Text,
  RadioGroup,
  Switch,
  Alert,
} from "@gravity-ui/uikit";
import { useDirtyGuard, useNavigationGuard } from "./NavigationGuard.tsx";
import { translator, type Locale } from "./locales.ts";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
export interface AccessUser {
  id: string;
  name: string;
  email: string;
  role: "member" | "org_admin";
  systemAdmin: boolean;
  disabled: boolean;
}
export function UserAccessEditor({
  user,
  api,
  locale,
  canSystem,
  onClose,
  onSaved,
}: {
  user: AccessUser;
  api: IdentityClient;
  locale: Locale;
  canSystem: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(user),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [action, setAction] = useState<"delete" | "reset" | null>(null);
  const [value, setValue] = useState("");
  const [repeat, setRepeat] = useState("");
  const ru = locale === "ru";
  const h = accessHelp[locale];
  const reset = ru ? "Сбросить пароль" : translate(locale, "Reset password");
  const remove = ru ? "Удалить пользователя" : translate(locale, "Delete user");
  const guard = useNavigationGuard(),
    t = translator(locale);
  const dirty = JSON.stringify(draft) !== JSON.stringify(user);
  useDirtyGuard(dirty, () => setDraft(user));
  if (action) {
    const deleting = action === "delete";
    const title = deleting ? remove : reset;
    const valid = deleting
      ? value === user.email
      : value === repeat &&
        Array.from(value).length >= 12 &&
        Array.from(value).length <= 128;
    const back = () => {
      if (!busy) {
        setValue("");
        setRepeat("");
        setError("");
        setAction(null);
      }
    };
    const submit = async () => {
      if (!valid || busy) return;
      setBusy(true);
      setError("");
      try {
        const path = "/admin/users/" + user.id;
        if (deleting) await api.request(path, "DELETE");
        else
          await api.request(path + "/password", "POST", { newPassword: value });
        setValue("");
        setRepeat("");
        await onSaved();
        onClose();
      } catch (e) {
        setError(e instanceof IdentityApiError ? e.code : "error");
      } finally {
        setBusy(false);
      }
    };
    return (
      <Dialog
        open
        maxWidth="s"
        aria-label={title}
        onOpenChange={(v) => {
          if (!v) back();
        }}
      >
        <Dialog.Header caption={title} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            <Text variant="subheader-2" className="agent-wrap">
              {user.email}
            </Text>
            <Text>
              {deleting
                ? ru
                  ? "Runóza навсегда удалит способы входа и членство, отзовёт доступ устройств и отключит расписания. В общих данных и журнале останется обезличенный автор. Для подтверждения введите адрес почты."
                  : translate(
                      locale,
                      "This permanently removes sign-in methods and memberships, revokes devices and disables schedules. Shared data and audit history retain an anonymous author. Enter the email address to confirm.",
                    )
                : ru
                  ? "Все сеансы завершатся. Потребуется заново подключить устройства."
                  : translate(
                      locale,
                      "All sessions will end. Devices will need to be paired again.",
                    )}
            </Text>
            <FieldLabel
              htmlFor="account-value"
              help={deleting ? h.deleteEmail : h.resetPassword}
              label={
                deleting
                  ? t("email")
                  : ru
                    ? "Новый пароль (12–128 символов)"
                    : translate(locale, "New password (12–128 characters)")
              }
            />
            <TextInput
              type={deleting ? "text" : "password"}
              autoComplete={deleting ? "off" : "new-password"}
              id="account-value"
              value={value}
              onUpdate={setValue}
              disabled={busy}
            />
            {!deleting && (
              <>
                <FieldLabel
                  htmlFor="account-repeat"
                  help={h.repeatPassword}
                  label={
                    ru
                      ? "Повторите пароль"
                      : translate(locale, "Confirm password")
                  }
                />
                <TextInput
                  type="password"
                  autoComplete="new-password"
                  id="account-repeat"
                  value={repeat}
                  onUpdate={setRepeat}
                  disabled={busy}
                  errorMessage={
                    repeat && value !== repeat
                      ? ru
                        ? "Пароли не совпадают"
                        : translate(locale, "Passwords do not match")
                      : undefined
                  }
                />
              </>
            )}
            {error && <Alert theme="danger" message={t(error)} />}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={ru ? "Отмена" : translate(locale, "Cancel")}
          textButtonApply={title}
          onClickButtonCancel={back}
          onClickButtonApply={() => void submit()}
          loading={busy}
          propsButtonApply={{
            disabled: !valid,
            view: deleting ? "outlined-danger" : "action",
          }}
        />
      </Dialog>
    );
  }
  return (
    <Dialog
      open
      maxWidth="s"
      onOpenChange={(v) => {
        if (!v && !busy) guard.navigate(onClose);
      }}
    >
      <Dialog.Header caption={user.name} />
      <Dialog.Body>
        <Flex direction="column" gap="spacing-5">
          <Text color="secondary">{user.email}</Text>
          {error && <Alert theme="danger" message={t(error)} />}
          <Flex alignItems="center" gap="spacing-2">
            <Text variant="subheader-2">{t("role")}</Text>
            <FieldHelp label={t("role")} help={h.role} />
          </Flex>
          <RadioGroup
            value={draft.role}
            options={[
              { value: "member", content: t("member") },
              { value: "org_admin", content: t("orgAdmin") },
            ]}
            onUpdate={(role) =>
              setDraft({ ...draft, role: role as AccessUser["role"] })
            }
            disabled={busy}
          />
          {canSystem && (
            <Flex alignItems="center" gap="spacing-2">
              <Switch
                checked={draft.systemAdmin}
                onUpdate={(systemAdmin) => setDraft({ ...draft, systemAdmin })}
                disabled={busy}
              >
                {t("systemAdmin")}
              </Switch>
              <FieldHelp label={t("systemAdmin")} help={h.systemAdmin} />
            </Flex>
          )}
          <Flex alignItems="center" gap="spacing-2">
            <Switch
              checked={draft.disabled}
              onUpdate={(disabled) => setDraft({ ...draft, disabled })}
              disabled={busy}
            >
              {t("disabled")}
            </Switch>
            <FieldHelp label={t("disabled")} help={h.disabled} />
          </Flex>
          <Flex wrap="wrap" gap="spacing-2">
            <Button
              disabled={busy || dirty}
              onClick={() => {
                setError("");
                setAction("reset");
              }}
            >
              {reset}
            </Button>
            <Button
              disabled={busy || dirty}
              view="outlined-danger"
              onClick={() => {
                setError("");
                setAction("delete");
              }}
            >
              {remove}
            </Button>
          </Flex>
        </Flex>
      </Dialog.Body>
      <Dialog.Footer
        textButtonCancel={
          locale === "ru" ? "Отмена" : translate(locale, "Cancel")
        }
        textButtonApply={t("save")}
        propsButtonApply={{ disabled: !dirty }}
        loading={busy}
        onClickButtonCancel={() => guard.navigate(onClose)}
        onClickButtonApply={() => {
          setBusy(true);
          setError("");
          void api
            .request("/admin/users/" + user.id, "PATCH", {
              role: draft.role,
              disabled: draft.disabled,
              ...(canSystem ? { systemAdmin: draft.systemAdmin } : {}),
            })
            .then(async () => {
              await onSaved();
              onClose();
            })
            .catch((e) =>
              setError(e instanceof IdentityApiError ? e.code : "error"),
            )
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}
