import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const output = resolve(
  process.env.BUKHARI_VISUAL_OUTPUT || ".runtime/visual-qa/bukhari",
);
const source = JSON.parse(
  await readFile(".runtime/bukhari-reader.json", "utf8"),
);
const isabahSource = JSON.parse(
  await readFile("evidence/source-authorities/al-isabah.v1.json", "utf8"),
);
const overviewPages = [
  ["/", "home"],
  ["/works/", "books"],
  ["/about/", "site-about"],
  ["/works/sahih-al-bukhari/", "overview"],
  ["/works/al-isabah/", "isabah-reader"],
  ["/works/sahih-al-bukhari/about/", "bukhari-about"],
  ["/works/al-isabah/about/", "isabah-about"],
];
const groups = new Map();
for (const record of source.records) {
  if (!groups.has(record.bookSection)) groups.set(record.bookSection, []);
  groups.get(record.bookSection).push(record);
}
const sectionLinks = [...groups.keys()].map(
  (section) => `/works/sahih-al-bukhari/${section}/`,
);
const disclosures = source.records.reduce(
  (total, record) => total + record.uncertainties.length,
  0,
);
await mkdir(output, { recursive: true });
// Own an in-process preview on an available port. The CLI can reuse or detach
// a background server in an agent environment, testing the wrong checkout.
let server;
if (!process.env.BUKHARI_BASE_URL) {
  process.env.ASTRO_TELEMETRY_DISABLED = "1";
  const requireWeb = createRequire(resolve("apps/web/package.json"));
  const { preview } = await import(
    pathToFileURL(requireWeb.resolve("astro")).href
  );
  server = await preview({
    root: resolve("apps/web"),
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  });
}
const base = process.env.BUKHARI_BASE_URL || `http://127.0.0.1:${server.port}`;
let browser;
let activePage;
const results = [];
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(base);
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      /* Server is still starting. */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert(ready, "Application server did not become ready");
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHANNEL
      ? { channel: process.env.PLAYWRIGHT_CHANNEL }
      : {}),
  });
  for (const [width, height] of [
    [390, 844],
    [1024, 768],
    [1440, 900],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    activePage = page;
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // The static preview has no Worker API. Keep the reader's unavailable
    // state deterministic while checking its surrounding book navigation.
    if (!process.env.BUKHARI_BASE_URL) {
      await page.route("**/api/**", (route) =>
        route.fulfill({ status: 503, json: { error: "Visual fixture" } }),
      );
    }
    async function geometry(label, capture = true) {
      const issues = await page.evaluate(() => {
        const problems = [];
        if (document.documentElement.scrollWidth > innerWidth + 1)
          problems.push("Page overflow");
        for (const el of document.querySelectorAll(
          ".book-card, .book-navigation, .book-edition-note, .book-about-content, .book-about-contents, .book-about-breadcrumb, .book-about-arabic, .book-about h1, .bukhari-bilingual p, .bukhari-evidence[open], .site-header",
        )) {
          if (el.getClientRects().length && el.scrollWidth > el.clientWidth + 2)
            problems.push(`Clipped content: ${el.className}`);
        }
        for (const nav of document.querySelectorAll(".book-navigation")) {
          const links = [...nav.querySelectorAll("a")];
          for (let i = 0; i < links.length; i++) {
            for (const other of links.slice(i + 1)) {
              const a = links[i].getBoundingClientRect();
              const b = other.getBoundingClientRect();
              if (
                a.left < b.right - 1 &&
                a.right > b.left + 1 &&
                a.top < b.bottom - 1 &&
                a.bottom > b.top + 1
              )
                problems.push("Book navigation links overlap");
            }
          }
        }
        const contents = document.querySelector(".book-about-contents");
        const prose = document.querySelector(".book-about-content");
        if (contents && prose) {
          const a = contents.getBoundingClientRect();
          const b = prose.getBoundingClientRect();
          if (
            a.left < b.right &&
            a.right > b.left &&
            a.top < b.bottom &&
            a.bottom > b.top
          )
            problems.push("About contents overlap prose");
        }
        for (const el of document.querySelectorAll(".bukhari-bilingual")) {
          const [english, arabic] = el.children;
          const a = english.getBoundingClientRect(),
            b = arabic.getBoundingClientRect();
          if (
            innerWidth > 700 &&
            !(a.right <= b.left && Math.abs(a.top - b.top) < 2)
          )
            problems.push("Bilingual columns overlap or change order");
          if (innerWidth <= 700 && !(a.bottom <= b.top + 1))
            problems.push("Mobile reading columns overlap");
        }
        return problems;
      });
      if (capture)
        await page.screenshot({ path: `${output}/${width}-${label}.png` });
      assert.deepEqual(issues, [], `${width}: ${label}`);
    }
    for (const [path, label] of overviewPages) {
      const response = await page.goto(base + path);
      assert.equal(response.status(), 200);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await page.getByRole("heading", { level: 1 }).count(), 1);
      if (label === "home" || label === "books") {
        const catalog = page.locator(".book-grid");
        assert.equal(
          await catalog
            .getByRole("heading", {
              name: "Al-Isabah fi Tamyiz al-Sahabah",
              exact: true,
            })
            .count(),
          1,
        );
        for (const navigation of await catalog
          .locator(".book-navigation")
          .all()) {
          const [read, about] = await navigation.getByRole("link").all();
          const a = await read.boundingBox();
          const b = await about.boundingBox();
          if (b.y >= a.y + a.height) {
            assert.ok(
              Math.abs(a.x + a.width / 2 - b.x - b.width / 2) <= 1,
              "Stacked actions share a centerline",
            );
          }
        }
        const actionLayout = await catalog.evaluate((grid) => {
          const cards = [...grid.querySelectorAll(".book-card")];
          const description = cards[0].querySelector("p:last-of-type");
          const original = description.textContent;
          try {
            description.textContent = (original + " ").repeat(5);
            return cards.map((card) => {
              const box = card.getBoundingClientRect();
              const read = card
                .querySelector(".book-navigation .button")
                .getBoundingClientRect();
              const about = card
                .querySelector(".book-navigation a:last-child")
                .getBoundingClientRect();
              const paragraph = card
                .querySelector("p:last-of-type")
                .getBoundingClientRect();
              return {
                y: box.top,
                height: box.height,
                read: read.top,
                about: about.top,
                gap: read.top - paragraph.bottom,
              };
            });
          } finally {
            description.textContent = original;
          }
        });
        const [long, short] = actionLayout;
        if (width > 700) {
          assert.ok(Math.abs(long.y - short.y) <= 1);
          assert.ok(
            Math.abs(long.read - short.read) <= 1,
            "Read aligns with uneven descriptions",
          );
          assert.ok(
            Math.abs(long.about - short.about) <= 1,
            "About aligns with uneven descriptions",
          );
        } else {
          assert.ok(short.y > long.y);
          assert.ok(
            long.height > short.height + 40,
            "Stacked cards retain natural height",
          );
          assert.ok(
            Math.abs(long.gap - short.gap) <= 1,
            "Stacked actions retain natural spacing",
          );
        }
        if (label === "books") {
          assert.equal(
            await page
              .getByRole("navigation", { name: "Primary navigation" })
              .locator('[aria-current="page"]')
              .innerText(),
            "Books",
          );
        }
        if (width <= 700) {
          for (const link of await page
            .locator(
              ".site-header nav a, footer > a, .book-card .book-navigation a",
            )
            .all()) {
            assert.ok(
              (await link.boundingBox()).height >= 44,
              "Mobile link target is at least 44px high",
            );
          }
        }
        for (const book of ["al-isabah", "sahih-al-bukhari"]) {
          const read = page.locator(`.book-card a[href="/works/${book}/"]`);
          const about = page.locator(
            `.book-card a[href="/works/${book}/about/"]`,
          );
          assert.equal(
            await read.count(),
            1,
            `${book} has a single Read action per card`,
          );
          assert.match(await read.innerText(), /^Read /);
          assert.equal(await about.count(), 1);
          assert.equal(
            await about.evaluate(
              (link) => getComputedStyle(link).textDecorationLine,
            ),
            "underline",
          );
          assert.ok(
            await read.evaluate((link) => {
              const style = getComputedStyle(link);
              return (
                style.backgroundColor !== "rgba(0, 0, 0, 0)" &&
                style.textDecorationLine === "none"
              );
            }),
            `${book} Read uses a filled button`,
          );
          await page.keyboard.press("Tab");
          await read.focus();
          assert.ok(
            await read.evaluate(
              (link) =>
                link.matches(":focus-visible") &&
                getComputedStyle(link).outlineStyle !== "none",
            ),
          );
        }
      }
      if (label === "site-about") {
        assert.equal(
          await page
            .getByRole("navigation", { name: "Primary navigation" })
            .locator('[aria-current="page"]')
            .innerText(),
          "About",
        );
      }
      if (label === "overview") {
        assert.deepEqual(
          await page
            .getByRole("navigation", {
              name: "Sahih al-Bukhari reading sections",
            })
            .getByRole("link")
            .evaluateAll((links) =>
              links.map((link) => link.getAttribute("href")),
            ),
          sectionLinks,
        );
        assert.equal(await page.locator(".bukhari-release-notice").count(), 0);
        assert.equal(
          await page
            .locator(
              '.book-edition-note a[href="/works/sahih-al-bukhari/about/"]',
            )
            .count(),
          1,
        );
      }
      if (label === "isabah-reader") {
        assert.equal(
          await page
            .locator('.book-navigation a[href="/works/al-isabah/about/"]')
            .count(),
          1,
        );
        assert.equal(
          await page
            .getByText(
              "This public working edition replaces restricted Arabic",
              { exact: false },
            )
            .count(),
          0,
        );
        assert.equal(await page.locator(".book-edition-note").count(), 0);
        assert.equal(
          await page
            .getByText("Canonical promotion blocked", { exact: true })
            .count(),
          0,
        );
        assert.equal(
          await page
            .locator('.book-navigation a[href="/works/al-isabah/coverage/"]')
            .count(),
          0,
        );
      }
      if (label === "bukhari-about") {
        const text = (await page.locator("main").innerText()).replace(
          /\s+/g,
          " ",
        );
        const { rights, sourceAuthority } = source.manifest.proposal;
        for (const value of [
          rights.attribution,
          rights.arabicBasis,
          rights.residualRisk,
          sourceAuthority.edition,
          ...sourceAuthority.limitations,
          ...rights.excludedMaterial,
        ]) {
          assert(
            text.includes(value.replace(/\s+/g, " ")),
            "About page lost a released rights/source disclosure",
          );
        }
        for (const license of ["by", "by-nc-sa"]) {
          assert(
            (await page
              .locator(
                `main a[href="https://creativecommons.org/licenses/${license}/4.0/"]`,
              )
              .count()) > 0,
          );
        }
        assert.equal(
          await page.locator(`main a[href="${source.releaseUrl}"]`).count(),
          1,
        );
      }
      if (label === "isabah-about") {
        assert.equal(
          await page
            .locator(`main a[href="${isabahSource.machineText.sourceUrl}"]`)
            .count(),
          1,
        );
        assert.equal(
          await page
            .locator(
              `main a[href="${isabahSource.facsimileAuthority.volumes[0].viewerUrl}"]`,
            )
            .count(),
          1,
        );
        assert(
          (await page.locator("main").innerText()).includes(
            isabahSource.sourceBinding.limitation,
          ),
        );
      }
      await geometry(label);
      if (width === 390 && (label === "home" || label === "site-about")) {
        await page.setViewportSize({ width: 320, height });
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
        await geometry(`${label}-320-text-200`);
        await page.evaluate(() =>
          document.documentElement.style.removeProperty("font-size"),
        );
        await page.setViewportSize({ width, height });
      }
      if (label === "bukhari-about" || label === "isabah-about") {
        await page.screenshot({
          path: `${output}/${width}-${label}-full.png`,
          fullPage: true,
        });
        const contentsLinks = page
          .getByRole("navigation", { name: "On this page", exact: true })
          .getByRole("link");
        assert.deepEqual(
          await contentsLinks.evaluateAll((links) =>
            links.map((link) => link.getAttribute("href")),
          ),
          await page
            .locator(".book-about-content h2")
            .evaluateAll((headings) =>
              headings.map((heading) => `#${heading.id}`),
            ),
          "About contents must reach every section in reading order",
        );
        for (const link of await contentsLinks.all()) {
          const destination = await link.getAttribute("href");
          await link.focus();
          await page.keyboard.press("Enter");
          await page.waitForURL((url) => url.hash === destination);
          assert.equal(new URL(page.url()).hash, destination);
          await page.waitForFunction((id) => {
            const top = document.querySelector(id).getBoundingClientRect().top;
            return top >= 0 && top < innerHeight;
          }, destination);
        }
        const returnLink = page.getByRole("link", {
          name: "Return to reading",
          exact: true,
        });
        await returnLink.focus();
        await page.keyboard.press("Tab");
        await page.keyboard.press("Shift+Tab");
        assert(
          await returnLink.evaluate(
            (el) =>
              el === document.activeElement &&
              getComputedStyle(el).outlineStyle !== "none",
          ),
        );
        await geometry(`${label}-keyboard`);
        const target = await returnLink.getAttribute("href");
        await page.keyboard.press("Enter");
        await page.waitForURL(base + target);
        if (width === 390) {
          for (const [testWidth, textScale, variant] of [
            [320, 1, "narrow-320"],
            [390, 2, "text-200"],
          ]) {
            await page.setViewportSize({ width: testWidth, height });
            await page.goto(base + path);
            if (textScale === 2)
              await page.addStyleTag({
                content: "html { font-size: 200% !important; }",
              });
            await page.evaluate(() => document.fonts.ready);
            await geometry(`${label}-${variant}`);
            await page.screenshot({
              path: `${output}/${width}-${label}-${variant}-full.png`,
              fullPage: true,
            });
          }
          await page.setViewportSize({ width, height });
        }
      }
    }
    for (const [index, [section, records]] of [...groups.entries()].entries()) {
      const path = sectionLinks[index];
      const capture = index === 0 || index === groups.size - 1;
      const response = await page.goto(base + path);
      assert.equal(response.status(), 200);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(
        await page
          .locator(
            '.book-edition-note a[href="/works/sahih-al-bukhari/about/"]',
          )
          .count(),
        1,
      );
      assert.doesNotMatch(
        await page.getByRole("heading", { level: 1 }).textContent(),
        /^\s*\(?\s*\d+(?:\.|\s)/,
        "Section navigation title includes a source numbering prefix",
      );
      assert.equal(
        await page.locator(".bukhari-record").count(),
        records.length,
      );
      const rendered = await page
        .locator(".bukhari-record")
        .evaluateAll((elements) =>
          elements.map((el) => ({
            id: el.id,
            graph: Boolean(el.querySelector(".bukhari-source-graph")),
            english: el.querySelector(".bukhari-english > p:last-child")
              .textContent,
            arabic: el.querySelector(".bukhari-arabic > p:last-child")
              .textContent,
            notes: [
              ...el.querySelectorAll(
                '[aria-label="Uncertainty disclosures"] li > span',
              ),
            ].map((note) => note.textContent),
          })),
        );
      assert.deepEqual(
        rendered,
        records.map((record) => ({
          id: record.sourceUnitId,
          graph: Boolean(record.isnad),
          english: record.english,
          arabic: record.arabic,
          notes: record.uncertainties.map((note) => note.summary),
        })),
      );
      if (index === 0) {
        await page
          .getByRole("button", { name: "Chapter info", exact: true })
          .click();
        assert.equal(
          await page
            .getByRole("dialog", { name: "Chapter info" })
            .locator(".book-edition-note")
            .isVisible(),
          true,
        );
        await page.getByRole("button", { name: "Close chapter info" }).click();
        await page
          .getByRole("button", { name: "Reading", exact: true })
          .click();
        assert.equal(
          await page.locator(".bukhari-arabic").first().isVisible(),
          false,
        );
        await page
          .getByRole("button", { name: "Reading settings", exact: true })
          .click();
        await page.getByRole("radio", { name: "Dark", exact: true }).check();
        await page
          .getByRole("combobox", { name: "Reading language" })
          .selectOption("ar");
        await page.getByRole("button", { name: "Done", exact: true }).click();
        assert.equal(
          await page.locator(".bukhari-english").first().isVisible(),
          false,
        );
        await page.reload();
        await page.waitForFunction(
          () =>
            document
              .querySelector(".bukhari-reader")
              ?.getAttribute("data-reader-theme") === "dark",
        );
        await page
          .getByRole("button", { name: "Reading settings", exact: true })
          .click();
        await page.getByRole("radio", { name: "Paper", exact: true }).check();
        await page.getByRole("button", { name: "Done", exact: true }).click();
        await page
          .getByRole("button", { name: "Bilingual", exact: true })
          .click();
      }
      await page.getByRole("button", { name: "Contents", exact: true }).click();
      const sectionNav = page.getByRole("navigation", {
        name: "Reading sections",
        exact: true,
      });
      assert.equal(
        await sectionNav.locator('[aria-current="page"]').getAttribute("href"),
        path,
      );
      assert.deepEqual(
        await sectionNav
          .getByRole("link")
          .evaluateAll((links) =>
            links.map((link) => link.getAttribute("href")),
          ),
        sectionLinks,
      );
      const adjacent = [
        sectionLinks[index - 1],
        sectionLinks[index + 1],
      ].filter(Boolean);
      assert.deepEqual(
        await page
          .getByRole("navigation", { name: "Continue reading" })
          .getByRole("link")
          .evaluateAll((links) =>
            links.map((link) => link.getAttribute("href")),
          ),
        [...adjacent, "#top"],
      );
      await geometry(`${section}-navigation`, capture);
      await page.getByRole("button", { name: "Close contents" }).click();
      const reports = records.filter(
        (record) => record.printedHadithNumber !== null,
      );
      const expectedJumps = reports.map((record) => {
        const number = record.printedHadithNumber;
        const matches = reports.filter(
          (other) => other.printedHadithNumber === number,
        );
        const occurrence = matches.indexOf(record) + 1;
        return {
          href: `#${record.sourceUnitId}`,
          label:
            matches.length === 1
              ? `Hadith ${number}`
              : `Hadith ${number} (${occurrence} of ${matches.length})`,
          repeated: matches.length > 1,
        };
      });
      const go = page.getByRole("button", {
        name: "Go to hadith",
        exact: true,
      });
      const jump = page.getByRole("dialog", {
        name: "Go to hadith",
        exact: true,
      });
      assert.equal(await go.count(), Number(reports.length > 0));
      if (reports.length > 0) {
        await go.click();
        assert.deepEqual(
          await jump.getByRole("link").evaluateAll((links) =>
            links.map((link) => ({
              href: link.getAttribute("href"),
              label: link.textContent,
            })),
          ),
          expectedJumps.map(({ href, label }) => ({ href, label })),
        );
        const repeatedJumps = expectedJumps.filter((link) => link.repeated);
        if (repeatedJumps.length) {
          await geometry(`${section}-repeated-numbers`);
        }
        for (const { label, href } of repeatedJumps) {
          const link = jump.getByRole("link", { name: label, exact: true });
          assert.equal(await link.count(), 1);
          await link.click();
          assert.equal(new URL(page.url()).hash, href);
          await go.click();
        }
        const firstReport = reports[0];
        await jump.getByRole("link").first().click();
        assert.equal(new URL(page.url()).hash, `#${firstReport.sourceUnitId}`);
        await page.reload();
        await page.evaluate(() => document.fonts.ready);
        const target = page.locator(`#${firstReport.sourceUnitId}`);
        // Native scroll restoration can settle after the load event.
        await page.waitForFunction(
          (id) => {
            const y = document.getElementById(id).getBoundingClientRect().top;
            return y >= 0 && y < innerHeight;
          },
          firstReport.sourceUnitId,
          { timeout: 5000 },
        );
        const details = target.locator("details");
        await details.locator("summary").click();
        assert(await details.evaluate((el) => el.open));
        await geometry(`${section}-expanded`, capture);
      }
      const last = records.at(-1);
      await page.goto(
        `${base}/works/sahih-al-bukhari/${section}/#${last.sourceUnitId}`,
      );
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(
        (id) => {
          const y = document.getElementById(id).getBoundingClientRect().top;
          return y >= 0 && y < innerHeight;
        },
        last.sourceUnitId,
        { timeout: 5000 },
      );
      await geometry(`${section}-last-record`, capture);
    }
    assert.deepEqual(errors, [], "Browser runtime errors");
    results.push({
      width,
      height,
      pages: overviewPages.length + groups.size,
      bookAboutNavigation: true,
      repositoryDisclosures: true,
      textParity: true,
      disclosures,
      stableLinks: true,
      geometry: "passed",
    });
    await page.close();
    activePage = null;
  }
  await writeFile(
    `${output}/results.json`,
    JSON.stringify(
      { base, releaseId: source.manifest.releaseId, results },
      null,
      2,
    ),
  );
  console.log(
    `Book presentation passed: ${overviewPages.length + groups.size} pages at 3 viewports, all ${source.records.length} records and ${disclosures} disclosures preserved.`,
  );
} catch (error) {
  if (activePage && !activePage.isClosed()) {
    await activePage.screenshot({ path: `${output}/failure.png` });
    await writeFile(
      `${output}/failure.json`,
      JSON.stringify(
        {
          url: activePage.url(),
          viewport: activePage.viewportSize(),
          error: String(error),
        },
        null,
        2,
      ),
    );
  }
  throw error;
} finally {
  await browser?.close();
  await server?.stop();
}
