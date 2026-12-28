const en = {
  collapse: "Collapse navigation",
  expand: "Expand navigation",
  openMenu: "Open navigation",
  closeMenu: "Close navigation",
  workspace: "Workspace",
  settings: "Settings",
  languageHelp:
    "Switch between English and Russian. This changes interface labels immediately and keeps messages in their original language.",
  themeHelp:
    "Switch between light and dark. This device remembers the choice. Other users’ settings stay unchanged.",
  accountHint: "Profile, sign-in methods and active sessions.",
  adminHint: "Manage people, access and organization settings.",
  providersHint:
    "Connect model services and choose which models people can use.",
  projectsHint:
    "Keep related conversations, instructions and files in one place.",
  providerType: "Provider type",
  providerKey: "API key",
  keyNew:
    "Enter a key from your provider. It is stored encrypted on the Runóza server.",
  keyKeep:
    "Leave blank to keep the saved key. Enter a new key only to replace it.",
  keyLocal:
    "Enter a key or select the option below for a server without authentication.",
  keyChanged:
    "The address has changed. Re-enter a key for this server, or explicitly select “No authentication”. The old key will not be sent to a new address.",
  noAuth: "This server does not require authentication",
  endpointHelp:
    "Enter the API base URL, usually ending in /v1, without /chat/completions. It must be reachable from the Runóza server. For services on a Docker Desktop host, try host.docker.internal.",
  modelsHelp:
    "One model ID per line. Only these models appear in chat. You can retrieve IDs from a saved connection or enter them manually.",
  modelsInvalid: "Use at most 100 model IDs, each up to 200 characters.",
  nameRequired: "Enter a name.",
  keyRequired: "Enter an API key.",
  valueTooLong: "This value is too long.",
  urlInvalid:
    "Enter an HTTP(S) address without credentials, query or fragment.",
  openrouterUrl: "For OpenRouter use https://openrouter.ai/api/v1.",
  saveProvider: "Save provider",
  providerSaved: "Provider saved.",
  savedTest: "Test saved connection",
  saveBeforeTest: "Save your changes before testing the connection.",
  noProviders: "No providers yet",
  noProvidersHint:
    "Add OpenRouter or connect your own OpenAI-compatible service.",
  selectProvider: "Select a provider to edit its connection.",
  optional: "Optional",
  instructionsHelp:
    "Set the language, tone or rules for every chat in the project. Leave blank for no extra instructions. After editing, check any pending requests in the queue.",
  instructionsExample:
    "For example: You help our support team. Answer in Russian, keep replies concise and ask for missing details instead of guessing.",
  instructionsShort: "Applied to every new model response in this project.",
  projectFiles: "Project files",
  personalFiles: "Personal files",
  projectFilesHint:
    "A shared library for project members. Uploading does not send files to a model. In a project chat, open Attachments and select the files to include in a message.",
  personalFilesHint:
    "Only you can access these files. Select them in Attachments when you want to include them in a personal chat.",
  filePrivacy:
    "When you attach a file and send a message, its text goes to the chat model. Image tools send selected pixels to the configured analysis or editing model. Files are not automatically indexed or included in all conversations.",
  formats:
    "Text, code, PNG, JPEG or WebP. In a chat, supported uploads are attached to the draft immediately.",
  uploadShort: "Drop files here or choose them on your device.",
  fileLimits: "File size and supported formats",
  fileCancelled: "Upload cancelled. You can upload the file again.",
  uploadFile: "Uploading",
  loading: "Loading…",
  settingsTab: "Instructions",
  filesTab: "Files",
  membersTab: "Members",
  membersHelp:
    "Editors can change instructions, files and conversations. Viewers can only read and download. Granting access again replaces the existing member’s role.",
  noMembers: "This project has no invited members yet.",
  memberMissing:
    "No active user with this email was found in your organization.",
  emailInvalid: "Enter a valid email address.",
  saved: "Changes saved.",
  createProjectHelp:
    "Give the project a name. Instructions are optional; you can add them later.",
  danger: "Delete project",
  dangerHelp:
    "Deletes this project, its conversations and files for all members. This cannot be undone.",
  cancel: "Cancel",
  discard: "Discard changes",
  unsaved: "Discard unsaved changes?",
  unsavedHint: "Your edits have not been saved.",
  edit: "Edit",
  projectScope: "Conversation space",
  projectScopeHelp:
    "Choose a project before starting a conversation. Its instructions and shared files will be available here. An existing conversation keeps its original space.",
  personalChat: "Personal conversation",
  projectLocked: "To choose a different project, start a new conversation.",
  conversationActions: "Conversation actions",
  exportHelp:
    "Exports available conversations and metadata. File contents are downloaded separately.",
  oidcHelp:
    "Connect an OpenID Connect identity provider to let people sign in through your organization.",
  clientIdHelp:
    "The application client ID registered with your identity provider.",
  flagsHelp: "Controls feature availability across the organization.",
  notAvailable: "Not available yet",
  choose: "Choose",
  fileActions: "File actions",
  membersCount: "Members",
  refresh: "Refresh",
  projectSaved: "Project saved.",
  createChat: "Open a project chat",
  invalid: "Check the highlighted fields.",
  passwordHelp:
    "Use 12–128 characters. Changing your password ends active sessions. Paired computers stay linked until you revoke them.",
  signinHelp: "Sign in with your organization account.",
  nameHelp: "The name other people in your organization will see.",
};
const ru: Record<keyof typeof en, string> = {
  collapse: "Свернуть меню",
  expand: "Развернуть меню",
  openMenu: "Открыть меню",
  closeMenu: "Закрыть меню",
  workspace: "Рабочее пространство",
  settings: "Настройки",
  languageHelp:
    "Переключает интерфейс между русским и английским. Подписи изменятся сразу. Сообщения останутся на исходном языке.",
  themeHelp:
    "Переключает светлую и тёмную тему. Выбор запомнится на этом устройстве. У других пользователей оформление не изменится.",
  accountHint: "Профиль, способы входа и активные сессии.",
  adminHint: "Пользователи, права доступа и настройки организации.",
  providersHint:
    "Подключите сервисы моделей и выберите модели, доступные в чатах.",
  projectsHint: "Объединяйте связанные беседы, инструкции и файлы.",
  providerType: "Тип провайдера",
  providerKey: "API-ключ",
  keyNew:
    "Введите ключ из кабинета провайдера. Он хранится на сервере Runóza в зашифрованном виде.",
  keyKeep:
    "Оставьте пустым, чтобы сохранить текущий ключ. Введите новый только для замены.",
  keyLocal:
    "Введите ключ или отметьте ниже, что сервер работает без авторизации.",
  keyChanged:
    "Адрес изменён. Введите ключ для нового сервера или явно выберите «Без авторизации». Старый ключ не будет отправлен на новый адрес.",
  noAuth: "Этот сервер работает без авторизации",
  endpointHelp:
    "Укажите базовый адрес API, обычно с /v1, без /chat/completions. Он должен открываться с сервера Runóza. Для сервиса на хосте Docker Desktop подойдёт host.docker.internal.",
  modelsHelp:
    "По одному ID модели на строку. Только эти модели появятся в чате. ID можно получить из сохранённого подключения или ввести вручную.",
  modelsInvalid: "Не более 100 моделей, до 200 символов в каждом ID.",
  nameRequired: "Введите название.",
  keyRequired: "Введите API-ключ.",
  valueTooLong: "Слишком длинное значение.",
  urlInvalid:
    "Введите HTTP(S)-адрес без логина, пароля, параметров и фрагмента.",
  openrouterUrl: "Для OpenRouter используйте https://openrouter.ai/api/v1.",
  saveProvider: "Сохранить провайдера",
  providerSaved: "Провайдер сохранён.",
  savedTest: "Проверить сохранённое подключение",
  saveBeforeTest: "Сначала сохраните изменения, затем проверьте подключение.",
  noProviders: "Провайдеров пока нет",
  noProvidersHint:
    "Добавьте OpenRouter или подключите свой OpenAI-совместимый сервис.",
  selectProvider: "Выберите провайдера, чтобы изменить подключение.",
  optional: "Необязательно",
  instructionsHelp:
    "Задайте язык, стиль или правила для всех бесед проекта. Оставьте поле пустым, если общих инструкций нет. После изменения проверьте ожидающие запросы в очереди.",
  instructionsExample:
    "Например: Ты помогаешь нашей службе поддержки. Отвечай на русском, кратко и по делу. Если данных недостаточно, уточни их, а не придумывай.",
  instructionsShort:
    "Применяются к каждому новому ответу модели в этом проекте.",
  projectFiles: "Файлы проекта",
  personalFiles: "Личные файлы",
  projectFilesHint:
    "Общая библиотека для участников проекта. Загрузка сама по себе не отправляет файлы модели. В чате проекта откройте «Вложения» и выберите файлы для конкретного сообщения.",
  personalFilesHint:
    "Эти файлы доступны только вам. Выбирайте их во «Вложениях», когда хотите добавить к сообщению в личном чате.",
  filePrivacy:
    "Когда вы прикрепляете файл и отправляете сообщение, текст получает модель чата. Инструменты передают выбранные изображения модели анализа или редактирования. Файлы не индексируются автоматически и не добавляются во все беседы.",
  formats:
    "Текст, код, PNG, JPEG или WebP. В чате подходящие файлы сразу добавятся к черновику.",
  uploadShort: "Перетащите файлы сюда или выберите на устройстве.",
  fileLimits: "Размер и поддерживаемые форматы",
  fileCancelled: "Загрузка отменена. Можно загрузить файл заново.",
  uploadFile: "Загружается",
  loading: "Загрузка…",
  settingsTab: "Инструкции",
  filesTab: "Файлы",
  membersTab: "Участники",
  membersHelp:
    "Редактор может менять инструкции, файлы и беседы. Читатель может просматривать и скачивать. Если участник уже добавлен, повторная выдача доступа заменит его роль.",
  noMembers: "В проект пока не приглашены участники.",
  memberMissing: "В организации не найден активный пользователь с таким email.",
  emailInvalid: "Введите корректный email.",
  saved: "Изменения сохранены.",
  createProjectHelp:
    "Дайте проекту название. Инструкции необязательны — их можно добавить позже.",
  danger: "Удалить проект",
  dangerHelp:
    "Проект, его беседы и файлы будут удалены для всех участников. Отменить это действие нельзя.",
  cancel: "Отмена",
  discard: "Не сохранять",
  unsaved: "Не сохранять изменения?",
  unsavedHint: "Внесённые изменения ещё не сохранены.",
  edit: "Редактировать",
  projectScope: "Пространство беседы",
  projectScopeHelp:
    "Выберите проект до начала беседы: здесь будут доступны его инструкции и общие файлы. Пространство существующей беседы изменить нельзя.",
  personalChat: "Личная беседа",
  projectLocked: "Чтобы выбрать другой проект, начните новую беседу.",
  conversationActions: "Действия с беседой",
  exportHelp:
    "Экспортирует доступные беседы и метаданные. Содержимое файлов скачивается отдельно.",
  oidcHelp:
    "Подключите OpenID Connect, чтобы пользователи могли входить через учётную запись организации.",
  clientIdHelp:
    "Идентификатор приложения, зарегистрированного у провайдера идентификации.",
  flagsHelp: "Управляет доступностью функций в организации.",
  notAvailable: "Пока недоступно",
  choose: "Выбрать",
  fileActions: "Действия с файлом",
  membersCount: "Участники",
  refresh: "Обновить",
  projectSaved: "Проект сохранён.",
  createChat: "Открыть чат проекта",
  invalid: "Проверьте выделенные поля.",
  passwordHelp:
    "От 12 до 128 символов. При смене пароля активные сессии завершатся. Привязка компьютеров сохранится, пока вы не отзовёте доступ.",
  signinHelp: "Войдите с учётной записью вашей организации.",
  nameHelp: "Это имя увидят другие пользователи вашей организации.",
};
export const uxLocales = { en, ru };
export const uxText = (locale: "en" | "ru") => (key: keyof typeof en) =>
  uxLocales[locale][key];
