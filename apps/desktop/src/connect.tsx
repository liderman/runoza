import { translate } from "@runoza/ui";
import { languageFor, LanguagePicker } from "@runoza/ui";
import type {} from "@runoza/platform";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Provider,
  Flex,
  Text,
  TextInput,
  Button,
  Card,
  Alert,
  Loader,
} from "@gravity-ui/uikit";
import "@gravity-ui/uikit/styles/styles.css";
import "@runoza/ui/theme.css";
import "./connect.css";
import {
  BrandLogo,
  FieldHelp,
  FieldLabel,
  FormLocaleContext,
} from "@runoza/ui";
function Connect() {
  const [url, setUrl] = useState("http://127.0.0.1:3000"),
    [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [dark, setDark] = useState(
      localStorage.getItem("connect-theme") !== "light",
    ),
    [locale, setLocale] = useState(() =>
      languageFor(
        localStorage.getItem("connect-language") ?? navigator.language,
      ),
    );
  const ru = locale === "ru";
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    localStorage.setItem("connect-language", locale);
  }, [locale]);
  const s = (a: string, b: string) => (ru ? a : translate(locale, b));
  useEffect(() => {
    void window.runozaDesktop?.status().then((x) => setUrl(x.server));
    const timer = setInterval(
      () =>
        void window.runozaDesktop?.status().then((x) => setCode(x.code ?? "")),
      500,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <Provider
      theme={dark ? "dark" : "light"}
      lang={locale}
      fallbackLang="en"
      direction={locale === "ar" ? "rtl" : "ltr"}
    >
      <FormLocaleContext.Provider value={locale}>
        {window.runozaDesktop?.platform === "darwin" && (
          <div className="desktop-titlebar">Runóza</div>
        )}
        <Flex direction="column" gap="spacing-5" className="desktop-connect">
          <Flex justifyContent="space-between" wrap="wrap" gap="spacing-2">
            <BrandLogo />
            <Flex gap="spacing-2" alignItems="center" wrap="wrap">
              <LanguagePicker locale={locale} onChange={setLocale} />
              <Button
                view="flat"
                onClick={() => (
                  localStorage.setItem(
                    "connect-theme",
                    dark ? "light" : "dark",
                  ),
                  setDark(!dark)
                )}
              >
                {s("Сменить тему", "Switch theme")}
              </Button>
              <FieldHelp
                label={s("Язык и тема", "Language and theme")}
                help={s(
                  "Язык меняется для текущего экрана подключения, тема сохраняется на этом компьютере. После входа у рабочей области свои настройки.",
                  "Language changes for this connection screen. This computer remembers the theme. The workspace has its own settings after sign-in.",
                )}
              />
            </Flex>
          </Flex>
          <Card view="outlined" padding="spacing-6">
            <Flex direction="column" gap="spacing-4">
              <Text variant="header-1">
                {s("Подключиться к серверу", "Connect to a server")}
              </Text>
              <Text color="secondary">
                {s(
                  "Беседы и модели остаются на вашем сервере. Для выполнения на компьютере выберите папку через «Работать в».",
                  "Conversations and models stay on your server. Choose a folder under “Work in” to run commands on this computer.",
                )}
              </Text>
              <Flex direction="column" gap="spacing-2">
                <FieldLabel
                  label={s("Адрес сервера", "Server address")}
                  htmlFor="server-url"
                  required
                  help={s(
                    "Введите PUBLIC_ORIGIN сервера без пути, например https://chat.example.org или http://127.0.0.1:3000 для локальной установки. Проверьте порт перед входом.",
                    "Enter the server’s PUBLIC_ORIGIN without a path, such as https://chat.example.org or http://127.0.0.1:3000 for a local installation. Check the port before signing in.",
                  )}
                />
                <TextInput
                  id="server-url"
                  controlProps={{ required: true }}
                  value={url}
                  onUpdate={setUrl}
                  disabled={busy}
                />
              </Flex>
              <Button
                view="action"
                loading={busy}
                disabled={!url}
                onClick={() => {
                  setBusy(true);
                  setError("");
                  void window.runozaDesktop
                    ?.connect(url)
                    .catch((e) => setError(String(e.message)))
                    .finally(() => setBusy(false));
                }}
              >
                {s("Войти через браузер", "Sign in through browser")}
              </Button>
              {code && (
                <Alert
                  theme="info"
                  title={
                    s(
                      "Подтвердите код в браузере: ",
                      "Confirm this code in your browser: ",
                    ) + code
                  }
                />
              )}
              {busy && (
                <Flex gap="spacing-2">
                  <Loader size="s" />
                  <Text>
                    {s(
                      "Ожидание входа в браузере…",
                      "Waiting for browser sign-in…",
                    )}
                  </Text>
                </Flex>
              )}
              {error && <Alert theme="danger" title={error} />}
            </Flex>
          </Card>
        </Flex>
      </FormLocaleContext.Provider>
    </Provider>
  );
}
createRoot(document.getElementById("root")!).render(<Connect />);
