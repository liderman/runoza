import type { Locale } from "./locales.ts";
import type { TrustCapability } from "@runoza/contracts";

const en = {
  organization:
    "Enter the name your team uses, for example Atlas. The first administrator and subsequent accounts belong to this organization.",
  token:
    "Copy the value of BOOTSTRAP_TOKEN from the server’s .env file. It creates the first administrator. Keep it private and use your password for future sign-ins.",
  adminEmail:
    "Use an address you control. You’ll use it to sign in as the first system administrator.",
  signInEmail:
    "Enter the email of your account on this server. If you only use SSO, use the SSO button when available.",
  signInPassword:
    "Enter your local Runóza password. For an SSO-only account, sign in through your organization.",
  currentPassword:
    "Enter your current local Runóza password. If you only use SSO, manage your password with your identity provider.",
  firstPassword:
    "Choose a unique password of 12–128 characters. Keep it for signing in to this server.",
  newEmail:
    "Enter an unused email address for local sign-in. Runóza does not send an invitation.",
  newPassword:
    "Set an initial password of 12–128 characters. Share it privately and ask the user to change it after signing in.",
  role: "Choose Member for everyday work. Organization administrators can also manage users and features and view the activity log. Grant project access separately.",
  systemAdmin:
    "Adds control of system settings, models, SSO and other system administrators. Turning it off leaves the organization role in place. Saving ends active sessions.",
  disabled:
    "Saving with this switch on blocks sign-in and closes active sessions. Turn it off and save to restore access without recreating the account.",
  deleteEmail:
    "Type the address above exactly to confirm permanent removal. To suspend access temporarily, cancel and use Disabled.",
  resetPassword:
    "Replaces the local password, ends sessions and revokes desktop devices. SSO-only accounts have no local password to reset.",
  repeatPassword:
    "Re-enter the same password to enable Reset password. Cancel to leave it unchanged.",
  issuer:
    "Copy the exact HTTPS issuer URL from the provider’s OpenID configuration. Include the tenant path, if any. Changing this URL requires the client secret again.",
  secret:
    "Enter the secret for this client on first setup and whenever the issuer or Client ID changes. Otherwise leave it blank to keep the stored secret, or enter a replacement.",
  enabled:
    "Save to offer SSO at sign-in and allow account linking. Turning this off keeps local sign-in available but prevents SSO-only users from signing in.",
  allowSignup:
    "With SSO enabled, a verified new email can create a Member account. Leave off to restrict SSO sign-in to linked accounts. Existing accounts must always link explicitly.",
  link: "Sign in again if more than 10 minutes have passed. Confirm your organization account to use it for future sign-ins. Your local password stays valid.",
  session:
    "Ends only this sign-in immediately. Revoking your current session signs you out. Revoke a paired computer separately under Desktop devices.",
  device:
    "Stops this device from receiving jobs and ends its device sessions. Local files stay on the computer. Pair again to reconnect.",
  reviewer:
    "Makes the reviewer available to the organization after saving. Users choose it per conversation. With it off, actions needing review go to the user.",
  testModel:
    "Select one reviewer to test with its current settings. This does not change the order of reviewers or save your edits.",
  testInput:
    "Start with five synthetic examples. Selecting a recent action sends details of your private chat to the chosen model when you start the test. No tools run.",
  revoke:
    "Removes this rule immediately. Future actions follow the remaining rules and selected mode. Completed actions are unaffected.",
  accessibility:
    "Allow Runóza in macOS to share selected windows. This alone does not share any window. Without permission, the agent cannot inspect app controls.",
  screen:
    "Needed for screenshots and text recognition. Leave off for control descriptions alone. Check shared windows for private information before enabling visual access.",
};

