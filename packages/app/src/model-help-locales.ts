import type { Language } from "@runoza/ui/language";
import { localizedPair } from "@runoza/ui/language";
import type { AgentLimits, ImageOverride } from "@runoza/contracts";

type Copy = readonly [ru: string, en: string];
const limits = {
  subagentSteps: [
    "Каждый субагент получает свой запас ходов на запуск. Последний ход отводится для ответа. Ноль снимает лимит шагов.",
    "Each child gets its own turns per launch. The last turn is for the answer. Zero removes the step limit.",
  ],
  codeMinutes: [
    "Ожидание согласия не учитывается. Субагенты прекращают работу с инструментами, когда остаётся 10 % общего времени. Основной агент может использовать остаток.",
    "Approval waits are excluded. Children stop using tools when 10% of the shared time remains. The main agent can use the remaining time.",
  ],
  depth: [
    "На первом уровне субагентов запускает только основной агент. На втором они сами могут поручать работу другим. Ноль отключает делегирование.",
    "At 1, only the main agent can delegate. At 2, its children can delegate too. Zero disables delegation.",
  ],
  children: [
    "Сколько субагентов можно создать суммарно на всех уровнях за один запуск. Завершённые тоже учитываются. Ноль отключает делегирование.",
    "Total children the agent can create across all levels in one run, including those already finished. Zero disables delegation.",
  ],
  fileMiB: [
    "Общий размер виртуальных файлов агента во всех чатах пользователя. Один файл занимает до 10 МиБ. Запись сверх квоты отклоняется. Уменьшение квоты не удаляет файлы.",
    "Total size of the agent’s virtual files across the user’s chats. Each file can be up to 10 MiB. Writes over the quota fail. Lowering it keeps existing files.",
  ],
  fileCount: [
    "При достижении лимита агент не сможет создавать новые виртуальные файлы в чатах пользователя. Существующие можно обновлять в пределах квоты по размеру.",
    "At this limit the agent cannot create more virtual files across the user’s chats. It can still update existing files within the storage quota.",
  ],
  webResults: [
    "Максимум ссылок на один запрос. Если агент не указал число, он получит до пяти ссылок в пределах этого лимита.",
    "Maximum links per query. When the agent omits a count, it requests up to five links within this limit.",
  ],
  webPageChars: [
    "Сколько текста агент получит при чтении найденной страницы. Длинный текст обрезается. Чем выше лимит, тем больше места может занять страница в контексте.",
    "How much text the agent receives from a search result page. Longer text is truncated. Increasing this limit can use more context.",
  ],
  webPerMinute: [
    "Один поиск и чтение двух найденных страниц расходуют три запроса. Ноль снимает ограничение Runóza. Лимиты провайдера сохраняются.",
    "One search and two page reads count as three requests. Zero removes the Runóza rate limit. Provider limits still apply.",
  ],
  imageAttempts: [
    "Общий лимит для агента и субагентов. Провайдер может тарифицировать каждый черновик. Маски и анализ не расходуют этот лимит.",
    "Shared by the agent and its children. Each draft may be billed. Masks and analysis do not count toward this limit.",
  ],
  visionTokens: [
    "Ограничивает длину текста от модели распознавания за один запрос. При нуле лимит задаёт провайдер. Само распознавание остаётся доступным, если выбрана модель.",
    "Limits the text returned by the analysis model per call. Zero leaves the limit to the provider and keeps analysis available if a model is selected.",
  ],
} satisfies Record<keyof AgentLimits, Copy>;

