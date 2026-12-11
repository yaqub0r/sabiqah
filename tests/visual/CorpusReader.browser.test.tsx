import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { page, userEvent } from "vitest/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CorpusReader } from "../../apps/web/src/components/CorpusReader";
import { CorpusCoverage } from "../../apps/web/src/components/CorpusCoverage";
import "../../apps/web/src/styles/global.css";

const corpusId = "al-isabah-visual-fixture";
const sourceCommit = "a3b76bfc72cc9d5d8f6d7d26f249f2f32b0ef178";
const sectionId = "volume-08-pages-0001-0025";

function record(
  id: string,
  number: number,
  titleEn: string,
  titleAr: string,
  english: string,
) {
  return {
    schemaVersion: "2.0.0",
    corpusId,
    cohortId: "distribution:synthetic-v2",
    id,
    kind: "entry",
    sequence: number,
    printedEntryNumber: number,
    volume: 8,
    title: { en: titleEn, ar: titleAr },
    translationState: "translated",
    machineAssessment: "passed",
    humanReview: "unreviewed",
    segments: [
      {
        id: `${id}-segment-0001`,
        arabic: "نص عربي للقراءة واختبار بنية المدخل.",
        english,
        pages: [
          {
            volume: 8,
            printedPage: 1,
            readerPage: null,
            providerPage: "https://github.com/OpenITI/0875AH",
          },
        ],
        machineState: "machine_validated_unreviewed",
      },
    ],
    names: [],
    unresolved: [],
    workflowStages: [
      {
        stage: "machine_validation",
        state: "complete",
        summary: "Deterministic visual fixture.",
      },
    ],
    source: {
      authorityId: "al-isabah-openiti-5835c18-aco-v1",
      producerAuthorityId: "openiti-cleaned-arabic-comparison",
      entryNumber: number,
      pages: ["V08P001"],
      sourceTextSha256: "b".repeat(64),
      sourceUrl: "https://github.com/OpenITI/0875AH",
      license: {
        spdx: "CC-BY-NC-SA-4.0",
        url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
      },
      attribution: "OpenITI synthetic visual fixture",
      englishRights: {
        license: {
          spdx: "CC-BY-NC-SA-4.0",
          url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
        },
        attribution: "Al-Isabah synthetic English visual fixture",
      },
      rightsMatrix: {
        id: "al-isabah-rights-synthetic",
        schema: "al-isabah.book-rights-matrix.v1",
        decision: "approved-under-cc-by-nc-sa-4.0",
        reviewedOn: "2026-08-15",
        followUp: "required-on-change",
      },
      alignment: {
        method: "al-isabah-public-distribution-v2",
        titleScore: 1,
        bodyScore: 1,
      },
    },
    provenance: {
      sourceAuthorityId: "al-isabah-openiti-5835c18-aco-v1",
      producerAuthorityId: "openiti-cleaned-arabic-comparison",
      sourceArtifactSha256: "a".repeat(64),
      sourceTextSha256: "b".repeat(64),
    },
  };
}

const shortRecord = record(
  "isabah-entry-00011430",
  11426,
  "Duba'a bint Amir",
  "ضباعة بنت عامر",
  "al-Tabari mentioned her among those concerning whom the following was revealed: “And do not marry those women whom your fathers married” [al-Nisa': 22].",
);
const contextualRecord = {
  ...shortRecord,
  headingsBefore: [
    {
      level: "letter",
      en: "Letter Ḍād (ض)",
      ar: "حرف الضاد المعجمة",
      context: "continued",
      contextSourceEntryNumber: 11425,
    },
    {
      level: "section",
      en: "Section One",
      ar: "القسم الأول",
      context: "continued",
      contextSourceEntryNumber: 11425,
    },
  ],
};
const longRecord = record(
  "isabah-entry-00011443",
  11439,
  "Tufya",
  "طفية",
  "A deliberately longer body. ".repeat(12) +
    "It introduces the following verse:\n\n" +
    "The first translated line of poetry,\nthe second translated line of poetry.\n\n" +
    "Another measured pair of lines,\nset apart for deliberate reading.\n\n" +
    "Meter: al-Tawil\n\n" +
    "The prose account then continues.",
);
const structuredRecord = {
  ...longRecord,
  segments: longRecord.segments.map((segment) => ({
    ...segment,
    arabic: "نثر تمهيدي للقراءة:\nبيت أول من الشعر\nبيت ثان من الشعر",
  })),
  headingsBefore: [
    {
      level: "section",
      en: "Sections Two and Three",
      ar: "القسم الثاني والقسم الثالث",
      noteEn: "No entries are recorded in either section.",
      noteAr: "لم يذكر فيهما أحد",
    },
    { level: "section", en: "Section Four", ar: "الرابع" },
  ],
};

let root: Root;
let chapterTitle: string | undefined;
let sectionLoadGate: Promise<void> | undefined;
let secondPageGroup: boolean;
let crossVolumeEntry: boolean;
let coverageFixture: boolean;

function response(body: unknown, ok = true) {
  return Promise.resolve({ ok, json: async () => body });
}

