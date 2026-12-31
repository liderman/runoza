// Static label patterns passed to the isolated document observer.
module.exports = {
  robot: "captcha|robot|робот|проверка",
  challenge:
    "^(?:please complete (?:the )?captcha|complete the security check|пройдите проверку,? чтобы продолжить|введите (?:код|символы) с картинки)",
  frame: "captcha|verify (?:that )?you are human|вы не робот",
  prompt:
    "^(?:captcha(?:$|[\\n:])|подтвердите,? что вы (?:не робот|человек)|verify (?:that )?you are human|я не (?:робот|бот)|i.m not a robot)",
  title: "^(?:captcha(?:$|[\\n:])|verify (?:that )?you are human|вы не робот)",
  pending:
    "^(?:antibot challenge|checking (?:your )?browser|just a moment|please wait while we verify|проверяем (?:ваш )?браузер|проверка браузера|выполняется проверка браузера)",
};
