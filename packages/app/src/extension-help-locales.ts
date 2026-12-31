import type { Language } from "@runoza/ui/language";
import { localizedPair } from "@runoza/ui/language";
const hints = {
  // Organization catalog
  librarySearch: [
    "Введите одно или несколько слов. Поиск учитывает название, описание, автора, категорию и названия скиллов в наборе. Очистите строку, чтобы снять ограничение.",
    "Enter one or more words from the name, description, author, category or a set member’s name. Clear the box to remove the search.",
  ],
  libraryType: [
    "Скилл содержит инструкции для одной задачи. Набор объединяет несколько скиллов для совместной установки.",
    "A skill contains instructions for one task. A set groups skills you can install together.",
  ],
  libraryCategory: [
    "Выберите тему, чтобы сузить список. «Все категории» сохраняет остальные фильтры.",
    "Choose a topic to narrow the list. All categories keeps your other filters.",
  ],
  libraryFilter: [
    "Покажите записи по источнику или состоянию установки. Фильтр меняет только список на экране.",
    "Filter by source or installation status. This only changes which entries you see.",
  ],
  librarySort: [
    "По умолчанию первыми идут записи с наибольшим числом лайков. Сортировка по названию упорядочит их по алфавиту.",
    "The most liked entries appear first by default. Choose By name for alphabetical order.",
  ],
  directories: [
    "Обновление перечитает SKILL.md и SKILLSET.json. Удалённые записи скроются после успешной проверки. При ошибке сохранится прежний каталог.",
    "Refresh reads SKILL.md and SKILLSET.json again. Removed entries disappear after a successful scan. An error keeps the previous catalog.",
  ],
  installDefault: [
    "Сразу задаёт установку по умолчанию для новых и текущих пользователей. Выключите, чтобы оставить запись в каталоге для самостоятельной установки. Личный выбор сохранится.",
    "Immediately sets the default for new and existing users. Switch off to leave the entry available for manual installation. Personal choices are preserved.",
  ],
  install: [
    "Установите, чтобы агент мог найти скилл. Отключение сохранит запись в каталоге. У скилла и набора могут быть разные настройки.",
    "Install to let the agent find the skill. Disabling keeps the entry in the catalog. A skill and its set can have different settings.",
  ],
  reset: [
    "Убирает ваш выбор установки и закрепления. Снова действуют настройки наборов и общие правила.",
    "Removes your installation and pinning preference. Set preferences and shared defaults apply again.",
  ],
  resetDefault: [
    "Снимает отдельную настройку скилла. Установка и закрепление по умолчанию снова зависят от наборов, в которые он входит.",
    "Removes the individual skill default. Its sets once again determine installation and pinning by default.",
  ],
  pinLibrary: [
    "Агент сразу увидит названия, описания и версии закреплённых скиллов. Полные инструкции он загрузит при необходимости. Открепление оставляет скиллы установленными.",
    "The agent sees pinned skill names, descriptions and versions up front. It loads instructions when needed. Unpinning keeps skills installed.",
  ],
  name: [
    "До 100 символов. Для команды / используйте строчные латинские буквы и цифры, разделяйте слова дефисами, например weekly-review. Для других названий Runóza создаст команду из идентификатора версии.",
    "Up to 100 characters. For a / command, use lowercase English letters and digits, separating words with hyphens, as in weekly-review. For other names, Runóza generates a command from the version ID.",
  ],
  setName: [
    "Укажите общее название набора до 100 символов. Через / вызываются только отдельные скиллы.",
    "Name this set in up to 100 characters. Only individual skills can be invoked with /.",
  ],
  description: [
    "Опишите назначение набора в Markdown. До 4000 символов. Перед публикацией проверьте предпросмотр.",
    "Describe this set in up to 4,000 characters of Markdown. Preview it before publishing.",
  ],
  category: [
    "Выберите тему из списка. Если ни одна тема не подходит, оставьте «Общее».",
    "Choose a topic from the list. Use General if none fits.",
  ],
  members: [
    "Выберите от 1 до 256 доступных скиллов из общего каталога. Состав увидит вся организация. Вложенные наборы не поддерживаются.",
    "Select 1–256 available skills from the shared catalog. Everyone in the organization can see the members. Nested sets are unsupported.",
  ],
  instructions: [
    "Опишите шаги, проверки и формат результата в Markdown, до 32 000 символов. Инструкции видны тем, кому доступен скилл. Не добавляйте ключи и пароли.",
    "Describe steps, checks and output in Markdown, up to 32,000 characters. Anyone with access to the skill can read it. Leave out keys and passwords.",
  ],

  // Extension management and version history
  searchSkills: [
    "Ищите по названию или описанию скилла. Очистите строку, чтобы увидеть все доступные скиллы.",
    "Search by skill name or description. Clear the box to see all available skills.",
  ],
  searchMcp: [
    "Введите часть названия подключения. Очистите строку, чтобы увидеть все доступные подключения.",
    "Enter part of a connection name. Clear the box to see all available connections.",
  ],
  skillDescription: [
    "Опишите, когда применять скилл, до 500 символов. Это необязательное поле помогает агенту найти подходящий скилл.",
    "Describe when to use the skill in up to 500 characters. This optional field helps the agent find a relevant skill.",
  ],
  visibility: [
    "По умолчанию скилл личный. Выберите проект или организацию, чтобы поделиться инструкциями. При добавлении новой версии круг читателей не меняется.",
    "Skills are personal by default. Choose a project or organization to share the instructions. Publishing a new version keeps the same audience.",
  ],
  project: [
    "Выберите проект, в котором у вас есть права на изменение. Его участники смогут видеть расширение.",
    "Choose a project where you have write access. Members of that project will be able to see the extension.",
  ],
  version: [
    "Выберите версию для просмотра. Чтобы использовать её в своей учётной записи, нажмите «Закрепить эту версию для меня». Версии только для ручного вызова закрепить нельзя.",
    "Choose a version to preview. Select Pin this version for me to use it on your account. Manual-only versions cannot be pinned.",
  ],
  compare: [
    "Показывает добавленные и удалённые строки относительно предыдущей версии. Для первой версии виден исходный текст.",
    "Shows lines added or removed since the preceding version. The first version shows the original text.",
  ],
  upload: [
    "Выберите ZIP или папку с одним SKILL.md. В ZIP допускается общая папка навыка. В заголовке файла нужны name и description. До 128 файлов, 10 МиБ на файл и 20 МиБ на пакет. Каждый импорт папки или ZIP создаёт отдельный скилл.",
    "Choose a folder or ZIP with one SKILL.md. A ZIP can include an enclosing folder. Include name and description in the file header. Up to 128 files, 10 MiB each and 20 MiB total. Each folder or ZIP import creates a separate skill.",
  ],
  importScope: [
    "Оставьте личный доступ или выберите проект с правом записи. Проверьте содержимое перед импортом — участники проекта увидят расширение.",
    "Keep it personal or select a project where you have write access. Review the contents before import because project members can see the extension.",
  ],
  catalogProject: [
    "Выберите проект, чтобы увидеть и его расширения. Смена проекта возвращает область настройки к «Для меня».",
    "Choose a project to include its extensions. Changing the project resets the settings scope to For me.",
  ],
  catalogScope: [
    "Выберите, для кого сохранять изменения. «Для меня» меняет ваши настройки, «Для проекта» — общие настройки проекта. Запрет организации действует для всех.",
    "Choose whose settings to change. For me saves personal preferences. For the project changes shared settings. Organization restrictions apply to everyone.",
  ],
  catalogSearch: [
    "Введите часть названия или описания. Очистите строку, чтобы увидеть весь список на текущей вкладке.",
    "Enter part of the name or description. Clear the box to see every entry in this tab.",
  ],
  enable: [
    "Сразу сохраняет выбор в указанной области. Включённое расширение можно использовать в следующих запросах при наличии прав.",
    "Saves the choice immediately in the selected scope. Enabled extensions are available for future requests, subject to permissions.",
  ],
  pinSkill: [
    "Закрепляет текущую версию. Агент сразу увидит имя и описание, а инструкции загрузит по запросу. Скиллы только для ручного вызова закрепить нельзя.",
    "Pins the current version. The agent sees the name and description up front and loads instructions on demand. Manual-only skills cannot be pinned.",
  ],
  pinMcp: [
    "Агент получит сохранённые схемы разрешённых инструментов заранее. Для HTTP обновите инструменты в каталоге. Без сохранённых схем закрепление недоступно. Разрешения не меняются.",
    "Preloads cached schemas for allowed tools. For HTTP, refresh tools in the catalog. Pinning requires cached schemas and leaves permissions unchanged.",
  ],
  // MCP configuration
  origins: [
    "Добавьте только доверенные адреса, например http://192.168.1.100:9584. Пустой список снимает исключения организации. Адреса из конфигурации сервера остаются разрешёнными.",
    "Add only trusted origins such as http://192.168.1.100:9584. Clearing the list removes organization exceptions. Origins allowed by server configuration remain allowed.",
  ],
  mcpVisibility: [
    "По умолчанию подключение доступно только вам. В проекте или организации другие пользователи увидят его настройки и разрешённые инструменты. Каждый вводит свой ключ.",
    "Connections are personal by default. Sharing with a project or organization exposes the configuration and allowed tools. Each user supplies their own credentials.",
  ],
  mcpName: [
    "До 100 символов, например «База знаний». Переименование сохраняет личные ключи.",
    "Enter up to 100 characters, such as Knowledge base. Renaming preserves personal credentials.",
  ],
  transport: [
    "Для сервиса по URL выберите HTTP, для запуска программы в рабочей области — stdio. Переключение очищает адрес и команду. После сохранения смены транспорта потребуется повторная авторизация.",
    "Choose HTTP for a URL or stdio to run a program in a workspace. Switching clears the address and command. Saving a transport change requires reauthorization.",
  ],
  command: [
    "Сначала установите программу в рабочей области. На первой строке укажите программу, например node, далее по одному аргументу на строку, например server.mjs. До 32 строк по 2 000 символов. Не добавляйте секреты.",
    "Install the program in the workspace first. Put the executable on the first line, such as node, then one argument per line, such as server.mjs. Up to 32 lines of 2,000 characters each. Keep secrets out of the command.",
  ],
  allowed: [
    "До 2 000 уникальных имён по 1–64 символа. Допустимы латинские буквы, цифры, дефис, точка и подчёркивание. Введите по одному имени на строку или выберите из найденных. Пустой список запрещает все вызовы.",
    "Enter up to 2,000 unique names, one per line, or select discovered tools. Each name takes 1–64 Latin letters, digits, hyphens, dots or underscores. An empty list blocks all calls.",
  ],
  discover: [
    "Заполняет ваш кеш по сохранённому адресу с вашей авторизацией. Разрешения не меняются. Если адрес изменился, сначала сохраните его и войдите заново.",
    "Updates your cache using the saved endpoint and your credentials. Permissions stay unchanged. If the endpoint changed, save it and reconnect first.",
  ],
  allowAll: [
    "Заменяет выбор всем найденным списком, включая инструменты, способные изменять данные. Проверьте его перед сохранением.",
    "Replaces the selection with the entire discovered list, which may include tools that modify data. Review it before saving.",
  ],
  available: [
    "Выключите, чтобы приостановить доступ к подключению для всех его пользователей. Настройки и личные ключи сохранятся.",
    "Switch off to suspend this connection for everyone who uses it. Its settings and personal credentials are preserved.",
  ],
  bearer: [
    "Вставьте токен без слова Bearer. Сохранение заменит ваш ключ, а пустое поле удалит его. Чтобы ничего не менять, нажмите «Отмена».",
    "Paste the token without the word Bearer. Saving replaces your key, and saving an empty field deletes it. Choose Cancel to keep it unchanged.",
  ],
} satisfies Record<string, [string, string]>;

export const extensionHelp = (locale: Language) => (key: keyof typeof hints) =>
  localizedPair(locale, hints[key]);