const ru: Record<keyof typeof en, string> = {
  organization:
    "Введите название команды или компании, например «Атлас». К этой организации будут относиться первый администратор и новые пользователи.",
  token:
    "Скопируйте значение BOOTSTRAP_TOKEN из файла .env на сервере. Оно нужно для создания первого администратора. Храните токен в тайне. Для следующих входов используйте пароль.",
  adminEmail:
    "Укажите свою почту. По этому адресу вы будете входить как первый администратор системы.",
  signInEmail:
    "Введите почту своего аккаунта на этом сервере. Если у вас только единый вход, воспользуйтесь кнопкой SSO, когда она доступна.",
  signInPassword:
    "Введите локальный пароль Runóza. Если вы пользуетесь только SSO, войдите через учётную запись организации.",
  currentPassword:
    "Введите действующий локальный пароль Runóza. Если вы входите только через SSO, поменяйте пароль у провайдера единого входа.",
  firstPassword:
    "Задайте уникальный пароль длиной от 12 до 128 символов. Сохраните его для входа на этот сервер.",
  newEmail:
    "Укажите свободный адрес для входа. Runóza не отправляет приглашение по почте.",
  newPassword:
    "Задайте начальный пароль длиной от 12 до 128 символов. Передайте его лично и попросите пользователя сменить пароль после входа.",
  role: "Для обычной работы выберите «Участник». Администратор организации также управляет пользователями и функциями и видит журнал действий. Доступ к проектам выдаётся отдельно.",
  systemAdmin:
    "Даёт доступ к системным настройкам, моделям, SSO и управлению другими администраторами системы. При отключении останется роль в организации. Сохранение завершит активные сессии.",
  disabled:
    "Включите и сохраните, чтобы запретить вход и завершить активные сессии. Для возврата доступа снимите отметку и сохраните изменения. Аккаунт и данные сохранятся.",
  deleteEmail:
    "Введите адрес в точности как показано выше, чтобы подтвердить безвозвратное удаление. Для временной блокировки вернитесь назад и включите «Отключён».",
  resetPassword:
    "Сброс заменит локальный пароль, завершит сессии и отзовёт доступ устройств. У аккаунтов только с SSO нет локального пароля для сброса.",
  repeatPassword:
    "Введите тот же пароль ещё раз, чтобы стала доступна кнопка сброса. При отмене пароль останется прежним.",
  issuer:
    "Скопируйте точный HTTPS-адрес issuer из конфигурации OpenID у провайдера вместе с путём вашей организации, если он есть. При смене адреса заново введите секрет клиента.",
  secret:
    "Введите секрет при первой настройке и при смене issuer или Client ID. В остальных случаях оставьте поле пустым, чтобы сохранить прежний секрет, или укажите новый для замены.",
  enabled:
    "После сохранения появятся вход и привязка через SSO. При отключении останется вход по локальному паролю. Пользователи только с SSO войти не смогут.",
  allowSignup:
    "При включённом SSO новый подтверждённый адрес получит роль участника. Если выключить, через SSO войдут только привязанные аккаунты. Существующий аккаунт всегда нужно привязать вручную.",
  link: "Если прошло больше 10 минут, войдите заново. Подтвердите аккаунт организации, чтобы использовать его для входа в Runóza. Локальный пароль продолжит действовать.",
  session:
    "Сразу завершает выбранную сессию. При отзыве текущей сессии вы выйдете из аккаунта. Сам компьютер отвязывается отдельно в разделе «Desktop-устройства».",
  device:
    "Устройство перестанет получать задания, его сессии завершатся. Локальные файлы останутся на компьютере. Для повторного подключения снова подтвердите код.",
  reviewer:
    "После сохранения режим станет доступен организации. Пользователь выбирает его в каждой беседе. Если отключить арбитра, спорные действия будет подтверждать сам пользователь.",
  testModel:
    "Выберите одного арбитра для теста с текущими параметрами. Порядок проверок не изменится, правки не сохранятся.",
  testInput:
    "Начните с пяти учебных примеров. Если выбрать недавнее действие, при запуске теста модель получит данные из вашего личного чата. Инструменты не запускаются.",
  revoke:
    "Сразу удаляет правило. Дальнейшие действия зависят от оставшихся правил и выбранного режима. Уже выполненные действия сохранят результат.",
  accessibility:
    "Разрешите Runóza доступ в macOS, затем выберите окна в чате. До выбора агент их не увидит. Без разрешения он не сможет читать элементы приложений.",
  screen:
    "Нужна для снимков и распознавания текста. Для чтения структуры окна можно оставить выключенной. Перед включением визуального доступа проверьте, нет ли в окнах личных данных.",
};

