import { promisify } from "node:util";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { sha256 } from "../../packages/release-model/src/bookView.ts";
import { signPayload } from "../../workers/platform/src/crypto.ts";

const [latestDir, previousDir] = process.argv.slice(2);
const base = new URL(process.env.BOOK_VIEW_BASE || "http://127.0.0.1:8787");
assert(["127.0.0.1", "localhost"].includes(base.hostname));
assert(
  latestDir && previousDir,
  "Supply the current and previous validated public corpus directories",
);
const proof = ".runtime/visual-qa/biography-view";
await mkdir(proof, { recursive: true });
const read = async (p) => JSON.parse(await readFile(p, "utf8"));
async function source(dir) {
  const m = await read(join(dir, "manifest.json"));
  const index = await read(join(dir, "index.json"));
  const row = index.items.find(
    (x) => x.kind === "entry" && x.printedEntryNumber === 1,
  );
  const itemBytes = await readFile(join(dir, "items", row.id + ".json"));
  return {
    id: m.corpusId,
    edition:
      "biography-" + (await sha256(await readFile(join(dir, "manifest.json")))),
    row,
    item: JSON.parse(itemBytes),
    itemDigest: await sha256(itemBytes),
  };
}
const latest = await source(latestDir),
  previous = await source(previousDir);
const root = "/works/al-isabah/",
  api = "/api/corpus/al-isabah/";