async function waitForVolumeShelf() {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const cards = document.querySelectorAll<HTMLElement>(".coverage-card");
    if (cards.length === 8) return [...cards];
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("The deterministic volume fixture did not render.");
}

function rectanglesOverlap(a: DOMRect, b: DOMRect) {
  return (
    a.left < b.right - 1 &&
    a.right > b.left + 1 &&
    a.top < b.bottom - 1 &&
    a.bottom > b.top + 1
  );
}

async function settleReaderLayout() {
  await document.fonts.ready;
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  await Promise.all(
    document
      .getAnimations()
      .map((animation) => animation.finished.catch(() => {})),
  );
}

function expectWithinViewport(element: Element) {
  const rect = element.getBoundingClientRect();
  expect(rect.left).toBeGreaterThanOrEqual(-1);
  expect(rect.right).toBeLessThanOrEqual(innerWidth + 1);
}

beforeEach(() => {
  sectionLoadGate = undefined;
  secondPageGroup = false;
  crossVolumeEntry = false;
  coverageFixture = false;
  chapterTitle = undefined;
  localStorage.clear();
  document.body.innerHTML = '<main class="shell" id="visual-root"></main>';
  window.history.replaceState(null, "", "/works/al-isabah/");

  const sourceCounts: Record<number, number> = {
    1: 1536,
    2: 1497,
    3: 1491,
    4: 1633,
    5: 1602,
    6: 1722,
    7: 1938,
    8: 879,
  };
  const volumes = [1, 2, 3, 4, 5, 6, 7, 8].map((number) => {
    const itemCount =
      number === 1 ? 0 : number === 7 ? 672 : number === 8 ? 879 : number;
    return {
      id: `volume-${String(number).padStart(2, "0")}`,
      number,
      label: `Volume ${number}`,
      availability:
        itemCount === sourceCounts[number]
          ? "complete_translation"
          : itemCount === 0
            ? "not_translated"
            : "selected_passages",
      sourceItemCount: sourceCounts[number],
      itemCount,
      sectionCount: itemCount === 0 ? 0 : 1,
      firstPrintedPage: itemCount === 0 ? null : 1,
      lastPrintedPage: itemCount === 0 ? null : 25,
      description: "Deterministic coverage fixture.",
    };
  });

  vi.stubGlobal(
    "fetch",
    vi.fn((input: string | URL | Request) => {
      const path = (
        typeof input === "string" ? input : input.toString()
      ).replace(/\?edition=link-role-fixture$/, "");
      if (path === "/api/session") {
        return response({
          identity: {
            login: "visual-reviewer",
            membershipStatus: "active",
          },
        });
      }
      if (path === "/api/corpus/al-isabah/summary") {
        return response({
          schemaVersion: "2.0.0",
          work: {
            slug: "al-isabah",
            titleAr: "الإصابة في تمييز الصحابة",
            titleEn: "Al-Isabah fi Tamyiz al-Sahabah",
          },
          corpus: {
            id: corpusId,
            sourceRepository: "https://github.com/yaqub0r/al-isabah",
            sourceCommit,
            generatedAt: "2026-08-13T00:00:00.000Z",
            promotionStatus: "blocked",
          },
          counts: {
            entries: 1_565,
            passages: 0,
            translated: 1_565,
            needsAttention: 0,
            unresolvedItems: 310,
            humanReviewed: 0,
          },
          exclusions: {
            contextualPassagesPendingPublicSourceAlignment: 14,
            recordsPendingRemediation: 0,
          },
          volumes: coverageFixture
            ? volumes.map((volume) => ({
                ...volume,
                passageCount: volume.number === 8 ? 1 : 0,
              }))
            : volumes,
        });
      }
      if (path === "/api/corpus/al-isabah/reading-locations")
        return crossVolumeEntry
          ? response({
              corpusId,
              locations: [
                {
                  id: structuredRecord.id,
                  volume: 8,
                  printedPageStart: 619,
                  printedPageEnd: 619,
                },
              ],
            })
          : Promise.resolve(new Response(null, { status: 404 }));
      if (path === "/api/corpus/al-isabah/index") {
        return response({
          schemaVersion: "2.0.0",
          corpusId,
          ...(chapterTitle
            ? { volumes: [{ volume: 8, title: chapterTitle }] }
            : {}),
          items: [contextualRecord, structuredRecord].map((item) => ({
            id: item.id,
            kind: item.kind,
            sequence: item.sequence,
            printedEntryNumber: item.printedEntryNumber,
            volume: item.volume,
            printedPageStart:
              secondPageGroup && item.id === structuredRecord.id ? 6 : 1,
            printedPageEnd:
              secondPageGroup && item.id === structuredRecord.id ? 6 : 1,
            sectionId,
            titleEn: item.title.en,
            titleAr: item.title.ar,
            translationState: item.translationState,
            machineAssessment: item.machineAssessment,
            humanReview: item.humanReview,
            unresolvedCount: 0,
          })),
        });
      }
      if (path === "/api/corpus/al-isabah/reviews") {
        return response({
          corpusId,
          reviewedItems: coverageFixture ? 2 : 1,
          items: {
            [shortRecord.id]: {
              approvalCount: 1,
              currentUserApproved: true,
              latestApprovalAt: 1,
            },
            ...(coverageFixture && {
              [contextualRecord.id]: { approvalCount: 1 },
            }),
          },
        });
      }
      if (path === "/api/corpus/al-isabah/progress") {
        return response({ corpusId, readItems: 0, items: {} });
      }
      if (path === "/api/corpus/al-isabah/reports") {
        return response({
          issue: {
            number: 91,
            url: "https://github.com/yaqub0r/sabiqah/issues/91",
          },
        });
      }
      if (path.startsWith("/api/corpus/al-isabah/phrase-search?")) {
        return response({
          corpusId,
          edition: "fixture",
          sections: [sectionId],
        });
      }
      if (
        path.split("?")[0] === `/api/corpus/al-isabah/sections/${sectionId}`
      ) {
        return (sectionLoadGate ?? Promise.resolve()).then(() =>
          response({
            schemaVersion: "2.0.0",
            corpusId,
            id: sectionId,
            volume: 8,
            label: "Pages 1–25",
            availability: "complete_translation",
            position: 1,
            totalSections: 1,
            printedPageStart: 1,
            printedPageEnd: 1,
            previousSectionId: null,
            nextSectionId: null,
            items: [
              contextualRecord,
              crossVolumeEntry
                ? {
                    ...structuredRecord,
                    segments: structuredRecord.segments.map((segment) => ({
                      ...segment,
                      pages: [
                        { ...segment.pages[0]!, volume: 8, printedPage: 619 },
                        { ...segment.pages[0]!, volume: 9, printedPage: 3 },
                      ],
                    })),
                  }
                : structuredRecord,
            ],
          }),
        );
      }
      return response({}, false);
    }),
  );

  root = createRoot(document.getElementById("visual-root")!);
});