export const accessHelp = { en, ru };

const featureHints: Record<string, [string, string]> = {
  chat: [
    "Разрешает отправлять запросы моделям. При отключении остановятся и запуски заданий, которым нужен чат. История не удаляется.",
    "Allows requests to models. Turning it off also prevents tasks that require chat from running. Conversation history is retained.",
  ],
  code: [
    "Разрешает работу с файлами и командами в рабочей среде. Для выполнения нужна доступная среда на сервере или подключённый компьютер. Локальным MCP через stdio тоже нужен этот флажок.",
    "Enables workspace files and commands. Execution needs a server environment or a connected desktop. Local stdio MCP servers also need this option.",
  ],
  skills: [
    "Разрешает использовать библиотеку скиллов и подключать инструкции к задачам. Снятие отметки не удаляет сохранённые версии.",
    "Allows use of the skill library and skill instructions in tasks. Turning it off keeps stored versions.",
  ],
  mcp: [
    "Разрешает подключать инструменты MCP. Для вызова нужно настроить и включить конкретное подключение. Без этой функции уточнения MCP тоже недоступны.",
    "Enables MCP tools. Configure and enable a connection before use. Turning this off also prevents questions from MCP tools.",
  ],
  schedules: [
    "Открывает раздел заданий и разрешает запуски по расписанию. Для остановки одного задания используйте паузу в его настройках.",
    "Enables tasks and scheduled runs. To stop just one schedule, pause it in its own settings.",
  ],
  projectSearch: [
    "Разрешает индексировать документы проекта и искать в них фрагменты для ответа. Отключение поиска не удаляет загруженные файлы.",
    "Allows project documents to be indexed and searched for relevant passages. Turning search off keeps the uploaded files.",
  ],
  mcpForms: [
    "Включите вместе с MCP, чтобы инструменты могли задавать вопросы в чате. В заданиях по расписанию и режиме «Полный доступ» формы недоступны.",
    "Enable together with MCP so tools can ask questions through chat forms. Forms are unavailable in scheduled runs and Full access mode.",
  ],
};
export function featureHelp(key: string, locale: Locale) {
  return featureHints[key]?.[locale === "ru" ? 0 : 1];
}

export const trustHelp: Record<TrustCapability, Record<Locale, string>> = {
  read: {
    ru: "Разрешает агенту без отдельного вопроса искать и читать обычные файлы в этой области. Их содержимое может попасть к модели. Запись выдаётся отдельно.",
    en: "Lets the agent find and read ordinary files in this workspace without asking each time. The model may receive their contents. Writing takes separate permission.",
  },
  create: {
    ru: "Позволяет записывать новые файлы без отдельного вопроса. Изменение уже существующих файлов требует отдельного права.",
    en: "Allows writing new files without a separate prompt. Changing files that already exist needs a separate permission.",
  },
  edit: {
    ru: "Разрешает менять содержимое существующих файлов без отдельного вопроса. Сохраните копию важных данных, прежде чем доверить правки.",
    en: "Allows changes to existing file contents without a separate prompt. Back up important work before granting this permission.",
  },
  inspect: {
    ru: "Разрешает команды просмотра и проверки, например git status и node --check. Git и Node могут выполнить код из локальной конфигурации.",
    en: "Allows inspection commands such as git status and node --check. Git and Node may run code from local configuration.",
  },
  build: {
    ru: "Разрешает поддерживаемые команды сборки и тестов без отдельного вопроса. Скрипты проекта выполняются с правами пользователя среды.",
    en: "Allows supported build and test commands without further prompts. Project scripts run with the environment user’s privileges.",
  },
  install: {
    ru: "Разрешает загрузку зависимостей по файлу фиксации версий. Установка может обращаться к сети и менять локальные файлы. Скрипты установки остаются выключенными.",
    en: "Allows fetching dependencies from a lockfile. Installation can access the network and change local files. Install scripts stay disabled.",
  },
};
