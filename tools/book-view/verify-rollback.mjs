import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
  unlink,
  rmdir,
} from "node:fs/promises";
import { chromium } from "playwright";
import { sha256 } from "../../packages/release-model/src/bookView.ts";

// Local operator acceptance. Invoke only against this checkout's Wrangler dev
// with both reviewed editions staged and the public Al-Isabah control available.
const base = new URL(process.env.BOOK_VIEW_BASE || "http://127.0.0.1:8787");
assert(["127.0.0.1", "localhost"].includes(base.hostname));
const book = "sahih-al-bukhari",
  root = "/works/" + book + "/";
const old = "bukhari-opening-faith-working-1",
  latest = "bukhari-complete-collection-working-8";
const out = ".runtime/visual-qa/book-view";
await mkdir(out, { recursive: true });
const input = async (id) =>
  JSON.parse(
    await readFile(".runtime/book-view-inputs/" + id + ".json", "utf8"),
  );
const sources = { [old]: await input(old), [latest]: await input(latest) };
const presentationOnly = process.argv.includes("--presentation-only");
const control = presentationOnly
  ? undefined
  : JSON.parse(
      await readFile(".runtime/book-view-control/section.json", "utf8"),
    );
const url = (path) => new URL(path, base).href;
function command(...args) {
  const stdout = execFileSync(
    process.execPath,
    ["tools/book-view/cli.mjs", ...args],
    { encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"] },
  );
  return JSON.parse(stdout.slice(stdout.indexOf("{")));
}
const initial = command("status", book);
assert.equal(
  initial.edition,
  latest,
  "Start from the complete locally verified edition",
);
const rejected = await mkdtemp(".runtime/rejected-book-view-");
try {
  const example = JSON.parse(
    await readFile("docs/book-views/v1/example/manifest.json", "utf8"),
  );
  await writeFile(
    rejected + "/manifest.json",
    JSON.stringify({
      ...example,
      book,
      edition: latest,
      formatVersion: "99.0.0",
    }),
  );
  assert.throws(
    () => command("import", book, latest, rejected),
    /Command failed/,
  );
  assert.deepEqual(command("status", book), initial);
} finally {
  await unlink(rejected + "/manifest.json");
  await rmdir(rejected);
}
let selected = initial;
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHANNEL
    ? { channel: process.env.PLAYWRIGHT_CHANNEL }
    : {}),
});
const page = await browser.newPage();
const evidence = [];
const oldRecord = sources[old].records.find((r) => r.isnad?.paths.length);
const repeated = sources[latest].records.filter(
  (r) =>
    r.bookSection === "source-division-015" && r.printedHadithNumber === 619,
);
assert.equal(repeated.length, 2);
const sample = { [old]: oldRecord, [latest]: repeated[1] };
async function visit(path) {
  const response = await page.goto(url(path));
  assert.equal(response.status(), 200, path);
  await page.evaluate(() => document.fonts.ready);
  return response;
}
async function recordAt(edition, permanent) {
  const row = sample[edition];
  const prefix = root + (permanent ? "editions/" + edition + "/" : "");
  const path = prefix + row.bookSection + "/#" + row.sourceUnitId;
  const response = await visit(path);
  assert.equal(response.headers()["x-book-edition"], edition);
  async function atAnchor() {
    await page.waitForFunction(
      (id) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        return top !== undefined && top >= -1 && top < innerHeight;
      },
      row.sourceUnitId,
      { timeout: 5000 },
    );
  }
  await atAnchor();
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await atAnchor();
  const entry = page.locator("#" + row.sourceUnitId);
  assert.equal(
    await entry.locator(".bukhari-english > p").last().textContent(),
    row.english,
  );
  assert.equal(
    await entry.locator(".bukhari-arabic > p").last().textContent(),
    row.arabic,
  );
  assert.deepEqual(
    await entry
      .locator('[aria-label="Uncertainty disclosures"] li > span')
      .allTextContents(),
    row.uncertainties.map((n) => n.summary),
  );
  const cite =
    root +
    "editions/" +
    edition +
    "/" +
    row.bookSection +
    "/#" +
    row.sourceUnitId;
  assert.equal(
    await entry.getByText("Cite this edition and entry").getAttribute("href"),
    cite,
  );
  if (edition === old)
    assert.equal(await entry.locator(".bukhari-source-graph").count(), 1);
  if (edition === latest) {
    const jump = page.getByRole("dialog", { name: "Go to hadith" });
    await page
      .getByRole("button", { name: "Go to hadith", exact: true })
      .click();
    for (const [i, r] of repeated.entries())
      assert.equal(
        await jump
          .getByRole("link", { name: `Hadith 619 (${i + 1} of 2)` })
          .getAttribute("href"),
        "#" + r.sourceUnitId,
      );
    await jump.getByRole("button", { name: "Close report list" }).click();
  }
  return cite;
}
async function capture(stage, label) {
  for (const [width, height] of [
    [390, 844],
    [1024, 768],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    if (label === "reading")
      await page
        .locator("#" + sample[selected.edition].sourceUnitId)
        .evaluate((el) =>
          el.scrollIntoView({ block: "start", behavior: "instant" }),
        );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "page overflow",
    );
    await page.screenshot({ path: `${out}/${stage}-${label}-${width}.png` });
  }
}
try {
  for (const [stage, edition] of [
    ["current", latest],
    ["rollback", old],
    ["restored", latest],
  ]) {
    if (selected.edition !== edition)
      selected = command("select", book, edition, selected.revision);
    assert.equal((await visit(root)).headers()["x-book-edition"], edition);
    assert.equal(
      await page.locator("nav.book-grid a").count(),
      edition === old ? 2 : 100,
    );
    await capture(stage, "overview");
    const cite = await recordAt(edition, false);
    await capture(stage, "reading");
    await visit(root + "about/");
    const about = await page.locator("main").textContent();
    const proposal = sources[edition].manifest.proposal;
    for (const text of [
      proposal.rights.attribution,
      proposal.rights.arabicBasis,
      proposal.rights.residualRisk,
      ...proposal.rights.excludedMaterial,
      ...proposal.sourceAuthority.limitations,
    ])
      assert(about.includes(text));
    await capture(stage, "about");
    for (const retained of [old, latest]) {
      await recordAt(retained, true);
      await visit(root + "editions/" + retained + "/about/");
      assert(
        (await page.locator("main").textContent()).includes(
          sources[retained].manifest.proposal.rights.attribution,
        ),
      );
    }
    const result = { stage, edition, revision: selected.revision, cite };
    if (control) {
      const endpoint = "/api/corpus/al-isabah/sections/" + control.id;
      const bytes = await (await fetch(url(endpoint))).text();
      assert.deepEqual(JSON.parse(bytes), control);
      const item = control.items[0];
      await visit("/works/al-isabah/#" + item.id);
      const entry = page.locator("#" + item.id);
      await entry.waitFor({ timeout: 60000 });
      const rendered = await entry.textContent();
      for (const value of [
        item.title.en,
        item.title.ar,
        item.source.attribution,
        item.source.englishRights.attribution,
      ])
        assert(rendered.includes(value));
      Object.assign(result, {
        controlEdition: control.corpusId,
        controlSection: control.id,
        controlSha256: await sha256(bytes),
      });
    }
    evidence.push(result);
    console.log(
      stage,
      edition,
      control
        ? "both permanent citations and the Al-Isabah control matched"
        : "Bukhari presentation and both permanent citations matched",
    );
  }
  await writeFile(
    out + "/results.json",
    JSON.stringify(
      {
        base: base.href,
        rejectedFormat: "99.0.0",
        priorSelectionRetained: true,
        evidence,
      },
      null,
      2,
    ),
  );
} finally {
  if (selected.edition !== latest)
    command("select", book, latest, selected.revision);
  await browser.close();
}
