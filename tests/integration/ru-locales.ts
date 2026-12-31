// Independent Russian-language fixtures for integration tests.
export const agentFiles = {
  greeting: "Привет 😀",
  suffix: " хвост",
  combined: "Привет 😀 хвост",
} as const;
export const chat = {
  input: " Проверка! ",
  trimmed: "Проверка!",
} as const;
export const codingContext = {
  evidence: "durable evidence русская строка 😀\n",
} as const;
export const execution = {
  greeting: "Привет, Runoza!\n",
} as const;
export const knowledgeCases = {
  claimPolicy: "Срок подачи заявления на возмещение составляет тридцать дней.",
  claimQuestion: "Когда подать заявление на возмещение?",
  claimDeadline: "Какой срок возмещения?",
  bicyclePolicy: "Велосипед можно оставить на стойке во дворе.",
  bicycleQuestion: "Где оставить велосипед?",
  bicycleRack: "Есть ли стойка во дворе?",
  expensesPolicy: "Командировочные чеки принимает бухгалтерия.",
  expensesQuestion: "Кто принимает командировочные чеки?",
  expensesReceipt: "Чеки нужны бухгалтерии?",
  greenhousePolicy: "Рассаду в теплице поливают каждый вторник.",
  greenhouseQuestion: "Когда поливать рассаду?",
  greenhouseActivity: "Что делают в теплице по вторникам?",
  invoicePolicy: "Бумажные счета хранятся в архиве шесть лет.",
  invoiceQuestion: "Сколько хранятся счета?",
  invoiceStorage: "Что хранится в архиве?",
  projectorPolicy:
    "Для замены неисправного проектора обратитесь в медиаслужбу.",
  projectorQuestion: "Кто заменит проектор?",
  supportRequest: "Как обратиться в медиаслужбу?",
  allergensPolicy: "Аллергены указаны рядом с меню столовой.",
  allergensQuestion: "Где указаны аллергены?",
  allergensLabel: "Что пишут рядом с меню столовой?",
  workshopPolicy: "Для регистрации на семинар волонтёров нужен код WK-728.",
  workshopQuestion: "Как зарегистрироваться на семинар волонтёров?",
  workshopCode: "Код WK-728 для регистрации?",
  badgePolicy: "Запасной пропуск можно получить на стойке регистрации.",
  badgeQuestion: "Где получить запасной пропуск?",
  badgeDesk: "Выдача пропусков на стойке регистрации?",
  gravityWaves: "Гравитационные волны",
  lunarEclipse: "Лунное затмение",
} as const;
export const permissions = {
  createScript: "Создай локальный скрипт для проверки.",
  settings: "Настройки",
  arithmetic: "Вычисли 123 + 345",
  sendOnce: "В Example отправь один раз «",
} as const;
export const resources = {
  claimDocument:
    "# Claims\nA reimbursement claim must arrive within thirty days.\n\n# Отпуск\nЗаявления на отпуск принимаются за месяц.",
  applicationDeadline: "Срок заявления на отпуск?",
  leavePattern: /Заявления на отпуск принимаются/,
  applications: /Заявления/,
} as const;
export const search = {
  events: "Найди события в мире за 10 декабря 2026 года",
  searchOnline: "поищи в интернете",
} as const;
export const webArtifacts = {
  sky: "Небо",
} as const;