const images = {
  api: [
    "Начните с «Авто». Для /images выберите OpenRouter Images, для /images/generations и /images/edits — OpenAI Images, для /chat/completions с modalities — Chat Completions.",
    "Start with Auto. Use OpenRouter Images for /images, OpenAI Images for /images/generations and /images/edits, or Chat Completions for /chat/completions with modalities.",
  ],
  generate: [
    "Выберите «Да», если модель создаёт изображение по тексту без исходника. Она появится в списке генераторов после включения. При «Нет» её нельзя назначить генератором.",
    "Choose Yes if the model creates images from text alone. Once enabled, it appears in the generator list. No excludes it from that list.",
  ],
  edit: [
    "Выберите «Да», если модель изменяет присланные изображения по описанию. «Нет» исключает её из редакторов и сбрасывает настройки масок.",
    "Choose Yes if the model edits supplied images from a prompt. No removes it from the editor list and clears mask settings.",
  ],
  maxInputs: [
    "Сколько изображений редактор принимает за запрос, включая первое фото и образцы. Отдельная маска не считается. Выберите значение не выше лимита API.",
    "How many images the editor accepts per request, including the first image and references. A separate mask does not count. Stay within the API limit.",
  ],
  mask: [
    "Выберите «Да», только если API принимает отдельный PNG с прозрачной областью правки. При «Нет» включённые маски применяются локально.",
    "Choose Yes only if the API accepts a separate PNG with a transparent edit area. With No, enabled masks are applied locally.",
  ],
  useMasks: [
    "Позволяет агенту и субагентам ограничивать правку выделенной областью. По умолчанию маски выключены, и редактор работает по инструкции со всем изображением.",
    "Lets the agent and its children restrict edits to a selection. Off by default, so the editor works on the whole image from your instructions.",
  ],
  size: [
    "Выберите «Да», если API принимает размер в пикселях, например 1024×1024. При «Нет» агент не сможет задать размер таким способом.",
    "Choose Yes if the API accepts pixel dimensions such as 1024×1024. No prevents the agent from specifying size this way.",
  ],
  chat: [
    "«Да» добавляет включённую модель в выбор для переписки. Для модели, которая возвращает только изображения, выберите «Нет». Создание и редактирование настраиваются отдельно.",
    "Yes lists the enabled model for conversations. Choose No if it only returns images. Generation and editing are configured separately.",
  ],
} satisfies Record<keyof ImageOverride, Copy>;

