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

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    localStorage.setItem("connect-language", locale);
  }, [locale]);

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
                {translate(locale, "Switch theme")}
              </Button>
              <FieldHelp
                label={translate(locale, "Language and theme")}
                help={translate(
                  locale,
                  "Language changes for this connection screen. This computer remembers the theme. The workspace has its own settings after sign-in.",
                )}
              />
            </Flex>
          </Flex>
          <Card view="outlined" padding="spacing-6">
            <Flex direction="column" gap="spacing-4">
              <Text variant="header-1">
                {translate(locale, "Connect to a server")}
              </Text>
              <Text color="secondary">
                {translate(
                  locale,
                  "Conversations and models stay on your server. Choose a folder under “Work in” to run commands on this computer.",
                )}
              </Text>
              <Flex direction="column" gap="spacing-2">
                <FieldLabel
                  label={translate(locale, "Server address")}
                  htmlFor="server-url"
                  required
                  help={translate(
                    locale,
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
                {translate(locale, "Sign in through browser")}
              </Button>
              {code && (
                <Alert
                  theme="info"
                  title={
                    translate(locale, "Confirm this code in your browser: ") +
                    code
                  }
                />
              )}
              {busy && (
                <Flex gap="spacing-2">
                  <Loader size="s" />
                  <Text>
                    {translate(locale, "Waiting for browser sign-in…")}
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
