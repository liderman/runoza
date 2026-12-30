import { chromium } from "playwright-core";
import { existsSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
import { locales, repo } from "./src/locales.ts";
import release from "./src/release.json" with { type: "json" };
import { join } from "node:path";

const origin = `http://127.0.0.1:${Number(process.env.SITE_CHECK_PORT ?? 4321)}`;
const browser = await chromium.launch({ channel: "chrome" });
try {
  function schema(obj, prefix = "") {
    return Object.entries(obj)
      .flatMap(([k, v]) =>
        typeof v === "object" ? schema(v, prefix + k + ".") : [prefix + k],
      )
      .sort();
  }
  for (const copy of Object.values(locales))
    assert.deepEqual(schema(copy), schema(locales.en));
  for (const icon of ["favicon.ico", "apple-touch-icon.png", "mark.png"]) {
    assert.ok(existsSync(join("dist", icon)), "Missing " + icon);
  }
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  const paths = readdirSync("dist", { recursive: true }).filter((file) =>
    file.endsWith("index.html"),
  );
  const targets = new Map();
  const fragments = [];
  for (const file of paths) {
    const path = "/" + file.replaceAll("\\", "/").slice(0, -10);
    await page.goto(origin + path);
    targets.set(
      path,
      new Set(
        await page
          .locator("[id]")
          .evaluateAll((nodes) => nodes.map((node) => node.id)),
      ),
    );
    const links = await page
      .locator("a[href]")
      .evaluateAll((anchors) => anchors.map((a) => a.href));
    for (const href of links) {
      const url = new URL(href);
      assert.notEqual(
        url.protocol,
        "guide:",
        file + " has an unexpanded guide link",
      );
      if (url.origin !== origin) continue;
      if (url.hash) fragments.push({ file, url });
      const target = join(
        "dist",
        decodeURIComponent(url.pathname),
        url.pathname.endsWith("/") ? "index.html" : "",
      );
      assert.ok(existsSync(target), file + " links to missing " + href);
    }
    for (const width of path.endsWith("/capabilities/") ||
    path.endsWith("/providers/")
      ? [320, 390, 820, 1440]
      : [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      if (path.endsWith("/providers/")) {
        const rows = page.locator(".provider-directory tbody tr");
        assert.ok((await rows.count()) >= 30);
        assert.ok(
          await rows.evaluateAll((items) =>
            items.every((row) =>
              [...row.cells].every(
                (cell) => cell.scrollWidth <= cell.clientWidth + 1,
              ),
            ),
          ),
          path + " truncates provider setup at " + width,
        );
      }
      if (path.endsWith("/capabilities/")) {
        const columns = await page
          .locator(".model-capabilities tbody tr")
          .evaluateAll((rows) =>
            rows.map((row) =>
              [...row.cells].slice(1).map((cell) => {
                const rect = cell.getBoundingClientRect();
                const table = cell.closest("table").getBoundingClientRect();
                return (
                  rect.left >= table.left - 1 &&
                  rect.right <= table.right + 1 &&
                  cell.scrollWidth <= cell.clientWidth
                );
              }),
            ),
          );
        assert.ok(
          columns.length &&
            columns.every((row) => row.length === 2 && row.every(Boolean)),
          path + " hides a provider at " + width,
        );
      }
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        path + " overflows at " + width,
      );
    }
  }
  for (const { file, url } of fragments) {
    assert.ok(
      targets.get(url.pathname)?.has(decodeURIComponent(url.hash.slice(1))),
      file + " links to missing section " + url.href,
    );
  }
  for (const [base, query] of [
    ["/", "model"],
    ["/ru/", "модель"],
  ]) {
    await page.goto(origin + base);
    const lang = base === "/" ? "en" : "ru";
    for (const [i, name] of ["chat", "models", "review", "browser"].entries()) {
      await page.locator("[data-screen]").nth(i).click();
      const shot = page.locator("figure:visible .shot");
      assert.equal(
        await shot.locator("img").getAttribute("src"),
        "/" + name + "-" + lang + ".webp",
      );
      await shot.click();
      assert.ok(await page.locator("#zoom").isVisible());
      await page.locator("#zoom img").evaluate((img) => img.decode());
      await page.keyboard.press("Escape");
    }
    const roo = page.locator("#roo");
    assert.equal(await roo.locator("svg.ray").count(), 1);
    const panel = page.locator("#roo-help");
    await page.locator(".docker").focus();
    assert.ok(await page.locator("[data-tip=server]").isVisible());
    await roo.focus();
    await page.keyboard.press("Enter");
    assert.ok(await panel.isVisible());
    await page.keyboard.press("Enter");
    assert.ok(await panel.locator("[data-answer=server]").isVisible());
    await panel.locator(".go:visible").click();
    await page.waitForURL(origin + base + "#docker");
    await roo.click();
    await panel.locator("[data-question=models]").click();
    assert.equal(
      await panel.locator(".go:visible").getAttribute("href"),
      base + "docs/models/",
    );
    await panel.locator(".again:visible").click();
    await page.keyboard.press("Escape");
    assert.equal(await roo.getAttribute("aria-expanded"), "false");
    for (const width of [320, 390, 780, 1080, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await roo.click();
      await panel.locator("[data-question=desktop]").click();
      const bounds = await panel.boundingBox();
      const next = await page.locator("#demo").boundingBox();
      assert.ok(
        bounds.x >= 0 &&
          bounds.x + bounds.width <= width &&
          bounds.y + bounds.height < next.y,
        "Help overlaps at " + width + " on " + base,
      );
      await panel.locator("[data-guide-download]").click();
      assert.ok(await page.locator("#platform").isVisible());
      await page.keyboard.press("Escape");
      assert.ok(await panel.isHidden());
    }
    await page.locator("[data-picker]").first().click();
    const archives = await page
      .locator("#platform a[data-archive]")
      .evaluateAll((list) => list.map((a) => [a.dataset.archive, a.href]));
    assert.equal(
      archives.length,
      Object.keys(release.assets).filter((n) => n.startsWith("Runoza-")).length,
    );
    for (const [id, url] of archives)
      assert.ok(
        url.includes("-" + id + ".") &&
          url.startsWith(repo + "/releases/download/" + release.tag + "/"),
      );
    await page.locator("#platform .close").click();
    await page.locator(".docker").click();
    const commands = await page.locator(".codebox code").textContent();
    assert.ok(
      commands.includes("docker compose up -d") &&
        !commands.includes("RELEASE_URL") &&
        !commands.includes("COMPOSE_SHA") &&
        ["env.example", "compose.yaml"].every((file) =>
          commands.includes(release.assets[file].sha256),
        ),
    );
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            window.copied = value;
          },
        },
      });
    });
    await page.locator("[data-copy]").click();
    await page.locator("[data-copy].done").waitFor({ timeout: 3000 });
    assert.equal(await page.evaluate(() => window.copied), commands);
    await page.goto(origin + base + "features/");
    const cards = await page.locator("article.feature").evaluateAll((nodes) =>
      nodes.map((node) => ({
        id: node.id,
        target: node.querySelector("a[href]")?.getAttribute("href"),
      })),
    );
    assert.deepEqual(
      cards.map(({ id }) => id).sort(),
      Object.keys(locales[lang].items).sort(),
    );
    for (const { id, target } of cards)
      assert.ok(
        target?.startsWith(base + "docs/"),
        id + " must link to the localized guide",
      );
    const featureQuery = page.getByRole("searchbox");
    await featureQuery.fill(base === "/" ? "MASKS" : "МАСК");
    assert.ok(await page.locator("#editing").isVisible());
    assert.ok(await page.locator("#chat").isHidden());
    await page.locator('[data-topics="team"]').click();
    assert.ok(
      await page.locator('.feature-controls [role="status"]').isVisible(),
    );
    await featureQuery.fill("");
    await page.locator('[data-topics="all"]').click();
    assert.equal(
      await page.locator(".feature:visible").count(),
      Object.keys(locales[lang].items).length,
    );
    const shots = page.locator(".feature .detail");
    await shots.first().click();
    assert.ok(await page.locator("#zoom").isVisible());
    await page.keyboard.press("Escape");
    const filters = page.locator(".filters button");
    for (const filter of await filters.all()) {
      await filter.click();
      const topic = await filter.getAttribute("data-topics");
      const topics = await page
        .locator(".feature:visible")
        .evaluateAll((items) => items.map((x) => x.dataset.topic));
      assert.ok(
        topics.length &&
          topics.every((t) => topic === "all" || t.split(" ").includes(topic)),
      );
    }
    await page.goto(origin + base + "docs/pilot/");
    assert.ok((await page.locator("main").innerText()).includes(release.tag));
    await page.goto(origin + base + "features/");
    await page.locator(".lang summary").click();
    await page.locator(".lang a:not([aria-current])").click();
    await page.waitForURL(origin + (base === "/" ? "/ru/" : "/") + "features/");
    await page.goto(origin + base + "docs/");
    const docs = base + "docs/";
    const guides = [...targets.keys()].filter(
      (path) => path.startsWith(docs) && path !== docs,
    );
    for (const selector of [".guide-index", ".top-level"]) {
      const links = await page
        .locator(selector + " a[href]")
        .evaluateAll((anchors) => anchors.map((a) => a.pathname));
      for (const guide of guides)
        assert.ok(links.includes(guide), selector + " is missing " + guide);
    }
    await page.locator("site-search button[data-open-modal]").click();
    for (const [term, slug] of [
      [query, "models"],
      ["Cloudflare", "providers"],
      [lang === "ru" ? "диктовка" : "dictation", "dictation"],
      [lang === "ru" ? "матрица" : "matrix", "capabilities"],
    ]) {
      await page.locator("site-search input").fill(term);
      await page
        .locator(`site-search dialog a[href*='${docs}${slug}/']`)
        .first()
        .waitFor({ timeout: 10000 });
    }
  }
  for (const [platform, architecture, expected] of [
    ["Windows", "x86", "win-x64"],
    ["macOS", "arm", "mac-arm64"],
    ["Linux", "arm", "linux-arm64"],
    ["MacIntel", "", ""],
    ["iPhone", "", ""],
  ]) {
    const probe = await browser.newPage({ reducedMotion: "reduce" });
    await probe.addInitScript(
      ({ platform, architecture }) => {
        Object.defineProperty(navigator, "platform", { value: platform });
        Object.defineProperty(navigator, "userAgent", { value: platform });
        Object.defineProperty(navigator, "userAgentData", {
          value: architecture
            ? {
                platform,
                getHighEntropyValues: async () => ({
                  architecture,
                  bitness: "64",
                }),
              }
            : undefined,
        });
      },
      { platform, architecture },
    );
    await probe.goto(origin + "/");
    await probe.locator(".build [data-picker]").click();
    assert.equal(
      (await probe
        .locator("a.recommended")
        .first()
        .evaluateAll((a) => a[0]?.dataset.archive)) || "",
      expected,
    );
    if (platform === "MacIntel")
      assert.ok(await probe.locator("#mac-note").isVisible());
    if (platform === "iPhone")
      assert.equal(await probe.locator("a.native").count(), 0);
    await probe.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Verified " +
      paths.length +
      " pages, links, screenshots, SVG setup assistant, downloads, platform detection, Compose copy, filters and search.",
  );
} finally {
  await browser.close();
}
