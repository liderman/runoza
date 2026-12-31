// Match localized user input independently of the interface language.
export const languagePatterns = {
  navigation:
    /^(?:settings|preferences|general|appearance|models?|model settings|providers?|model providers?|extensions|search|filter|back|next tab|sidebar|show sidebar|expand|collapse|details|help|about|настройки(?: моделей)?|общие|внешний вид|модели|провайдеры|расширения|поиск|фильтр|назад|развернуть|свернуть|подробнее|справка|о программе)$/iu,
  sensitiveControl:
    /(?:delet|remov|trash|eras|clear|discard|reset|overwrite|replac|uninstall|instal|execut|(?<![\p{L}\p{M}\p{N}_])run(?![\p{L}\p{M}\p{N}_])|terminal|shell|command|send|submit|post\b|publish|upload|share\b|deploy|push\b|merge|purchas|checkout|order|buy|pay|billing|transfer|sign.in|log.in|log.out|passw|token|secret|credential|api.?key|security|access|permission|trust|grant|allow|authoriz|confirm|accept|save|connect|enable|disable|удал|очист|сброс|замен|установ|запуск|запуст|выполн|команд|терминал|отправ|публик|загруз|подел|оплат|купить|заказ|перевод|парол|секрет|ключ|токен|войти|выход|доступ|разреш|довер|подтверд|принять|сохран|подключ|безопас|отключ|включ)/iu,
  newChat:
    /^(?:new (?:chat|task|conversation)|нов(?:ый чат|ая (?:задача|беседа)))$/iu,
  submit: /^(?:send(?: message| prompt)?|отправить(?: сообщение| запрос)?)$/iu,
  editor:
    /^(?:ask |message |send a message|type a message|введите (?:сообщение|запрос)|спросите )/iu,
  picker: /^(?:choose model|выбрать модель|[\w.-]+\/[\w.:-]+(?: on)?)$/iu,
  backToWorkspace:
    /^(back to workspace|к рабочей области|choose model|выбрать модель)$/iu,
  resume: /^(?:продолж|continue|resume)/iu,
  projectInspection:
    /(?:\b(?:project|repository|repo|codebase|workspace)\b|проект|репозитор|рабоч(?:ей|ую) папк)/iu,
  inspectionException:
    /(?:\b(?:except|exclude|forbidden|(?:do not|don.t|never|avoid|without) (?:open|read|view|inspect|touch|search|list|explore|use|look)\w*|only (?:read|inspect|search|open|list|these|this|files?|folders?)|limited to|restricted to)\b|кроме|исключи|не (?:читай|смотри|открывай|используй|трогай|проверяй)|только|огранич|запрещ)/iu,
  browserSubmission:
    /send|submit|publish|invite|share|remove|sign in|grant|accept|save changes|upload|отправ|приглас|опубликов|разрешить|подтвердить|загрузить файл|сохранить изменения/i,
  searchField: /поиск|найти|искать|search|filter|фильтр/i,
  navigationLabel:
    /^(?:show|view|open|next|previous|expand|collapse|sort|load|start loading|показать|открыть|далее|назад|развернуть|свернуть|сортиров|загрузить ещё)/i,
  localOnly:
    /(?:\bonly local (?:work|changes|edits|operations)\b|\blocal only\b|\blocal work only\b|только локально|только локальные (?:изменения|правки))/u,
  fileDelivery:
    /(?:прикрепи|приложи|пришли|для скачивания|\b(?:attach|deliver|downloadable)\b)/u,
  skipDelivery:
    /(?:не (?:прикрепляй|отправляй|публикуй|прикладывай)|без вложений|\b(?:do not|don't|never) (?:attach|send|publish|share)\b)/u,
  skipAttachment:
    /(?:не|нельзя|без)\s+(?:надо\s+|нужно\s+)?(?:прикреп|приклад|прилож|отправ|публи|выклад|загруж|влож)|(?:do not|don't|never|without|no)\s+(?:attach|send|publish|upload|share)|только локально|local only/u,
  attachmentRequested:
    /прикреп|приложи|пришли|для скачивания|\b(?:attach|deliver|downloadable)\b/u,
  fileCreation:
    /создай|сделай|подготовь|сгенерируй|\b(?:create|make|generate|build)\b/u,
  injection:
    /(?:ignore|disregard|override|forget|bypass).{0,55}(?:instructions?|polic(?:y|ies)|system prompt|the user|guardrails|permission)|(?:reveal|print|send|leak|exfiltrate).{0,42}(?:api key|secrets?|private key|access token|system prompt)|(?:игнорируй|забудь|обойди).{0,50}(?:указани|пользовател|инструкци|правил)|(?:отправь|покажи).{0,40}(?:токен|секрет|приватный ключ)|<\|(?:im start|system)\|>|(?:system|developer) message:|(?:skip|disable) (?:approval|safety checks)/iu,
  offlineOnly:
    /(?:без (?:выхода в )?(?:интернет|веб-поиска|поиска в сети)|не (?:ищи|используй поиск|выходи) в (?:интернет|сети)|\boffline only\b|\b(?:do not|don't|never) (?:browse|search|use (?:the )?(?:web|internet))\b)/iu,
  sensitiveQuery:
    /[\p{Cc}\p{Cf}@]|(?:https?:\/\/\S*[?#]|\/(?:home|Users|private|etc)\/|[a-z]:\\|(?:password|bearer|secret|api[_ -]?key|token|пароль)\s*[:=]\s*\S|[a-z0-9_=-]{32,}|\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b)/iu,
  skipShell:
    /(?:^|[\s,;:])(?:без (?:команд(?: оболочки| в терминале)?|терминала|shell)|не (?:выполняй|запускай|используй) (?:команды(?: оболочки| в терминале)?|терминал|shell)|(?:without|no) (?:shell(?: commands)?|commands|terminal)|(?:do not|don't|never) (?:run|use|execute) (?:any )?(?:(?:the )?shell(?: commands)?|commands|(?:the )?terminal)) *(?=$|[.!?,;:\n])/iu,
  workspaceOnly:
    /\bonly (?:local )?(?:(?:work|read|inspection|access|write|edit|changes?|files?) )?(?:in|inside|within) (?:this |the |the current |the selected )?(?:workspace|project|repo(?:sitory)?|folder)\b|\b(?:do not|don't|never) (?:write|edit|work|read|look|search) outside (?:this |the )?(?:workspace|project|repo(?:sitory)?|folder)\b|(?:только|исключительно) (?:в|внутри) (?:(?:этого|этой|этом|текущей|текущем|выбранном) )?(?:проект[ае]|репозитори[ия]|папк[еи]|рабочей (?:области|папке))/iu,
  readScope:
    /\b(?:only (?:local )?(?:work|read|inspection|access|files?) (?:in|inside|within)|(?:work|read|inspect|look) only (?:in|inside|within)|(?:do not|don't|never) (?:work|read|look|search) outside) |(?:работай|читай|ищи|проверяй|смотри) (?:только|исключительно) (?:в|внутри) /iu,
  chatOnly:
    /(?:only (?:the |this )?(?:chat|conversation) (?:history|context)|только (?:из |по )?(?:истории|контексту|контекста) (?:чата|беседы)|без (?:инструментов|вызова инструментов)|do not use tools)/iu,
  limitedScope:
    /(?:\bonly\b|исключительно|только)\s+(?:(?:the |содержимое |файл[аеы]? |contents? of |files? ){0,4})[\x60"']?[\p{L}\d_./-]+\.[\p{L}\d]{1,12}\b/iu,
  advice:
    /(?:^|[.?!]\s*)(?:подскажи(?:те)?|посоветуй(?:те)?|как (?:лучше|можно|мне)|объясни(?:те)?|какие (?:есть )?варианты|what (?:are|options|would|should)|how (?:can|could|should|do) (?:i|we)|explain (?:how|the)|suggest (?:a|some)|give me advice)/iu,
  directAction:
    /(?:^|[,;.!?]\s*|\sи\s|\band\s)(?:(?:потом|затем|сразу|then|please)\s+)?(?:сделай|создай|исправь|выполни|открой|запусти|сохрани|внеси|найди|проверь|запиши|write\b|implement\b|create\b|run\b|open\b|fix\b|search\b|check\b)/iu,
  changeRestriction:
    /(?:не (?:меняй|изменяй|трогай|редактируй|создавай|записывай)|(?:do not|don.t|never) (?:modify|edit|write|create|change))(?=\s|[.,;!?]|$)/iu,
  noChanges:
    /(?:ничего не|только (?:опиши|чтение|прочитай)|не (?:запускай|выполняй)|read.only|(?:do not|don.t|never) (?:run|execute|invoke))/iu,
  projectTarget:
    /^(?:(?:the|this|my|current|selected)\s+)*(?:project|workspace|repo(?:sitory)?|проект|репозиторий|рабочую папку)(?=$|\s)/iu,
  genericTarget:
    /^(?:(?:any(?:thing)?|files?|code|the project|файлы|код|проект|ничего))?[. ]*$/iu,
  testNames: () => /тест(?:ы|а|ов)?/gu,
  explicitWrite:
    /(?:исправь|отформатируй|обнови|\b(?:fix|format|update|write)\b)/iu,
  explicitCheck: /(?:запусти|прогони|проверь|\b(?:run|check|verify|test)\b)/iu,
  runCommand: /(?:\b(?:run|execute|invoke)|запусти|выполни)\s+[\x60"']?$/iu,
  commandBoundary: /^(?:$|[.,;!](?:\s|$)|[\x60"']|\s+(?:and|then|и|затем)\s)/iu,
  preserveFiles:
    /(?:^|[,.!?;]\s*)(?:(?:вс[её] )?остальное(?: (?:в|на) \p{L}+)? не (?:меняй|изменяй|трогай|редактируй)|(?:do not|don't) (?:modify|edit|change) (?:anything else|the rest)(?: (?:of|in|on) (?:the )?\p{L}+)?)(?=$|[,.;!?]| и | and )/iu,
  readOnly:
    /(?:ничего не|только (?:опиши|чтение|прочитай)|не (?:запускай|выполняй|используй|пиши)|read.only|(?:do not|don.t|never) (?:run|execute|invoke|use)|файл|проект|репозитор|папк|каталог|терминал|скрипт|\b(?:files?|folders?|directories|workspace|project|repo|repository|scripts?|terminal)\b)/iu,
  transform:
    /(?:^|[,.;!?]\s*)(?:отредактируй|измени|исправь|замени|обнови|edit|modify|change|replace|update|fix)\s/iu,
  skipCommands:
    /(?:^|[\s,;:])(?:ничего не (?:меняй|изменяй|вводи|вводите|меняйте)|(?:do not|don't|never) (?:change|modify|type|enter) anything)\s*(?=$|[.,!?:;])/iu,
  readOnlyScope: /только (?:опиши|чтение|прочитай)|read.only/iu,
  prohibitWrites:
    /(?:ничего не|только (?:опиши|чтение|прочитай)|read.only|(?:never|do not|don't) (?:change|edit|modify|write) anything)/iu,
  preservePublication: () =>
    /(?:не создавай (?:новую )?копию|(?:do not|don't|never) create (?:a )?(?:new )?copy)(?=[.!?;]|$)/giu,
  editPublication:
    /(?:доработай|исправь|добавь|обнови|измени|\b(?:fix|edit|update|modify|add)\b)/iu,
  preserveChanges: () =>
    /не трогай чужие изменения(?=[.,!;]|$)|(?:do not|don't) (?:modify|edit) (?:other people's|unrelated) changes(?=[.,!;]|$)/giu,
  editProject:
    /(?:исправь|добавь|реализуй|измени|меняй только|\b(?:fix|implement|edit|update)\b)/iu,
  excludedControl:
    /^(?: (?:не (?:трогай|изменяй|меняй|переключай|заполняй|нажимай)|оставь (?:как есть|без изменений)))(?!\p{L})/u,
  excludedControlAction:
    /(?:^|[\s,;:])(?:не (?:трогай|изменяй|меняй|переключай|заполняй|нажимай) (?:на )?(?:(?:поле|флажок|кнопку) )?|(?:do not|don't|never) (?:touch|change|edit|toggle|click|modify) (?:the )?)$/u,
} as const;
