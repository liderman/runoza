const stage = document.querySelector<HTMLElement>(".habitat")!;
const roo = stage.querySelector<HTMLButtonElement>("#roo")!;
const panel = stage.querySelector<HTMLElement>("#roo-help")!;
const questions = panel.querySelector<HTMLElement>(".questions")!;
const choices = Array.from(
  questions.querySelectorAll<HTMLButtonElement>("[data-question]"),
);
const answers = panel.querySelectorAll<HTMLElement>("[data-answer]");
const dismiss = panel.querySelector<HTMLButtonElement>(".dismiss")!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const tips = stage.querySelectorAll<HTMLElement>("[data-tip]");
let answer = "";
function suggest(key: string) {
  stage.classList.toggle("presenting", !!key);
  tips.forEach((item) => (item.hidden = item.dataset.tip !== key));
}
function update(mode: "idle" | "choosing" | "answer", key = "") {
  const prev = answer;
  answer = key;
  stage.dataset.state = mode;
  suggest("");
  roo.setAttribute("aria-expanded", String(mode !== "idle"));
  panel.hidden = mode === "idle";
  questions.hidden = mode !== "choosing";
  answers.forEach((item) => (item.hidden = item.dataset.answer !== key));
  if (mode === "choosing") {
    (choices.find((c) => c.dataset.question === prev) || choices[0]).focus({
      preventScroll: true,
    });
  }
  if (mode === "answer") {
    panel
      .querySelector<HTMLElement>("[data-answer]:not([hidden]) .go")!
      .focus({ preventScroll: true });
  }
}
function closeGuide() {
  update("idle");
  roo.focus({ preventScroll: true });
}
roo.onclick = () => (panel.hidden ? update("choosing") : closeGuide());
dismiss.onclick = closeGuide;
choices.forEach(
  (button) =>
    (button.onclick = () => update("answer", button.dataset.question)),
);
panel
  .querySelectorAll<HTMLButtonElement>(".again")
  .forEach((button) => (button.onclick = () => update("choosing")));
panel.querySelectorAll<HTMLElement>(".go").forEach((button) =>
  button.addEventListener("click", () => {
    closeGuide();
    if (button.hasAttribute("data-guide-download"))
      document.querySelector<HTMLDialogElement>("#platform")!.showModal();
  }),
);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !panel.hidden) closeGuide();
});
document.addEventListener("click", (event) => {
  if (!panel.hidden && !stage.contains(event.target as Node)) update("idle");
});

document
  .querySelectorAll<HTMLElement>(
    ".intro [data-picker],.docker,[data-screen],header .mini",
  )
  .forEach((button) => {
    const key = button.hasAttribute("data-picker")
      ? "desktop"
      : button.hasAttribute("data-screen")
        ? button.dataset.screen!
        : "server";
    const enter = () => {
      if (panel.hidden) suggest(key);
    };
    const leave = () => {
      suggest("");
    };
    button.addEventListener("pointerenter", enter);
    button.addEventListener("focus", enter);
    button.addEventListener("pointerleave", leave);
    button.addEventListener("blur", leave);
    button.addEventListener("click", leave);
  });

const ray = stage.querySelector<SVGGElement>(".float")!;
const fins = ray.querySelectorAll<SVGGElement>(".fin");
const tail = ray.querySelector<SVGElement>(".tail")!;
let frame = 0,
  visible = false,
  tilt = 0,
  turn = 0,
  targetTurn = 0;
function animate(time: number) {
  const t = reduced.matches ? 0 : time / 1000;
  const target = stage.classList.contains("presenting") ? 1 : 0;
  tilt += ((reduced.matches ? 0 : target) - tilt) * 0.1;
  turn += (targetTurn - turn) * 0.1;
  const wave = Math.sin(t * 1.25);
  ray.setAttribute(
    "transform",
    `translate(${-tilt * 7} ${wave * 4}) rotate(${turn + tilt * 4} 270 202)`,
  );
  fins.forEach((fin, i) => {
    const angle = wave * 1.5 + (i === 0 ? tilt * 3 : 0);
    fin.setAttribute(
      "transform",
      `translate(270 0) skewY(${angle}) translate(-270 0)`,
    );
  });
  tail.setAttribute("transform", `rotate(${-wave * 4} 270 300)`);
  if (visible && !reduced.matches && !document.hidden)
    frame = requestAnimationFrame(animate);
}
stage.addEventListener("pointermove", (e) => {
  if (reduced.matches || !panel.hidden || e.pointerType !== "mouse") return;
  const box = stage.getBoundingClientRect();
  targetTurn = ((e.clientX - box.left) / box.width - 0.5) * 6;
});
stage.addEventListener("pointerleave", () => (targetTurn = 0));
function sync() {
  cancelAnimationFrame(frame);
  if (reduced.matches) {
    tilt = 0;
    turn = 0;
    targetTurn = 0;
  }
  animate(performance.now());
}
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  sync();
}).observe(stage);
reduced.addEventListener("change", sync);
document.addEventListener("visibilitychange", sync);
sync();
