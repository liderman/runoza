// Independent Russian-language fixtures for ui tests.
export const accessHelp = {
  helpPrefix: "Подсказка для «",
  controlHelp: /браузером и окнами Mac вне режима плана/,
  secretHelp: /Введите секрет при первой настройке/,
} as const;
export const answerFiles = {
  saveImage: "Сохранить изображение",
  close: "Закрыть",
} as const;
export const browserSettings = {
  previewPattern: /макет|preview/i,
  accessPattern: /Пользователь может изменить выбор во вкладке/,
} as const;
export const computer = {
  openSettings: /^Открыть настройки · /,
} as const;
export const extensionExperience = {
  manualDisabled: /отключён ручной вызов/,
  invocationInfo: /Фактические вызовы/,
} as const;
export const generationActivity = {
  usageUnavailable: /Расход токенов не сообщён/,
  failed: /The request failed|Запрос не выполнен/,
} as const;
export const imageModels = {
  maskHelp: /Редактор получит маску/,
  localProcessing: /локально после правки/,
} as const;
export const languagePicker = {
  languageTitle: "Язык · Русский",
  languageName: "Русский",
} as const;
export const mobileNavigation = {
  recent: "Недавние диалоги",
  showAll: "Показать все",
  newChat: "Новая беседа · Design",
} as const;
export const modelBoundary = {
  retry: /Retry|Повторить/,
} as const;
export const modelFacts = {
  prices: "Справочные цены не найдены",
  contextLimit: /^Справочный контекст:/,
  outputLimit: /^Справочный лимит ответа:/,
  pricesPattern: /цены/,
} as const;
export const permissions = {
  clicks: /Для кликов/,
  sampleSize: /8 000 первых символов/,
} as const;
export const providers = {
  credentialLabel: /^(API-ключ|Токен доступа OAuth)/,
  response: /Получен текстовый ответ/,
  saved: /Провайдер сохранён, но каталог/,
} as const;
export const readBatch = {
  allow: /Allow|Разрешить/,
} as const;
export const reasoning = {
  modelHelp: "Подсказка для «Модель»",
  effortHelp: "Подсказка для «Усилие рассуждений»",
} as const;
export const research = {
  stopRun: /Stop run|Остановить запуск/,
  approve: /Approve|Разрешить/,
} as const;
export const rollbackApply = {
  replay: /Replay|Повторить откат|Stop remaining/,
} as const;
export const rollbackPreview = {
  apply: /^Apply|^Применить/,
} as const;
export const runChanges = {
  range: /Диапазон строк/,
  singleLine: /Для одной строки/,
} as const;
export const runStatus = {
  context: /^Контекст ≈|^Context ≈/,
  providerReported: /provider reported|данные провайдера/,
  cached: /Из кеша|Cached/,
  modelChanged: /Model changed|Модель изменена/,
} as const;
export const schedules = {
  required: /нужна хотя бы одна доступная модель/,
} as const;
export const search = {
  testResponse: /ответил на тестовый|responded to the test/,
  edit: "Изменить",
} as const;
export const skillCommands = {
  compact: /Сжать контекст/,
} as const;
export const skillLibrary = {
  skills: "Навыки",
  versions: "Версии",
  sets: "Наборы навыков",
} as const;
export const toolQuestions = {
  clear: /^(Clear|Очистить)$/,
} as const;
export const transcript = {
  noUsage: "Провайдер не передал текст рассуждений.",
  allow: /Allow|Разрешить/,
  notStartedCount: /не запущено: 1/,
  skippedCommand: /Команда не запущена/,
  skippedExplanation: /Runóza не запускала/,
  recovery: /Восстановление ответа · попытка 2/,
  attempts:
    /Попытки модели|Model attempts|Last run requests|Запросы последнего запуска/,
  noTools: /Ответ без инструментов/,
} as const;
export const workspace = {
  fileName: "новый файл.png",
  name: "Имя",
} as const;
export const russianLabels = {
  "Review call limit reached": "Исчерпан лимит вызовов арбитра",
  "Schedule paused": "Расписание приостановлено",
  Reasoning: "Рассуждения",
  "Page address": "Адрес страницы",
  "CAPTCHA bypass": "Обход CAPTCHA",
  "Open in system browser": "Открыть в системном браузере",
  "New tab": "Новая вкладка",
  "Close active tab": "Закрыть активную вкладку",
  Retry: "Повторить",
  Save: "Сохранить",
  "Help for CAPTCHA bypass": "Подсказка для «Обход CAPTCHA»",
  "CAPTCHA model": "Модель для CAPTCHA",
  "Could not save settings.": "Не удалось сохранить настройки.",
  "Settings saved.": "Настройки сохранены.",
  "will ask for app access": "запросит доступ",
  "Visual access": "Визуальный доступ",
  Allowed: "Разрешено",
  "Help for Accessibility": "Подсказка для «Универсальный доступ»",
  "Open Settings": "Открыть настройки",
  Continue: "Продолжить",
  "Model context tokens": "Контекст модели, токенов",
  "Maximum output tokens": "Максимальный ответ, токенов",
  "Next requests": "Следующие запросы",
  "Request settings": "Настройки запроса",
  "Action approval: Ask": "Подтверждение действий: Спрашивать",
  Edit: "Редактировать",
  "Next request text": "Текст следующего запроса",
  "Save and revalidate": "Сохранить и перепроверить",
  "Request queue": "Очередь запросов",
  Dictate: "Диктовать",
  Done: "Готово",
  "Try ": "Попробовать ",
  "Device offline": "Устройство отключено",
  "Last run requests: 2": "Запросы последнего запуска: 2",
  "Attempt history": "История попыток",
  "Text continuation · Completed": "Продолжение текста · Завершена",
  "Last run requests: 1": "Запросы последнего запуска: 1",
  "Response stopped.": "Ответ остановлен.",
  "Image generation model": "Модель для создания изображений",
  "Image editing model": "Модель для редактирования изображений",
  Off: "Отключено",
  "Images · Image editing": "Изображения · Редактирование",
  "Use masks": "Использовать маски",
  "Image protocol": "Протокол изображений",
  "API accepts a PNG mask": "API принимает PNG-маску",
  "Reset image settings": "Сбросить параметры изображений",
  "Open navigation": "Открыть меню",
  Tasks: "Задания",
  Extensions: "Расширения",
  Settings: "Настройки",
  Administration: "Администрирование",
  "Recovery boundary · 3": "Граница восстановления · 3",
  "Round results saved": "Результаты раунда сохранены",
  "Automatic recovery stopped": "Автовосстановление остановлено",
  "Some tool results are missing. Review saved actions before continuing.":
    "Не все результаты инструментов сохранены. Проверьте действия перед продолжением.",
  "Recovery queued": "Восстановление поставлено в очередь",
  Group: "Группа",
  Cancel: "Отмена",
  "Availability ": "Доступность ",
  "Search models": "Поиск моделей",
  "Keep editing": "Продолжить редактирование",
  "Discard changes": "Не сохранять",
  "Reviewer calls per run": "Проверок арбитра на запуск",
  "Output tokens per review": "Выходных токенов на проверку",
  Revoke: "Отозвать",
  "No saved permissions.": "Сохранённых разрешений нет.",
  "The reviewer is checking this action…": "Арбитр проверяет действие…",
  "Review myself": "Решить самостоятельно",
  "Explain a refusal": "Объяснить отказ",
  "Why should the agent skip this?": "Почему не выполнять это действие?",
  "Approval options": "Варианты разрешения",
  "git diff … · this conversation": "git diff … · в этой беседе",
  "Allow and remember": "Разрешить и запомнить",
  "No permissions selected": "Нет выбранных прав",
  "Save permissions": "Сохранить права",
  "Clear all": "Снять все",
  "This run": "До конца запуска",
  "Send for another review": "Отправить на повторную проверку",
  "Add provider": "Добавить провайдера",
  "Provider preset": "Шаблон провайдера",
  "Google Cloud project ID": "ID проекта Google Cloud",
  "Save provider": "Сохранить провайдера",
  "Model ID": "ID модели",
  "Test catalog": "Проверить каталог",
  "Test reply": "Проверить ответ",
  "Enter an API key.": "Введите API-ключ.",
  "Connection name": "Название подключения",
  "API key": "API-ключ",
  Completed: "Завершено",
  "Interrupted — result unconfirmed": "Прервано — результат не подтверждён",
  "Result details": "Подробности результата",
  "Batch result": "Результат группы чтений",
  Cancelled: "Отменено",
  "Model: GPT 5.5, medium": "Модель: GPT 5.5, средне",
  "Find a model…": "Найти модель…",
  "Reasoning effort Medium": "Усилие рассуждений Средне",
  High: "Высоко",
  "Model: GPT 5.5, high": "Модель: GPT 5.5, высоко",
  "Model: GPT 5.5, low": "Модель: GPT 5.5, низко",
  "Model: Vision": "Модель: Vision",
  "Researchers: 1": "Исследователи: 1",
  "Open read": "Открыть чтение",
  "Stop run and research": "Остановить запуск и исследование",
  "Stopped · fixture": "Остановлен · fixture",
  "Apply rollback…": "Применить откат…",
  "Confirm rollback of these files": "Подтверждаю возврат этих файлов",
  "restored.ts · Restore acknowledged": "restored.ts · Возврат подтверждён",
  "untouched.ts · Not attempted": "untouched.ts · Не выполнялся",
  "Preview rollback of entire run": "Предпросмотр отката всего запуска",
  Conflict: "Конфликт",
  Unsupported: "Не поддерживается",
  "Original change": "Исходная запись",
  "Last change": "Последняя запись",
  Reload: "Перезагрузить",
  Back: "Назад",
  Forward: "Вперёд",
  "File changes": "Изменения файлов",
  "Saved diff": "Сохранённый diff",
  "Saved local workspace": "Снимок локальной рабочей папки",
  "Before line 1": "До строка 1",
  "Last line": "Последняя строка",
  "First line": "Первая строка",
  "Discuss selection": "Обсудить выделенное",
  "Steps: 3": "Шаги: 3",
  "Approve and start": "Подтвердить и начать",
  "Edit plan": "Изменить план",
  Task: "Задача",
  "Task plan": "План задачи",
  "Awaiting approval": "Ждёт разрешения",
  " · Show in history": " · Показать в истории",
  "Action parameters and details": "Параметры и детали действия",
  "Only this action with these parameters. No permission is saved.":
    "Только это действие с указанными параметрами. Разрешение не сохраняется.",
  "Allow once": "Разрешить один раз",
  "Environment and status": "Переменные и статусы",
  "Compact context": "Сжать контекст",
  "Navigation until disconnected": "Навигация до отключения",
  "Connection interrupted. Retrying…": "Связь прервана. Повторяем загрузку…",
  "Create task": "Создать задание",
  Name: "Название",
  "Test connection": "Проверить подключение",
  "Available to agent": "Доступен агенту",
  Disabled: "Выключен",
  Delete: "Удалить",
  "Like Reports": "Нравится Reports",
  "Search catalog": "Поиск по каталогу",
  Install: "Установить",
  "Send answer": "Отправить ответ",
  "Work done": "Ход работы",
  "Commands · 1": "Команды · 1",
  "Image analysis model": "Модель для распознавания изображений",
  "Task instructions": "Инструкция задания",
  Next: "Далее",
  "Result conversation": "Беседа для результата",
  Frequency: "Периодичность",
  "Maximum runs": "Максимум запусков",
  Files: "Файлы",
  "New file": "Новый файл",
  "Close workspace": "Закрыть рабочую область",
} as const;
