// Match localized user input independently of the interface language.
export const languagePatterns = {
  captchaCompleted: /^(?:готово|прош[её]л|прошла|done|completed)[.! ]*$/iu,
  webExcluded:
    /(?:не (?:открывай|используй|через|в) (?:встроенн\p{L}* )?браузер|без браузера|(?:\b(?:do not|don't|never) (?:use|open)|\bwithout) (?:the )?(?:embedded )?browser\b)/iu,
  explicitWeb:
    /\b(?:browser|website|web page|browser_use)\b|(?:в браузере|через браузер|на сайте|открой сайт|веб-страниц|встроенн\p{L}* браузер)|builtin:runoza-browser/iu,
  accessFollowUp:
    /^(?:(?:я|только что|сейчас|теперь|уже|just|i|now)\s+)*(?:(?:дал[аи]?|выдал[аи]?|предоставил[аи]?|открыл[аи]?) доступ(?: к (?:инструментам|окну|приложению|компьютеру))?|включил[аи]? управление|подключил[аи]? окно|(?:granted|enabled) (?:access|control)|shared (?:the )?window)[.!\s]*$/iu,
  workspaceRequest:
    /\b(?:shell|terminal|codebase|repository|workspace|script|source code)\b|(?:репозитори|терминал|исходник|напиши код|скрипт|выполни команд|проекте|рабочей папке)/iu,
  screenshotRequest:
    /(?:\bscreen[\s-]?(?:shot|capture)s?\b|\bcapture (?:the |this )?(?:window|screen)\b|скрин|сним[оа-яё]* (?:экрана|окна)|сфотографируй (?:окно|экран)|computer_screenshot)/iu,
  negatedControl: () => /(?:^|\s)(?:не|don't|do not|never)\s+\p{L}+/giu,
  adviceRequest:
    /(?:^|\s)(?:как|объясни|подскажи|инструкция|how|explain)(?=\s)/iu,
  controlAction:
    /(?:^|[^\p{L}])(?:настрой|подключи|добавь|заполни|открой|запусти|нажми|введи|выбери|включи|выключи|отключи|переключи|набери|напиши|прокрути|перетащи|замени|кликни|поставь|убери|измени|сохрани|configure|connect|set up|click|type|write|fill|press|open|launch|check the box|uncheck|select|enable|disable|turn on|turn off|drag|scroll|switch|toggle|replace|enter)(?!\p{L})/iu,
  cyrillic: /[а-яё]/iu,
  newTab: /(?:новой вкладке|new tab)/iu,
  tabNames: () =>
    /(?:^|[.!?;\n]\s*)(?:пожалуйста,?\s+|please\s+)?(?:открой(?:те)?(?: ссылку)?|open(?: the)?(?: link)?)\s+[«"“']?([^«»"“”'\n]{1,180}?)[»"”']?\s+(?:в новой вкладке|in a new tab)(?!\p{L})/giu,
  continuation: /^(?:продолж(?:и|ай)|дальше|continue|resume)[.! ]*$/iu,
  repositoryTask:
    /\b(?:repo(?:sitory)?|codebase|source code|implement|refactor|migration|fix (?:a |the )?bug|AGENTS\.md|CLAUDE\.md)\b|(?:репозитори|исходник|кодовую баз|реализуй|реализовать|внеси изменени|исправь (?:баг|ошибк|код)|доработай|миграци|в проекте)/iu,
  skipRepository:
    /(?:не (?:читай|открывай|используй|трогай)|без (?:чтения|доступа)|только (?:этот файл|прочитай|посмотри)|(?:прочитай|посмотри|изучи) только|(?:do not|don't) (?:read|open|access)|\b(?:only read|read only|only inspect|inspect only)\b)/iu,
  readBrowserGuide:
    /(?:^|\s)(?:прочитай(?:те)?|загрузи(?:те)?|read|load)\s+(?:(?:комплектный|встроенный|навык|the|bundled|browser|skill)\s+)*[`"']?$/iu,
  skipBrowserGuide: /(?:^|\s)(?:не|без|not|never|don't|without|avoid)\s/iu,
  browserDevelopment:
    /(?:реализуй|реализовать|доработай|исходник|исправь|добавь (?:опцию|кнопку|функци)|\b(?:implement|refactor|codebase|fix the bug)\b)/iu,
  browserInteraction:
    /(?:открой|нажми|перейди|введи|проверь (?:сайт|страницу|во? (?:самом |встроенном )?браузере)|используй (?:встроенный )?браузер|\b(?:open|click|navigate|use the embedded browser|in the current tab)\b)/iu,
  browserTarget:
    /\b(?:embedded browser|(?:visible|same|current|shared) tab)\b|(?:встроенн\p{L}*\s+браузер|(?:видим|открыт|текущ)\p{L}*\s+вкладк|той же (?:вкладк|страниц)|на этой страниц)|builtin:runoza-browser/iu,
  browserAction:
    /\b(?:use|open|check|click|fill|press|scroll|drag|read|navigate|search|wait)\b|(?:открой|проверь|нажми|введи|заполни|прокрути|перетащи|прочитай|найди|дождись|используй|воспользуйся|продолжи поиск)/iu,
  desktopTarget:
    /\b(?:mac|macos|desktop|computer|window|app|zed|zcode|finder)\b|(?:компьютер|окн[оеау]|приложени|редактор|флажок|чекбокс|курсор|монитор|горяч\p{L}* клавиш|поле ввода|том же поле|на экране)/iu,
  desktopAction:
    /\b(?:configure|connect|setup|use|click|type|write|fill|press|read|open|launch|check|uncheck|select|enable|disable|turn|drag|scroll|inspect|capture|switch|toggle|replace|enter|verify|look)\b|(?:измени|сохрани|настрой|подключи|добавь|заполни|используй|проверь|прочитай|открой|запусти|сделай|нажми|введи|выбери|включи|выключи|отключи|переключи|набери|напиши|прокрути|перетащи|замени|посмотри|найди|сними|покажи|кликни|поставь|убери)/iu,
  negatedAction:
    /(?:не (?:трогай|управляй|используй|открывай)|без (?:управления|доступа)|do not (?:use|open|interact)|don't (?:use|open|interact))/iu,
  desktopExcluded:
    /(?:не (?:трогай|используй|открывай) (?:это |выбранное )?(?:окно|приложение|компьютер)|без (?:управления|доступа)|не управляй|(?:do not|don't) (?:use|open|interact with) (?:the |this )?(?:window|computer|mac|app)\b)/iu,
  sensitiveInput: /password|api.?key|access token|пароль/i,
  timeRequest:
    /(?<![\p{L}\p{N}_])(?:врем[яе]|который час|часов|дат[ау]|сегодня|time|today|date|clock)(?![\p{L}\p{N}_])/iu,
  lookupAction:
    /^(?:(?:пожалуйста|давай|теперь|please|now)[, ]+)*(?:найди(?:те)?|поищи(?:те)?|ищи(?:те)?|проверь(?:те)?|загугли|посмотри(?:те)?|используй|search|find|look up|check|use|google)(?:\s|$|[.!?,])/iu,
  onlineLookup:
    /(?:в интернет(?:е|у)?(?:\s|$|[.,?!])|в сети(?:\s|$|[.,?!])|по интернету|веб[- ]?поиск|через поисковик|\b(?:web_search|online|the internet|the web|web search)\b)/iu,
  news: /(?:новост|событи[яйе] в мире|мировые события|\b(?:news|current events|world events|latest developments)\b)/iu,
  datedSearch:
    /(?:\b(?:19|20)\d\d\b|сегодня|вчера|недел|последн|актуальн|\b(?:today|yesterday|latest|recent|week)\b)/iu,
  directSearch: /^(?:загугли|google)\s/iu,
  restrictedSearch:
    /(?:не (?:надо |нужно )?(?:ищи|гугли|используй|выходи|проверяй)|без (?:сети|поиска|интернета)|в (?:файл|проект|репозитор|логах|журнал|папке|чате|браузер|календар|почте)|на диске|из (?:файл|вложен)|только (?:по|из)|локальн|\b(?:offline|without|don't|do not|local|workspace|repository|logs?|files?|calendar|browser|mcp)\b)/iu,
  followUpSearch:
    /^(?:ищи|поищи|найди|search|look it up)(?: уже| again| now)?[.! ]*$/iu,
  auditAction:
    /(?:аудит|перепроверь|проверь|сверь|проанализируй|ревью|\b(?:audit|review|verify|recheck|inspect)\b)/iu,
  sourceCode:
    /(?:исходник|исходн\p{L}*\s+код|по коду проекта|\b(?:source files?|source code|codebase)\b)/iu,
  repository: /(?:репозитори|\b(?:repository|repo)\b)/iu,
  implementation:
    /(?:реализаци|аудит кода|ревью кода|\b(?:implementation|code review|code audit)\b)/iu,
  skipAudit:
    /(?:не (?:читай|открывай (?:файл|проект)|используй (?:файл|инструмент)|обращайся|просматривай|проверяй)|без (?:инструмент|чтения|доступа)|по (?:памяти|истории|переписке)|только (?:по |этот )?(?:diff|патч|текст|фрагмент|git|описани)|\b(?:no tools|without (?:tools|reading|access)|(?:do not|don't|never) (?:read|access|inspect|use tools)|(?:provided|pasted|attached) (?:patch|diff|code|files?)|from memory|git only)\b)/iu,
  fileOnly:
    /(?:только|лишь|исключительно|\bonly)\s+[\x60"']?read_file\b(?![\x60"']?\s*(?:(?:и\s+|and\s+|,\s*)(?:\w+_|git\b|execute\b)))/iu,
  bareAnswer:
    /(?:^|[^\p{L}])(?:ответь|верни|назови|выведи|сообщи|укажи)\s+(?:мне\s+)?(?:только|исключительно)\s+|\b(?:return|reply(?: with)?|answer(?: with)?|respond with|output|print)\s+(?:only|just)\s+/iu,
  readFile:
    /^(?:(?:пожалуйста|please)[, ]+)?(?:прочитай(?:те)?|read) (?:(?:файл|the file) )?[`"']?[\p{L}\p{N}_-][\p{L}\p{N}_.-]*\.[\p{L}\p{N}]{1,12}[`"']?(?=[.,!?;:]?(?: |$))/iu,
  skipRead:
    /(?:терминал|команд|не (?:используй|читай)|без инструмент|\b(?:shell|execute|bash|terminal|without tools|do not use|don't use)\b)/iu,
  searchFiles:
    /^(?:(?:пожалуйста|please)[, ]+)?(?:найди(?:те)?|поищи(?:те)?|ищи|используй(?:те)?|search|find|use) /iu,
  explicitSearch:
    /(?:через|с помощью|используй(?:те)?|\busing|\bvia|\buse) [`"']?workspace_search\b/iu,
  negatedSearch:
    /(?:^| )(?:не|без|not|never|don't|without|avoid|сначала|first) /iu,
  sensitiveControl: /send|save|delete|pay|publish|отправ|сохран|удал|оплат/iu,
} as const;
