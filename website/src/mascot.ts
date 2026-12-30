const stage = document.querySelector<HTMLElement>(".habitat")!;
const ray = stage.querySelector<SVGGElement>(".float")!;
const tail = ray.querySelector<SVGPathElement>(".tail")!;
const motion = stage.querySelector<HTMLButtonElement>(".motion")!;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

// Cache the rest pose. Both fins share a blade, so the outline and all of
// the fine contour lines travel with the same wave, even at the wingtip.
function flex(path: SVGPathElement) {
  const shape = path.getAttribute("d")!;
  const segments = shape.split(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/);
  const points: {
    x: number;
    y: number;
    reach: number;
    lag: number;
    next: string;
  }[] = [];
  // Each pair of coordinates is followed by a separator or path command.
  for (let i = 1; i < segments.length; i += 3) {
    const x = Number(segments[i]);
    const y = Number(segments[i + 1]);
    const span = Math.max(0, (210 - x) / 163);
    const reach = span ** 1.65;
    const lag = span * 1.5 + (y - 180) * 0.004;
    points.push({ x, y, reach, lag, next: segments[i + 2] });
  }
  return (phase: number) => {
    let d = segments[0];
    for (const p of points) {
      // The leading edge lifts first. Shortening the projected span at
      // either extreme makes the raised and lowered fins fold in depth.
      const lift = Math.sin(phase - p.lag);
      const x = p.x + p.reach * (24 * lift * lift + 4 * lift - 4);
      const y = p.y - p.reach * (58 * lift + 6);
      d += x.toFixed(1) + " " + y.toFixed(1) + p.next;
    }
    path.setAttribute("d", d);
  };
}
const fins = Array.from(
  ray.ownerSVGElement!.querySelectorAll<SVGPathElement>("#blade path"),
  flex,
);

let elapsed = 0,
  last = 0,
  frame = 0;
let visible = false,
  paused = false;
let x = 0,
  y = 0,
  targetX = 0,
  targetY = 0;
function swim(now: number) {
  const dt = last ? Math.min((now - last) / 1000, 0.06) : 0;
  last = now;
  elapsed += dt;
  const t = elapsed;
  const phase = 2.45 * t + 0.32 * Math.sin(1.05 * t) + 1.5;
  const smooth = 1 - Math.exp(-5 * dt);
  x += (targetX - x) * smooth;
  y += (targetY - y) * smooth;
  const glide = Math.sin(t * 0.91);
  const bob = Math.sin(phase - 1.75);
  const roll = 5 * glide + 2.2 * Math.cos(phase) + x * 6;
  const dx = 13 * glide + 12 * x;
  const dy = 12 * bob + 4 * Math.sin(t * 1.35) + 8 * y;
  const scale = 1 - 0.025 * bob;
  ray.setAttribute(
    "transform",
    `translate(${270 + dx} ${202 + dy}) rotate(${roll}) scale(${scale}) translate(-270 -202)`,
  );
  for (const bend of fins) bend(phase);

  // The tail follows the body with a delay, then curls at the free end.
  const bend = 16 * Math.sin(phase - 2.6);
  const tipX = 384 + 28 * Math.sin(phase - 3.8) - x * 12;
  const tipY = 277 + 14 * Math.cos(phase - 3.5);
  tail.setAttribute(
    "d",
    `M256 289C269 ${375 + bend} ${tipX + 22} ${359 + bend} ${tipX} ${tipY}C${tipX + 11} ${336 + bend} 296 ${360 + bend} 281 287Z`,
  );
  frame = requestAnimationFrame(swim);
}

stage.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse" || paused || reduced.matches) return;
  const box = stage.getBoundingClientRect();
  targetX = (2 * (event.clientX - box.left)) / box.width - 1;
  targetY = (2 * (event.clientY - box.top)) / box.height - 1;
});
stage.addEventListener("pointerleave", () => {
  targetX = targetY = 0;
});
function sync() {
  cancelAnimationFrame(frame);
  last = 0;
  motion.hidden = reduced.matches;
  if (
    visible &&
    !paused &&
    !reduced.matches &&
    !document.hidden &&
    !stage.querySelector("dialog[open]")
  )
    frame = requestAnimationFrame(swim);
}
motion.onclick = () => {
  paused = !paused;
  motion.classList.toggle("paused", paused);
  motion.title = paused ? motion.dataset.play! : motion.dataset.pause!;
  motion.setAttribute("aria-label", motion.title);
  sync();
};
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  sync();
}).observe(stage);
new MutationObserver(sync).observe(stage.querySelector("dialog")!, {
  attributes: true,
  attributeFilter: ["open"],
});
reduced.addEventListener("change", sync);
document.addEventListener("visibilitychange", sync);
sync();