const run = promisify(execFile);
async function command(...args) {
  const { stdout: out } = await run(
    process.execPath,
    ["tools/book-view/cli.mjs", ...args],
    { encoding: "utf8", timeout: 240000 },
  );
  return JSON.parse(out.slice(out.search(/^(?:\{|null\s*$)/m)));
}
const control = await command("status", "sahih-al-bukhari");
assert(control?.edition);
const controlHash = await sha256(
  await (
    await fetch(new URL("/works/sahih-al-bukhari/about/", base))
  ).arrayBuffer(),
);
const controlViewer = await sha256(
  await (await fetch(new URL("/book-reader/", base))).arrayBuffer(),
);
const initial = await command("status", "al-isabah");
assert(
  !initial ||
    initial.edition === latest.edition ||
    initial.edition === previous.edition,
  "Use an isolated local R2 database",
);
let selected = initial;
const receipts = [];
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHANNEL
    ? { channel: process.env.PLAYWRIGHT_CHANNEL }
    : {}),
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
let session;
if (process.env.BIOGRAPHY_PROOF_SECRET) {
  session = await signPayload(
    { sub: "local-biography-proof", exp: Math.floor(Date.now() / 1000) + 600 },
    process.env.BIOGRAPHY_PROOF_SECRET,
  );
  const response = await fetch(new URL("/api/session", base), {
    headers: { cookie: "sabiqah_session=" + session },
  });
  assert.equal(
    (await response.json()).identity?.membershipStatus,
    "active",
    "Use a synthetic local reviewer in the temporary test database",
  );
}
async function json(path, method = "GET", data) {
  const resp = await fetch(new URL(path, base), {
    method,
    headers: {
      origin: base.origin,
      ...(session ? { cookie: "sabiqah_session=" + session } : {}),
      ...(data ? { "content-type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  assert.equal(resp.status, 200, path);
  return resp.json();
}
async function verify(source, pinned, screen) {
  const prefix = root + (pinned ? "editions/" + source.edition + "/" : "");
  const resp = await page.goto(
    new URL(prefix + "#" + source.row.id, base).href,
  );
  assert.equal(resp.headers()["x-book-edition"], source.edition);
  const row = page.locator('[id="' + source.row.id + '"]');
  await row.waitFor({ timeout: 90000 });
  const title = await row.locator("h3").innerText();
  assert.equal(title, source.item.title.en);
  for (const lang of ["ar", "en"])
    assert(
      await row
        .locator(".reading-bilingual [lang=" + lang + "]")
        .first()
        .innerText(),
    );
  const cite = await row
    .getByRole("link", { name: "Cite this edition" })
    .getAttribute("href");
  assert.equal(
    cite,
    root + "editions/" + source.edition + "/#" + source.row.id,
  );
  await row.locator(".record-evidence").evaluate((el) => (el.open = true));
  const evidence = await row.locator(".record-evidence").innerText();
  for (const expected of [
    source.item.cohortId,
    source.item.source.attribution,
    source.item.source.englishRights.attribution,
    source.item.source.rightsMatrix.id,
  ])
    assert(evidence.includes(expected), expected);
  const bytes = await (
    await fetch(
      new URL(
        api + "items/" + source.row.id + "?edition=" + source.edition,
        base,
      ),
    )
  ).arrayBuffer();
  assert.equal(await sha256(bytes), source.itemDigest);
  if (screen) {
    await row.scrollIntoViewIfNeeded();
    await page.screenshot({ path: proof + "/" + screen + ".png" });
  }
  return {
    citation: cite,
    id: source.row.id,
    itemSha256: source.itemDigest,
    rightsCohort: source.item.cohortId,
  };
}
async function activate(s) {
  console.log("Selecting local biography edition", s.edition);
  selected = await command(
    "select",
    "al-isabah",
    s.edition,
    selected?.revision ?? "absent",
  );
}
try {
  await activate(latest);
  // Exercise normal writes against the displayed current edition. Synthetic local state only.
  if (session) {
    await json(
      api + "reviews/" + latest.row.id + "?edition=" + latest.edition,
      "POST",
      { action: "approve" },
    );
    await json(
      api + "progress/" + latest.row.id + "?edition=" + latest.edition,
      "PUT",
    );
  }
  for (const [step, s] of [
    ["current", latest],
    ["rollback", previous],
    ["restored", latest],
  ]) {
    if (step !== "current") await activate(s);
    const active = await verify(
      s,
      false,
      step === "current" ? "desktop" : undefined,
    );
    const historical = await verify(
      step === "rollback" ? latest : previous,
      true,
    );
    const summary = await json(api + "reviews");
    assert.equal(summary.corpusId, s.id);
    if (session) {
      assert.equal(
        Boolean(summary.items[latest.row.id]?.currentUserApproved),
        s === latest,
      );
      const progress = await json(api + "progress");
      assert.equal(progress.corpusId, s.id);
      assert.equal(Boolean(progress.items[latest.row.id]), s === latest);
    }
    assert.deepEqual(await command("status", "sahih-al-bukhari"), control);
    assert.equal(
      await sha256(
        await (
          await fetch(new URL("/works/sahih-al-bukhari/about/", base))
        ).arrayBuffer(),
      ),
      controlHash,
    );
    assert.equal(
      await sha256(
        await (await fetch(new URL("/book-reader/", base))).arrayBuffer(),
      ),
      controlViewer,
    );
    receipts.push({
      step,
      edition: s.edition,
      corpus: s.id,
      active,
      historical,
      otherEdition: control.edition,
      otherRevision: control.revision,
      viewerShellSha256: controlViewer,
      reviewAndProgressChecked: Boolean(session),
    });
    await writeFile(
      proof + "/receipt.json",
      JSON.stringify(receipts, null, 2) + "\n",
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await verify(latest, true, "mobile");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  await page.goto(
    new URL(root + "editions/" + latest.edition + "/about/", base).href,
  );
  await page
    .getByRole("heading", {
      name: "Public distribution " + latest.item.cohortId.split(":").at(-1),
      exact: true,
    })
    .waitFor();
  await page.screenshot({ path: proof + "/about-mobile.png" });
  console.log(JSON.stringify(receipts, null, 2));
} finally {
  // Leave the test setup on the current verified edition even after a failing assertion.
  if (selected?.edition !== latest.edition) await activate(latest);
  await browser.close();
}