afterEach(() => {
  root.unmount();
  delete document.body.dataset.biographyEdition;
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("CorpusReader presentation quality", () => {
  it("opens retained entries at their corrected volume and labels both source pages", async () => {
    crossVolumeEntry = true;
    document.body.dataset.biographyEdition = "link-role-fixture";
    window.history.replaceState(
      null,
      "",
      `?volume=8&page=1#${structuredRecord.id}`,
    );
    root.render(<CorpusReader />);
    await expect
      .element(page.getByRole("heading", { name: "Page 619", exact: true }))
      .toBeVisible();
    await expect
      .element(page.getByText("Vol. 8, p. 619 · Vol. 9, p. 3", { exact: true }))
      .toBeVisible();
    await settleReaderLayout();
    await page.screenshot({
      path: `../../.runtime/visual-qa/reader-cross-volume-${innerWidth}.png`,
    });
  });

  it("visually distinguishes reader panel actions from navigation links", async () => {
    document.body.dataset.biographyEdition = "link-role-fixture";
    root.render(<CorpusReader />);
    const action = page.getByRole("button", { name: "Chapter info" });
    await expect.element(action).toBeVisible();
    expect(getComputedStyle(action.element()).textDecorationLine).toBe("none");
    const citation = page
      .getByRole("link", { name: "Cite this edition" })
      .first();
    await expect.element(citation).toBeVisible();
    expect(getComputedStyle(citation.element()).textDecorationLine).toBe(
      "underline",
    );
    await action.click();
    await expect
      .element(page.getByRole("dialog", { name: "Chapter info" }))
      .toBeVisible();
  });

  it("applies and saves the reader theme with one filled radio indicator", async () => {
    root.render(<CorpusReader />);
    const settings = page.getByRole("button", { name: "Reading settings" });
    await settings.click();
    const dialog = page.getByRole("dialog", { name: "Reading settings" });
    const themes = [
      ["Paper", "rgb(247, 243, 234)", "rgb(247, 243, 234)"],
      ["Low glare", "rgb(32, 39, 35)", "rgb(41, 50, 44)"],
      ["Dark", "rgb(18, 18, 18)", "rgb(30, 30, 30)"],
    ] as const;
    await expect
      .element(dialog.getByRole("radio", { name: "Paper" }))
      .toBeChecked();
    for (const [name, color, drawerColor] of themes) {
      const choice = dialog.getByRole("radio", { name, exact: true });
      await choice.click();
      await expect.element(choice).toBeChecked();
      const radios = dialog
        .element()
        .querySelectorAll<HTMLInputElement>('[name="reader-theme"]');
      for (const radio of radios) {
        const fill = getComputedStyle(radio).backgroundImage;
        expect(fill.startsWith("radial-gradient")).toBe(radio.checked);
        expectWithinViewport(radio);
      }
      expect(getComputedStyle(dialog.element()).backgroundColor).toBe(
        drawerColor,
      );
      expect(getComputedStyle(document.documentElement).backgroundColor).toBe(
        color,
      );
      await settleReaderLayout();
      await page.screenshot({
        path: `../../.runtime/visual-qa/reader-theme-${name.toLowerCase().replace(" ", "-")}-${innerWidth}.png`,
      });
    }
    await dialog.getByRole("button", { name: "Close" }).click();
    expect(getComputedStyle(document.documentElement).backgroundColor).toBe(
      "rgb(18, 18, 18)",
    );
    root.unmount();
    expect(getComputedStyle(document.documentElement).backgroundColor).toBe(
      "rgb(247, 243, 234)",
    );
    root = createRoot(document.getElementById("visual-root")!);
    root.render(<CorpusReader />);
    await settings.click();
    await expect
      .element(dialog.getByRole("radio", { name: "Dark", exact: true }))
      .toBeChecked();
  });

  it("opens independent book search and highlights exact English and Arabic phrase matches", async () => {
    root.render(<CorpusReader />);
    const search = page.getByRole("button", { name: "Search this book" });
    const modes = page.getByRole("group", { name: "Reading layout" });
    await expect.element(modes).toBeVisible();
    expect(modes.element().contains(search.element())).toBe(false);
    await expect.element(search).toBeVisible();
    await settleReaderLayout();
    expectWithinViewport(search.element());
    expect(search.element().getBoundingClientRect().bottom).toBeLessThan(
      innerHeight,
    );
    await search.click();
    const field = page.getByRole("searchbox", {
      name: "Phrase, name, or entry number",
    });
    for (const phrase of ["deliberately longer body", "تمهيدي للقراءة"]) {
      await field.fill(phrase);
      await page.getByRole("button", { name: "Search text" }).click();
      await expect
        .element(page.getByRole("dialog").getByText(phrase, { exact: true }))
        .toBeVisible();
      expect(document.querySelector("dialog mark")?.textContent).toBe(phrase);
      expectWithinViewport(document.querySelector("dialog mark")!);
    }
    await page.getByRole("button", { name: /تمهيدي للقراءة/ }).click();
    await expect
      .poll(() => window.location.hash)
      .toBe("#" + structuredRecord.id);
  });
  it("brings the destination heading into view from the section footer", async () => {
    secondPageGroup = true;
    root.render(<CorpusReader />);
    const header = document.querySelector("#visual-root")!;
    for (const direction of ["Next", "Previous"]) {
      await page.getByRole("button", { name: direction + " section" }).click();
      const expected = direction === "Next" ? "Page 6" : "Pages 1–5";
      await expect
        .element(page.getByRole("heading", { name: expected, exact: true }))
        .toHaveFocus();
      await settleReaderLayout();
      const heading = header.querySelector(".reading-section-header h2")!;
      const toolbar = header.querySelector(".reader-toolbar")!;
      expect(heading.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        toolbar.getBoundingClientRect().bottom - 1,
      );
      expect(heading.getBoundingClientRect().bottom).toBeLessThan(innerHeight);
    }
    const contents = page.getByRole("button", { name: "Contents: Volume 8" });
    if (
      document.querySelector(
        '[aria-controls="reader-contents"][aria-expanded="false"]',
      )
    ) {
      await contents.click();
    }
    await page.getByRole("tab", { name: "Sections", exact: true }).click();
    await page.getByRole("button", { name: /^Page 6\b/ }).click();
    await expect
      .element(page.getByRole("heading", { name: "Page 6", exact: true }))
      .toHaveFocus();
  });
  it("reconciles the live URL anchor when asynchronous content resolves", async () => {
    root.unmount();
    let releaseSection!: () => void;
    sectionLoadGate = new Promise<void>((resolve) => {
      releaseSection = resolve;
    });
    window.history.replaceState(
      null,
      "",
      `/works/al-isabah/?volume=8&section=${sectionId}`,
    );
    document.body.innerHTML =
      '<div aria-hidden="true" style="height: 1800px"></div><main class="shell" id="visual-root"></main>';
    const container = document.getElementById("visual-root")!;
    container.innerHTML = renderToString(<CorpusReader />);
    root = hydrateRoot(container, <CorpusReader />);

    const fetchDeadline = Date.now() + 5_000;
    while (
      Date.now() < fetchDeadline &&
      !vi
        .mocked(fetch)
        .mock.calls.some(([input]) =>
          String(input).includes(`/sections/${sectionId}`),
        )
    ) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([input]) =>
          String(input).includes(`/sections/${sectionId}`),
        ),
    ).toBe(true);
    window.history.replaceState(
      null,
      "",
      `/works/al-isabah/?volume=8&section=${sectionId}#${structuredRecord.id}`,
    );
    window.scrollTo(0, 0);
    releaseSection();

    const scrollDeadline = Date.now() + 5_000;
    let target: HTMLElement | null = null;
    while (Date.now() < scrollDeadline) {
      target = document.getElementById(structuredRecord.id);
      if (
        target &&
        window.scrollY > 0 &&
        target.getBoundingClientRect().top >= 0 &&
        target.getBoundingClientRect().top < window.innerHeight
      ) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    expect(target).not.toBeNull();
    expect(window.location.hash).toBe(`#${structuredRecord.id}`);
    expect(window.scrollY).toBeGreaterThan(0);
    expect(target!.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    expect(target!.getBoundingClientRect().top).toBeLessThan(
      window.innerHeight,
    );
  });

  it("scrolls a server-rendered direct link after asynchronous hydration", async () => {
    root.unmount();
    window.history.replaceState(
      null,
      "",
      `/works/al-isabah/?volume=8&section=${sectionId}#${structuredRecord.id}`,
    );
    document.body.innerHTML =
      '<div aria-hidden="true" style="height: 1800px"></div><main class="shell" id="visual-root"></main>';
    const container = document.getElementById("visual-root")!;
    container.innerHTML = renderToString(<CorpusReader />);
    window.scrollTo(0, 0);

    root = hydrateRoot(container, <CorpusReader />);

    const deadline = Date.now() + 5_000;
    let target: HTMLElement | null = null;
    while (Date.now() < deadline) {
      target = document.getElementById(structuredRecord.id);
      if (
        target &&
        window.scrollY > 0 &&
        target.getBoundingClientRect().top >= 0 &&
        target.getBoundingClientRect().top < window.innerHeight
      ) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    expect(target).not.toBeNull();
    expect(window.location.hash).toBe(`#${structuredRecord.id}`);
    expect(window.scrollY).toBeGreaterThan(0);
    expect(target!.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    expect(target!.getBoundingClientRect().top).toBeLessThan(
      window.innerHeight,
    );

    window.location.hash = contextualRecord.id;
    const subsequentDeadline = Date.now() + 5_000;
    while (Date.now() < subsequentDeadline) {
      const nextTarget = document.getElementById(contextualRecord.id);
      if (
        nextTarget &&
        nextTarget.getBoundingClientRect().top >= 0 &&
        nextTarget.getBoundingClientRect().top < window.innerHeight
      ) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    const subsequentTarget = document.getElementById(contextualRecord.id)!;
    expect(window.location.hash).toBe(`#${contextualRecord.id}`);
    expect(subsequentTarget.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      0,
    );
    expect(subsequentTarget.getBoundingClientRect().top).toBeLessThan(
      window.innerHeight,
    );
  });

  it("keeps the separate coverage dashboard legible and actionable", async () => {
    coverageFixture = true;
    root.render(<CorpusCoverage />);
    const cards = await waitForVolumeShelf();
    const width = document.documentElement.clientWidth;
    const expectedColumns = width >= 1_200 ? 4 : width <= 720 ? 1 : 2;
    const shelf = document.querySelector<HTMLElement>(".volume-shelf")!;
    const actualColumns =
      getComputedStyle(shelf).gridTemplateColumns.split(" ");

    expect(actualColumns).toHaveLength(expectedColumns);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );

    for (const [index, card] of cards.entries()) {
      expect(
        card.scrollWidth,
        `coverage card ${index + 1} width`,
      ).toBeLessThanOrEqual(card.clientWidth);
      expect(
        card.scrollHeight,
        `coverage card ${index + 1} height`,
      ).toBeLessThanOrEqual(card.clientHeight);

      const cardRect = card.getBoundingClientRect();
      for (const child of card.children) {
        const childRect = child.getBoundingClientRect();
        expect(childRect.left).toBeGreaterThanOrEqual(cardRect.left - 1);
        expect(childRect.right).toBeLessThanOrEqual(cardRect.right + 1);
      }

      for (const other of cards.slice(index + 1)) {
        expect(rectanglesOverlap(cardRect, other.getBoundingClientRect())).toBe(
          false,
        );
      }
    }

    expect(cards[7]?.getAttribute("aria-label")).toBe(
      "Volume 8: 879 of 879 source entries translated; 1 of 879 translations human reviewed; Complete working translation",
    );
    const progress = page.getByRole("progressbar", {
      name: "Volume 8 human review",
    });
    await expect
      .element(progress)
      .toHaveAttribute(
        "aria-valuetext",
        "1 of 879 translations human reviewed",
      );
    const zero = page.getByRole("progressbar", {
      name: "Volume 2 human review",
    });
    await expect
      .element(zero)
      .toHaveAttribute("aria-valuetext", "0 of 2 translations human reviewed");
    const read = cards[7]!.querySelector("a.button")!;
    expect(getComputedStyle(read).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(cards[7]?.textContent).toContain("100% translated");
    expect(cards[7]?.textContent).toContain("1 of 879 translations");
    expect(cards[7]?.textContent).toContain("Review remaining translations");
    expect(
      cards[7]
        ?.querySelector<HTMLAnchorElement>('a[href*="review=unreviewed"]')
        ?.getAttribute("href"),
    ).toBe("/works/al-isabah/?volume=8&review=unreviewed");
    expect(cards[0]?.textContent).toContain("Reading not available");
    await page.screenshot({
      element: document.querySelector<HTMLElement>(".edition-overview")!,
      path: `../../.runtime/visual-qa/coverage-dashboard-${width}.png`,
    });
  });

  it("keeps the current chapter visible and gives reading back the contents space", async () => {
    root.render(<CorpusReader />);
    const trigger = page.getByRole("button", {
      name: "Contents: Volume 8",
      exact: true,
    });
    await expect.element(trigger).toBeVisible();
    const mobile = innerWidth <= 600;
    expect(
      document.querySelector(".reader-current")?.getAttribute("aria-expanded"),
    ).toBe(String(!mobile));
    if (mobile) await trigger.click();
    await expect
      .element(page.getByRole("tab", { name: "Sections", exact: true }))
      .toBeVisible();
    const before = document
      .querySelector(".reading-page")!
      .getBoundingClientRect().width;
    await page
      .getByRole("button", { name: "Close contents", exact: true })
      .click();
    await expect
      .poll(() =>
        document
          .querySelector(".reader-current")
          ?.getAttribute("aria-expanded"),
      )
      .toBe("false");
    if (!mobile)
      await expect
        .poll(
          () =>
            document.querySelector(".reading-page")!.getBoundingClientRect()
              .width,
        )
        .toBeGreaterThan(before + 100);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
    await settleReaderLayout();
    await page.screenshot({
      element: document.querySelector(".reader-toolbar")!,
      path: `../../.runtime/visual-qa/reader-closed-${innerWidth}.png`,
    });
  });

  it("keeps full long chapter names visible in the toolbar, contents and information dialog", async () => {
    chapterTitle =
      "This is a long chapter name but we need to be able to handle it";
    root.render(<CorpusReader />);
    const trigger = page.getByRole("button", {
      name: "Contents: " + chapterTitle,
      exact: true,
    });
    await expect.element(trigger).toBeVisible();
    if (innerWidth <= 600) await trigger.click();
    await settleReaderLayout();
    const title = document.querySelector("#reader-nav-panel h3") as HTMLElement;
    expect(title.textContent).toBe(chapterTitle);
    expect(title.scrollHeight).toBeLessThanOrEqual(title.clientHeight + 1);
    expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth + 1);
    expectWithinViewport(title);
    await page.screenshot({
      element: document.querySelector(
        ".reader-dialog[open], .reader-nav-column",
      )!,
      path: `../../.runtime/visual-qa/reader-long-chapter-${innerWidth}.png`,
    });
    await page
      .getByRole("button", { name: "Close contents", exact: true })
      .click();
    const jump = page.getByRole("button", { name: "Go to page", exact: true });
    const info = page.getByRole("button", {
      name: "Chapter info",
      exact: true,
    });
    for (const control of document.querySelectorAll<HTMLElement>(
      ".reader-section-actions button",
    )) {
      expectWithinViewport(control);
      expect(control.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
    await jump.click();
    await expect
      .element(page.getByRole("spinbutton", { name: "Go to page" }))
      .toBeVisible();
    await page
      .getByRole("button", { name: "Close contents", exact: true })
      .click();
    await info.click();
    await expect
      .element(page.getByRole("dialog", { name: "Chapter info", exact: true }))
      .toBeVisible();
    await expect
      .element(
        page.getByText("Page references are not scan-verified.", {
          exact: false,
        }),
      )
      .toBeVisible();
    const heading = document.querySelector("dialog h3") as HTMLElement;
    expect(heading.textContent).toBe(chapterTitle);
    expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth + 1);
  });

  it("keeps settings accessible, prevents both filters being hidden, and restores focus", async () => {
    root.render(<CorpusReader />);
    const trigger = page.getByRole("button", {
      name: "Reading settings",
      exact: true,
    });
    await trigger.click();
    await expect
      .element(
        page.getByRole("dialog", { name: "Reading settings", exact: true }),
      )
      .toBeVisible();
    for (let i = 0; i < 6; i++) {
      await userEvent.tab();
      expect(
        document
          .querySelector(".reader-dialog[open]")!
          .contains(document.activeElement),
      ).toBe(true);
    }
    await page.getByRole("tab", { name: "Entries", exact: true }).click();
    await page
      .getByRole("checkbox", { name: "Reviewed records", exact: true })
      .click();
    await expect
      .element(
        page.getByRole("checkbox", { name: "Unreviewed records", exact: true }),
      )
      .toBeDisabled();
    expect(window.location.search).toContain("review=unreviewed");
    await page.getByRole("tab", { name: "Reading", exact: true }).click();
    await page.getByRole("button", { name: "3", exact: true }).click();
    expect(window.location.search).toContain("size=3");
    const dialog = document.querySelector(".reader-dialog[open]")!;
    await settleReaderLayout();
    expectWithinViewport(dialog);
    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth + 1);
    await page.screenshot({
      element: dialog,
      path: `../../.runtime/visual-qa/reader-settings-${innerWidth}.png`,
    });
    await page.getByRole("button", { name: "Done", exact: true }).click();
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Reading settings",
    );
  });

  it("opens entry study without changing the underlying place", async () => {
    root.render(<CorpusReader />);
    const trigger = page.getByRole("button", {
      name: "Entry 11426",
      exact: true,
    });
    await trigger.click();
    const url = window.location.href;
    await page.getByRole("button", { name: "Next entry", exact: true }).click();
    await page.getByRole("tab", { name: "Source", exact: true }).click();
    await expect
      .element(page.getByRole("dialog", { name: "Entry details", exact: true }))
      .toBeVisible();
    expect(
      document.querySelector(".reader-dialog[open]")!.textContent,
    ).toContain("OpenITI synthetic visual fixture");
    expect(window.location.href).toBe(url);
    await settleReaderLayout();
    await page.screenshot({
      element: document.querySelector(".reader-dialog[open]")!,
      path: `../../.runtime/visual-qa/reader-entry-${innerWidth}.png`,
    });
    await userEvent.keyboard("{Escape}");
    expect(document.activeElement?.textContent).toBe("Entry 11426");
  });

  it("fits long names, enlarged text and both drawers at 320px and 736px", async () => {
    const original = { width: innerWidth, height: innerHeight };
    chapterTitle =
      "This is a long chapter name but we need to be able to handle it";
    try {
      await page.viewport(320, 844);
      document.documentElement.style.fontSize = "200%";
      root.render(<CorpusReader />);
      const trigger = page.getByRole("button", {
        name: "Contents: " + chapterTitle,
        exact: true,
      });
      await expect.element(trigger).toBeVisible();
      await trigger.click();
      await expect
        .element(page.getByRole("dialog", { name: "Contents", exact: true }))
        .toBeVisible();
      const dialog = document.querySelector(".reader-dialog[open]")!;
      await settleReaderLayout();
      expectWithinViewport(dialog);
      expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth + 1);
      for (const tab of dialog.querySelectorAll('[role="tab"]')) {
        const label = document.createRange();
        label.selectNodeContents(tab);
        expect(label.getBoundingClientRect().height).toBeLessThanOrEqual(
          parseFloat(getComputedStyle(tab).lineHeight) + 1,
        );
      }
      const heading = document.querySelector(
        "#reader-nav-panel h3",
      ) as HTMLElement;
      expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth + 1);
      expect(heading.scrollHeight).toBeLessThanOrEqual(
        heading.clientHeight + 1,
      );
      expectWithinViewport(heading);
      await page.screenshot({
        element: dialog,
        path: `../../.runtime/visual-qa/reader-narrow-enlarged-${original.width}.png`,
      });
      await page
        .getByRole("button", { name: "Close contents", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Reading settings", exact: true })
        .click();
      const settings = document.querySelector(".reader-dialog[open]")!;
      await settleReaderLayout();
      expectWithinViewport(settings);
      expect(settings.scrollWidth).toBeLessThanOrEqual(
        settings.clientWidth + 1,
      );
      await page.getByRole("button", { name: "Done", exact: true }).click();
      document.documentElement.style.fontSize = "";
      await page.viewport(736, 844);
      await trigger.click();
      await expect
        .poll(() =>
          document
            .querySelector(".reader-current")
            ?.getAttribute("aria-expanded"),
        )
        .toBe("true");
      expect(document.querySelector(".reader-dialog[open]")).toBeNull();
      expect(
        document.querySelector(".reader-nav-column")?.hasAttribute("inert"),
      ).toBe(false);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        document.documentElement.clientWidth,
      );
      await settleReaderLayout();
      expectWithinViewport(document.querySelector("#reader-nav-panel h3")!);
      await page.screenshot({
        element: document.querySelector(".reader-nav-column")!,
        path: `../../.runtime/visual-qa/reader-midwidth-${original.width}.png`,
      });
    } finally {
      document.documentElement.style.fontSize = "";
      await page.viewport(original.width, original.height);
    }
  });

  it("keeps translation actions compact and usable", async () => {
    root.render(<CorpusReader />);
    const deadline = Date.now() + 5_000;
    let actionBar: HTMLElement | null = null;
    while (Date.now() < deadline) {
      actionBar = document.querySelector<HTMLElement>(".translation-approval");
      if (actionBar?.querySelector("button:not([disabled])")) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    expect(actionBar).not.toBeNull();
    expect(actionBar?.textContent).not.toContain(
      "Approval applies to this English translation",
    );
    expect(actionBar?.textContent).toContain("Mark as read");
    expect(actionBar?.scrollWidth).toBeLessThanOrEqual(actionBar!.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
    await page.screenshot({
      element: actionBar!,
      path: `../../.runtime/visual-qa/translation-actions-${document.documentElement.clientWidth}.png`,
    });
  });

  it("keeps entry-title typography independent of body length", async () => {
    root.render(<CorpusReader />);
    const deadline = Date.now() + 5_000;
    let headings: HTMLElement[] = [];
    while (Date.now() < deadline) {
      headings = [
        ...document.querySelectorAll<HTMLElement>(".reading-record h3"),
      ];
      if (headings.length === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    expect(headings).toHaveLength(2);
    expect(
      headings.map((heading) => getComputedStyle(heading).fontSize),
    ).toEqual([
      getComputedStyle(headings[0]!).fontSize,
      getComputedStyle(headings[0]!).fontSize,
    ]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
    for (const [index, heading] of headings.entries()) {
      const header = heading.closest<HTMLElement>("header");
      expect(header).not.toBeNull();
      await page.screenshot({
        element: header!,
        path: `../../.runtime/visual-qa/entry-title-${document.documentElement.clientWidth}-${index === 0 ? "short" : "long"}.png`,
      });
    }
  });

  it("keeps source-structure headings distinct and collision-free", async () => {
    root.render(<CorpusReader />);
    const deadline = Date.now() + 5_000;
    let headings: HTMLElement[] = [];
    while (Date.now() < deadline) {
      headings = [
        ...document.querySelectorAll<HTMLElement>(".source-structure-heading"),
      ];
      if (headings.length === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    expect(headings).toHaveLength(2);
    expect(headings[0]?.textContent).toContain("Continued source context");
    expect(headings[0]?.textContent).toContain("Letter Ḍād (ض)");
    expect(headings[0]?.textContent).toContain("Section One");
    expect(headings[1]?.textContent).toContain(
      "No entries are recorded in either section.",
    );
    expect(headings[1]?.textContent).toContain("Section Four");
    for (const heading of headings) {
      expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
    const rows = [
      ...headings[1]!.querySelectorAll<HTMLElement>(".source-structure-row"),
    ].map((child) => child.getBoundingClientRect());
    expect(rectanglesOverlap(rows[0]!, rows[1]!)).toBe(false);
    await page.screenshot({
      element: headings[0]!,
      path: `../../.runtime/visual-qa/source-context-${document.documentElement.clientWidth}.png`,
    });
    await page.screenshot({
      element: headings[1]!,
      path: `../../.runtime/visual-qa/source-structure-${document.documentElement.clientWidth}.png`,
    });
  });

  it("keeps separate Arabic and English rights readable", async () => {
    root.render(<CorpusReader />);
    const deadline = Date.now() + 5_000;
    let provenance: HTMLElement | null = null;
    while (Date.now() < deadline) {
      provenance = document.querySelector<HTMLElement>(".provenance-line");
      if (provenance?.textContent?.includes("Independently authored English"))
        break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    expect(provenance).not.toBeNull();
    expect(provenance?.textContent).toContain("Arabic source:");
    expect(provenance?.textContent).toContain(
      "Independently authored English:",
    );
    expect(provenance?.textContent).toContain("al-isabah-rights-synthetic");
    expect(provenance?.textContent).toContain("distribution:synthetic-v2");
    provenance!.closest("details")!.open = true;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(provenance?.scrollWidth).toBeLessThanOrEqual(
      provenance!.clientWidth,
    );
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
    await page.screenshot({
      element: provenance!,
      path: `../../.runtime/visual-qa/rights-provenance-${document.documentElement.clientWidth}.png`,
    });
  });

  it("distinguishes bilingual poetry without clipping or overflow", async () => {
    root.render(<CorpusReader />);
    const deadline = Date.now() + 5_000;
    let poetry: HTMLElement | null = null;
    while (Date.now() < deadline) {
      poetry = document.querySelector<HTMLElement>(".poetry-block");
      if (poetry) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    expect(poetry).not.toBeNull();
    expect(poetry?.textContent).toContain("Meter: al-Tawil");
    expect(
      getComputedStyle(poetry!.querySelector("blockquote")!).fontStyle,
    ).toBe("italic");
    expect(document.querySelectorAll(".arabic-poetry p")).toHaveLength(2);
    expect(poetry?.scrollWidth).toBeLessThanOrEqual(poetry!.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
    await page.screenshot({
      element: poetry!.closest<HTMLElement>(".reading-bilingual")!,
      path: `../../.runtime/visual-qa/poetry-${document.documentElement.clientWidth}.png`,
    });
  });

  it("keeps the selected-text action and report dialog usable", async () => {
    root.render(<CorpusReader />);
    const deadline = Date.now() + 5_000;
    let paragraph: HTMLElement | null = null;
    while (Date.now() < deadline) {
      paragraph =
        [
          ...document.querySelectorAll<HTMLElement>(
            '[data-report-language="English"] .corpus-text',
          ),
        ].find((candidate) =>
          candidate.textContent?.includes("al-Tabari mentioned her"),
        ) ?? null;
      if (paragraph) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    expect(paragraph).not.toBeNull();
    const englishTarget = paragraph!.closest<HTMLElement>(
      '[data-report-language="English"]',
    );
    const arabicTarget =
      englishTarget?.parentElement?.querySelector<HTMLElement>(
        '[data-report-language="Arabic"]',
      );
    expect(englishTarget).not.toBeNull();
    expect(arabicTarget).not.toBeNull();
    const range = document.createRange();
    range.setStart(paragraph!.firstChild!, 0);
    range.setEnd(arabicTarget!, 0);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    paragraph!.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));

    const action = await page.getByRole("button", {
      name: "Report selected text",
    });
    await expect.element(action).toBeVisible();
    const contextMenu = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    paragraph!.dispatchEvent(contextMenu);
    expect(contextMenu.defaultPrevented).toBe(false);
    await expect.element(action).toBeVisible();
    await action.click();
    const dialog = document.querySelector<HTMLElement>(
      ".selection-report-dialog",
    );
    expect(dialog).not.toBeNull();
    expect(dialog!.scrollWidth).toBeLessThanOrEqual(dialog!.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
    await page.screenshot({
      path: `../../.runtime/visual-qa/selection-report-${document.documentElement.clientWidth}.png`,
    });
  });
});
