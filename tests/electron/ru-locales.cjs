// Independent Russian-language fixtures for electron tests.
exports.browser = {
  challengeHtml:
    '<title>Waiting</title><body>Waiting for results<script>setTimeout(()=>{ document.body.textContent="Подтвердите, что вы не робот" },300)</script>',
  pendingHtml: "<title>Проверяем ваш браузер</title>",
  note: "Проверка 😀",
  notePattern: /Проверка 😀/,
};
exports.computerPermissions = {
  accessibility: "Универсальный доступ",
};
exports.computer = {
  greeting: "Hello · Привет",
};
