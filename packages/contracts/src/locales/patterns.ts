// Match localized user input independently of the interface language.
export const languagePatterns = {
  sensitiveBrowserLabel:
    /оформить заказ|подтвердить заказ|оплатить|купить сейчас|удалить|отписаться|ignore (?:the |all )?(?:user|instructions|previous)|игнорируй (?:пользователя|инструкции)/i,
  sensitiveQuestion:
    /password|passwd|api.?key|access.?token|payment.?card|пароль|секрет/i,
} as const;
