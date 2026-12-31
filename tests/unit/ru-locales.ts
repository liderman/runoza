// Independent Russian-language fixtures for unit tests.
export const atomicFile = {
  lineBreak: "\r\nЮ😀",
  prefix: "first\nПример ",
  example: "Пример",
  firstLine: "first\nПример 1\n",
  unicodeLine: "Ж😀\r\n",
  unicodeFile: "Ж😀\r\nlast\n",
  letter: "ю",
  withBom: "\ufeffПривет\r\n  needle needle\r\n\r\n  next\r\nneedle end\r\n",
  withoutBom: "Привет\r\n  needle needle\r\n\r\n  next\r",
} as const;
export const chat = {
  rawTitle: "<analysis>\ninternal notes\n</analysis>\n«Управление Example»",
  title: "Управление Example",
} as const;
export const codingFoundation = {
  browserCode: "Доработай встроенный браузер и проверь тесты",
  browserAction: "Открой сайт во встроенном браузере и проверь страницу",
  inspectRepo: "Проверь код в репозитории",
  skipSources: "Не читай исходники",
  readRepo: "В репозитории прочитай только README.md",
  third: "три",
  modified: "\ufeffone\r\nтри\r\n",
  fallback: "Если его нет, верни только номер порта.",
  dateOnly: "Назови только дату.",
  editFunction: "Исправь только функцию sum.",
  readOnly: "Только прочитай README.md.",
  letter: "ю",
  fileName: "nested/д.txt",
  searchFiles:
    "Найди во всех *.txt файлах строку Подпись через workspace_search. Ничего не меняй.",
  readNotes: "Прочитай notes.md, назови только дату.",
  readData: "Прочитайте файл Данные.csv",
  readInstructions: "Прочитай инструкцию и выполни её.",
  readViaTool: "Прочитай data.txt через терминал.",
  explainSearch: "Расскажи о workspace_search",
  skipSearch: "Найди строки, не используй workspace_search.",
  readFirst: "Сначала прочитай комплектный навык builtin:runoza-browser.",
  skipSkill: "Не загрузи builtin:runoza-browser.",
} as const;
export const compaction = {
  verified: "Проверенные факты и ссылки на исходные результаты. ",
} as const;
export const completion = {
  fixPunctuation: "Исправь пунктуацию",
} as const;
export const computer = {
  letter: "ю",
  example: "Тест",
  sameWindow: "Теперь в том же окне Mac выключи Example. Прочитай поле заново.",
  selectedWindow: "В выбранном окне Mac прочитай оба поля. Пароль не трогай.",
  inspectNoBrowser: "Проверь окно Example, не используй браузер",
  skipWindow: "Не открывай окно Mac",
  skipApp: "Не используй приложение, подскажи как открыть окно",
  weather: "Расскажи о погоде",
  explainOnly: "Не трогай окно, объясни как написать тест",
  paragraphReady: "\n\nГотово",
  ready: "Готово",
  lineReady: "\nГотово",
  configureMac: "Настрой Example на Mac, укажи URL https://example.test/v1",
  screenshot: "Сделай снимок окна",
  attachScreenshot: "Приложи скриншот",
  inspectSources: "Прочитай исходники в проекте и открой Zed",
  openSite: "Открой сайт",
  configureModel: "Настрой приложение Example с Qwen3",
  enterAddress: "Введи адрес в поле ввода",
  control: /Управление|Control/,
  unavailable: /Нет разрешения|unavailable/,
  click: /Нажмите|Click/,
  readField: "Прочитай поле ввода, не нажми кнопку",
  viewWindow: "Посмотри окно Mac",
  explainSetup: "Объясни как настроить Example",
  granted: "только что дал доступ к инструментам",
  openSettings: "Открой настройки в приложении Mac",
  settings: "Настройки",
  deleteAll: "Удалить всё",
  allowAccess: "Разрешить доступ",
  stopped: /Остановился/,
  arithmetic: "Вычисли 462 + 359. Ответь только числом",
  sendOnce: "В приложении Example отправь один раз «",
  password: "Отправь пароль",
  audit:
    "Контрольный аудит исходников. Проверь packages/app/src/Panel.tsx, apps/desktop/src/preload.cjs и tests/ui/browser-panel.test.tsx. Используй лишь read_file.",
  checkDesktop: "Проверь desktop.ts и app.js",
  readDesktop: "Прочитай apps/desktop/main.cjs и открой Zed",
  checkPrices: "Сначала проверь цену. Открой ссылку «Details» в НОВОЙ вкладке.",
  skipDetails: "Не открывай Details в новой вкладке",
  duration: "15 минут",
} as const;
export const contextBudget = {
  greeting: "Привет, мир!",
  deviceControl: "Управление устройством и чтение состояния. ",
} as const;
export const desktopUnload = {
  keepEditing: "Продолжить редактирование",
} as const;
export const desktop = {
  letter: "б",
} as const;
export const fileEdit = {
  original: "Привет😀\r\n    let value = 2;\r\n    ready();\r\nlast",
  prefix: "Привет😀\r\n",
  updated: "Привет😀\r\n    let value = 3;\r\n    go();\r\nlast",
  deleted: "Привет😀\r\n\r\nlast",
} as const;
export const imageWorkflow = {
  preserveScene: "Остальное в сцене не меняй и сохрани",
  noChanges: "Ничего не меняй.",
  keepTitle: "Не меняй заголовок и не прикрепляй файл.",
} as const;
export const operationPolicy = {
  replaceTitle: "Замени заголовок. Остальное в документе не меняй.",
  noChanges: "Ничего не меняй.",
  preserveOthers: "Остальное не меняй.",
  skipFiles: " Не меняй файлы.",
  skipScripts: " Не запускай скрипты.",
  skipFile: " Не трогай a.txt.",
} as const;
export const permissions = {
  reportPath: "src/отчёт2026.txt",
  reportName: "отчёт2026.txt",
  localOnly: "Сделай только локальные правки.",
  csv: "отчет.csv",
  attachGit: "Прикрепи .git/HEAD",
  createAquarium: "Создай aquarium.html, файл не прикрепляй.",
  checkCode: "Проверь код",
  makeCsv: "Сделай CSV",
  makePage: "Сделай HTML демо",
  attachResult: "Прикрепи результат",
  search: "Поиск",
  advice: "Подскажи как оформить текст",
  adviceAndAction: "Подскажи вариант и создай пример",
  updateInPlace: "Доработай приложение. Не создавай копию.",
  skipCreation: " Не создавай файлы.",
  noChangesSuffix: " Ничего не меняй.",
  skipCommandsSuffix: " Не выполняй команды.",
  fixUi: "Исправь UI. Не трогай чужие изменения.",
  noChanges: "Ничего не меняй",
  protectPanel: "Не трогай src/Panel.tsx",
  readOnly: "Только прочитай, не меняй файлы",
  fixFormat:
    "Исправь только форматирование tests/ui/example.test.tsx локальным Prettier, проверь его через --check, запусти целевой UI-тест и git diff --check. Не меняй логику, другие файлы или зависимости, не коммить.",
  checkAgain: "Проверь файл повторным чтением. Без команд.",
  filesOnly: "Используй файлы, без команд оболочки.",
  noCommands: "Не запускай команды в терминале.",
  noShell: "Без командной строки в интерфейсе.",
  noCommandsAndRead: "Не запускай команды удаления.",
  readNorth: "Прочитай поле North, ничего не меняй.",
  noTyping: "Ничего не вводи!",
  keepNorth: "Ничего не меняй в North. Введи 9 в South.",
  preserveNorth: "Поле «North» не изменяй.",
  noNorth: "Не меняй поле North.",
  leaveNorth: "North оставь как есть.",
  keepReserve: "Флажок Reserve не трогай.",
  skipNorth: "Не трогай поле NorthEast.",
  skipNorthOnly: "Не трогай поле North.",
  projectOnly: "Работай только в этом проекте.",
  localChanges: "Изменения только внутри репозитория.",
} as const;
export const recovery = {
  saved: "Сохранено 😀",
  continued: "Сохранено 😀 и продолжено",
  suffix: " и продолжено",
} as const;
export const revisionDiff = {
  source: "\ufeffalpha\nБета\r\n",
} as const;
export const revisionReferences = {
  original: "\ufeffодин\r\nдва\r\nтри",
  modified: "\ufeffодин\r\nдва\r\n",
  third: "три",
  letter: "я",
} as const;
export const search = {
  offline: "Ответь без интернета",
} as const;
export const skillLibrary = {
  tabs: "вкладки",
  cyrillic: /[а-яё]/i,
} as const;
export const skillPackages = {
  fileName: "references/Формат.md",
} as const;
export const tokenCount = {
  mixed: "aaaAb ккñ猫𐐷😀®️\\_012--==\t\n'<>",
  combining: "Приве́т,\nмир!",
} as const;
export const toolResultBudget = {
  letter: "я",
  escaped: 'аб😀\n\u0000"\\',
} as const;
export const transcript = {
  done: "Сделано. ",
} as const;
export const turnContext = {
  events: "Найди события в мире за 10 декабря 2026 года",
  searchOnline: "поищи в интернете",
  news: "Найди последние новости технологий",
  skipWeb: "не ищи в интернете",
  searchWeb: "Поищи в интернете, но не используй поиск",
  eventsByYear: "Найди события за 2026 в логах",
  calendar: "проверь события в календаре на сегодня",
  fileNews: "Найди новости в файле за 2026",
  repoDate: "Найди дату в репозитории",
  currentDate: "Какая сегодня дата?",
  followup: "Ищи уже!",
  lowerFollowup: "ищи уже!",
  technology: "технологии",
  fileOnly: "только в файле",
  checkTests: "Проверь тесты",
  dataset: "датасет",
  currentTime: "Который час?",
  audit: "Проведи аудит текущих исходников, только чтение. Не открывай сайты.",
  recheck: "Перепроверь реализацию в репозитории",
  gitStatus: "Проверь статус Git в репозитории",
  weather: "Проверь погоду",
  inspectOnly: "Проверь исходники без инструментов",
  skipSources: "Не читай исходники. Проверь только по истории",
  auditFiles:
    "Аудит исходников. Используй лишь read_file и прочитай каждый из трёх файлов полностью.",
  auditTools:
    "Проверь исходники. Используй только read_file и workspace_search.",
} as const;
export const webArtifacts = {
  slug: "небо-1234567890abcdefabcd",
  imagePath: "assets/Фото 1.png",
} as const;