const hints = {
  ...limits,
  ...images,
  catalogFailed: [
    "Провайдер сохранён, но каталог не загрузился. Проверьте адрес и ключ. Если сервер не поддерживает /models, добавьте модель по ID в разделе «Модели».",
    "Provider saved, but the catalog did not load. Check the URL and key. If the server lacks /models, use Add by ID under Models.",
  ],
  catalogTest: [
    "Сервер ответил на запрос списка моделей. Для обновления каталога откройте «Модели». Проверьте ответ модели отдельно.",
    "The server answered the model discovery request. Open Models to refresh the catalog. Test the model reply separately.",
  ],
  bulkLimit: [
    "За один раз можно изменить до 2000 моделей. Уточните поиск или отметьте меньше строк.",
    "You can change up to 2,000 models at a time. Narrow the search or select fewer rows.",
  ],
  preset: [
    "Шаблон подставит название, тип и адрес, а поле ключа очистит. Проверьте адрес перед вводом ключа. Можно заполнить всё вручную.",
    "A preset fills the name, type and URL and clears the key field. Check the URL before entering a key. You can also enter everything manually.",
  ],
  providerName: [
    "Это имя увидит команда при выборе модели. Дайте подключениям разные понятные названия, например «Локальный GPU» и «Облачный API».",
    "Your team sees this name when selecting a model. Give connections distinct names such as Local GPU and Cloud API.",
  ],
  providerType: [
    "Для OpenRouter выберите одноимённый тип. Для своего сервера с Chat Completions выберите совместимый API. Смена типа подставит новый адрес и очистит поле ключа.",
    "Choose OpenRouter for that service or the compatible option for your own Chat Completions server. Switching type replaces the URL and clears the key field.",
  ],
  routerKey: [
    "Для нового подключения OpenRouter нужен API-ключ. При изменении подключения с тем же адресом оставьте поле пустым, чтобы сохранить ключ, или введите новый для замены.",
    "A new OpenRouter connection needs an API key. When editing at the same URL, leave blank to keep the key or enter a new one to replace it.",
  ],
  providerKey: [
    "Скопируйте ключ из кабинета провайдера. При прежнем адресе пустое поле сохраняет текущий ключ. Для нового адреса введите ключ заново или укажите, что сервер работает без авторизации.",
    "Copy the key from the provider. Leave blank to keep it at the same URL. For a new URL, enter the key again or explicitly select a server without authentication.",
  ],
  noAuth: [
    "Отметьте только для сервера, который принимает запросы без ключа. Сохранение удалит прежний ключ. При повторном открытии флажок всегда снят.",
    "Select only for a server that accepts requests without a key. Saving clears the previous key. This box starts unchecked every time you open the form.",
  ],
  providerEnabled: [
    "Снимите флажок и сохраните, чтобы закрыть доступ ко всем моделям подключения. Каталог и настройки сохранятся. Runóza по-прежнему может запрашивать список моделей.",
    "Clear and save to make all models on this connection unavailable. The catalog and settings are kept. Runóza can still request the model list.",
  ],
  filter: [
    "Ищите по имени, ID, группе, подключению или возможностям, например «Рассуждения». Изменение запроса снимает отметки. Очистите поле, чтобы вернуть весь каталог.",
    "Search by name, ID, group, connection or capability such as Reasoning. Changing the query clears the selection. Clear the field to see the full catalog.",
  ],
  selectMatching: [
    "Отмечает все совпадения, включая строки за пределами экрана. Доступ изменится после нажатия «Включить» или «Выключить».",
    "Selects all matches, including rows outside the visible area. Access changes when you press Enable or Disable.",
  ],
  groupActions: [
    "Эти кнопки сразу меняют доступ ко всем найденным моделям группы, даже за пределами экрана. Отметки отдельных строк не влияют на действие.",
    "These buttons immediately change access to all matches in the group, including those outside the visible area. Row selections do not affect this action.",
  ],
  availability: [
    "Переключатель сразу меняет доступность модели для команды. Для работы нужно также включить подключение. Флажок слева лишь отмечает строку для группового действия.",
    "The switch immediately changes model availability for the team. Its connection must also be enabled. The checkbox on the left only selects the row for bulk actions.",
  ],
  group: [
    "Введите название группы, чтобы объединить модели в каталоге. Очистите поле для автоматической группировки по данным провайдера или ID модели.",
    "Enter a group name to organize catalog entries. Clear it to group automatically by provider data or model ID.",
  ],
  profile: [
    "«Определять автоматически» сбрасывает ручные настройки. «Не поддерживаются» скрывает выбор уровня в чате. Провайдер при этом может продолжить рассуждения. Вручную задайте только проверенные параметры API.",
    "Automatic clears manual settings. Not supported hides the chat control, but the provider may still reason. Configure manually only for verified API options.",
  ],
  levels: [
    "Выберите хотя бы один уровень, который принимает API. «Выключено» позволит явно отключать рассуждения. Для enable_thinking все остальные уровни означают «включено».",
    "Choose at least one level supported by the API. Off lets users explicitly disable reasoning. With enable_thinking all other levels turn reasoning on.",
  ],
  defaultLevel: [
    "Этот уровень используется, пока пользователь не выбрал другой в чате. При выборе настройки провайдера Runóza не отправляет уровень явно.",
    "Used until the user picks a different level in chat. With Provider default, Runóza omits the explicit reasoning setting.",
  ],
  budget: [
    "Число токенов на рассуждения для этого уровня. Введите целое число от 1024 строго меньше лимита ответа, чтобы оставить место для результата.",
    "Tokens for reasoning at this level. Enter a whole number of at least 1024 and strictly below the output limit to leave room for the answer.",
  ],
  connection: [
    "Выберите сервер, которому будет отправлен этот ID. Одна и та же модель в разных подключениях настраивается отдельно.",
    "Choose the server that will receive this ID. The same model in different connections has separate settings.",
  ],
  modelId: [
    "Скопируйте точный ID из API провайдера. Если он уже есть в этом подключении, измените его карточку. Повторное добавление сбросит ручные настройки.",
    "Copy the exact ID from the provider API. If it already exists on this connection, edit its entry. Adding it again resets manual settings.",
  ],
  title: [
    "«Авто» выбирает модель чата. Её провайдер или провайдер выбранной вами модели может получить первые 4000 символов сообщения, включая текст вложений и фрагменты правок. «Отключено» берёт начало сообщения без отдельного запроса.",
    "Auto picks an available chat model. The selected provider can receive the first 4,000 characters, including attachment text and change excerpts. Choose Off to use the opening text without an extra request.",
  ],
  vision: [
    "Выберите модель, которая принимает изображения. Её провайдер получит снимки или файлы для анализа. «Отключено» убирает отдельный инструмент распознавания и проверку черновиков.",
    "Choose a model that accepts images. Its provider receives screenshots or files for analysis. Off disables the separate analysis tool and draft checks.",
  ],
  generationModel: [
    "Выберите генератор для запросов без исходных изображений. «Отключено» убирает этот инструмент со следующего запроса. Редактор можно использовать отдельно.",
    "Select a generator for prompts without input images. Off removes this tool from the next request. The editor can still be used separately.",
  ],
  editModel: [
    "Редактор получит инструкцию и выбранные изображения. «Отключено» убирает инструмент правки со следующего запроса. Генератор продолжит работать, если выбран.",
    "The editor receives instructions and selected images. Off removes editing from the next request. A configured generator remains available.",
  ],
  searchKind: [
    "Выберите сервис, который выдал ключ. После сохранения сменить сервис нельзя. Для другого сервиса создайте новое подключение.",
    "Choose the service that issued the key. Once saved, this service cannot be changed. Create another connection to switch services.",
  ],
  searchName: [
    "Укажите уникальное имя до 60 символов. Регистр не учитывается. По нему агент различает подключения, даже если они используют один сервис.",
    "Use a unique name up to 60 characters. Names are case-insensitive. The agent uses it to distinguish connections, even for the same service.",
  ],
  searchKey: [
    "Для нового подключения нужен ключ поискового сервиса. При изменении оставьте поле пустым, чтобы проверить или сохранить подключение с прежним ключом.",
    "A new connection needs a key from the search service. When editing, leave blank to test or save with the existing key.",
  ],
  searchEnabled: [
    "После сохранения агент сможет отправлять сюда запросы и адреса страниц. Снимите флажок для отключения без удаления ключа. Если выключить все подключения, веб-поиск станет недоступен.",
    "Once saved, the agent can send queries and page URLs here. Clear to disable without deleting the key. Disabling all connections turns off web search.",
  ],
  searchDefault: [
    "Агент использует это подключение, если не выбрал другое. Чтобы сменить основное, отметьте этот пункт у другого включённого подключения и сохраните его.",
    "Used when the agent does not choose another connection. To switch defaults, select this option on another enabled connection and save it.",
  ],
  captchaDefault: [
    "Задаёт начальное положение переключателя для всех пользователей. Во включённом состоянии проверку можно передать отдельной модели. Пользователь может изменить выбор во вкладке.",
    "Sets the initial switch position for all users. When on, checks can be handed to a separate model. Users can change this per tab.",
  ],
  captchaModel: [
    "Выберите модель чата для своей организации. Она может получить описание задачи, данные вкладки и результаты анализа изображений. Без модели или при выключенном переключателе агент попросит пользователя пройти проверку во вкладке.",
    "Choose a chat model for your organization. It can receive task details, tab data and image analysis results. With no model or the switch off, the agent asks the user to complete the check in the tab.",
  ],
  captchaTab: [
    "Относится к этой вкладке. Если администратор назначил модель, она может получить данные страницы для проверки. Выключите, чтобы пройти проверку самостоятельно.",
    "Applies to this tab. If the administrator selected a model, it can receive page details for verification. Turn off to complete checks yourself.",
  ],
} satisfies Record<string, Copy>;

export function modelHelp(key: keyof typeof hints, locale: Language) {
  return localizedPair(locale, hints[key]);
}
