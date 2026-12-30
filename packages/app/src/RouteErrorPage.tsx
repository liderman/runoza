import { translate, languageFor } from "@runoza/ui/language";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { Provider, Flex, Alert, Button } from "@gravity-ui/uikit";
import { BrandLogo } from "@runoza/ui";
/** Recovery also works when a lazy chunk from an older release is no longer available. */
export function RouteErrorPage(_props: ErrorComponentProps) {
  const locale = languageFor(document.documentElement.lang);
  const ru = locale === "ru";
  let theme: "light" | "dark" = "dark";
  try {
    if (localStorage.getItem("runoza.theme") === "light") theme = "light";
  } catch {}
  return (
    <Provider
      theme={theme}
      lang={locale}
      direction={locale === "ar" ? "rtl" : "ltr"}
      fallbackLang="en"
    >
      {window.runozaDesktop?.platform === "darwin" && (
        <div className="desktop-titlebar">Runóza</div>
      )}
      <Flex
        direction="column"
        gap="spacing-6"
        padding="spacing-6"
        maxWidth="40rem"
        marginInline="auto"
        paddingBlockStart="spacing-10"
      >
        <BrandLogo />
        <Alert
          theme="warning"
          title={
            ru
              ? "Не удалось открыть раздел"
              : translate(locale, "Could not open this section")
          }
          message={
            ru
              ? "Перезагрузите интерфейс и попробуйте ещё раз."
              : translate(locale, "Reload the interface and try again.")
          }
          actions={
            <Flex gap="spacing-2" wrap="wrap">
              <Button view="action" onClick={() => window.location.reload()}>
                {ru ? "Перезагрузить" : translate(locale, "Reload")}
              </Button>
              <Button
                disabled={window.history.length <= 1}
                onClick={() => window.history.back()}
              >
                {ru ? "Назад" : translate(locale, "Back")}
              </Button>
            </Flex>
          }
        />
      </Flex>
    </Provider>
  );
}
