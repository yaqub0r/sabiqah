import { afterEach, expect, it } from "vitest";
import { page } from "vitest/browser";
import { biographyAboutHtml } from "../../workers/platform/src/biographyView";
import type { ReviewCorpusSummary } from "../../packages/release-model/src/reviewCorpus";
import { manifest, cohort, counts } from "../fixtures/biography-about";
import "../../apps/web/src/styles/global.css";

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.style.fontSize = "";
});

it("keeps consolidated current-edition information and long text readable", async () => {
  const summary = {
    counts,
    corpus: {
      id: manifest.corpusId,
      cohorts: [
        cohort(true, 3),
        ...Array.from({ length: 9 }, () => cohort(false, 0)),
      ],
    },
  } as unknown as ReviewCorpusSummary;
  document.body.innerHTML = biographyAboutHtml(
    {
      ...manifest,
      title: "This is a long book title but we need to be able to handle it",
    },
    summary,
  );
  await document.fonts.ready;
  expect(document.querySelectorAll("h2")).toHaveLength(3);
  for (const enlarged of [false, true]) {
    document.documentElement.style.fontSize = enlarged ? "200%" : "";
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      innerWidth,
    );
    for (const el of document.querySelectorAll<HTMLElement>(
      "h1,h2,p,li,.book-navigation",
    )) {
      expect(el.scrollWidth, el.textContent ?? "").toBeLessThanOrEqual(
        el.clientWidth + 1,
      );
      expect(el.scrollHeight).toBeLessThanOrEqual(el.clientHeight + 1);
    }
    await page.screenshot({
      element: document.querySelector(
        enlarged
          ? '[aria-labelledby="reuse-and-credit"] li:nth-child(4)'
          : '[aria-labelledby="reuse-and-credit"]',
      )!,
      path: `../../.runtime/visual-qa/biography-about-${innerWidth}${enlarged ? "-enlarged" : ""}.png`,
    });
  }
});
