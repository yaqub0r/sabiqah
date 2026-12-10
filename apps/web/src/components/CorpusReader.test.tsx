// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeHonorificSearch } from "@sabiqah/release-model";

import { CorpusReader, englishReadingBlocks } from "./CorpusReader";

const corpusId = "al-isabah-reading-a3b76bf-v3";
const sectionId = "volume-08-pages-0001-0025";
const originalScrollIntoView = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "scrollIntoView",
);

function item(id: string, sequence: number, title: string, sentence: string) {
  return {
    schemaVersion: "2.0.0",
    corpusId,
    id,
    kind: "entry",
    sequence,
    printedEntryNumber: sequence,
    volume: 8,
    title: { en: title, ar: "اسم" },
    translationState: "translated",
    machineAssessment: "passed",
    humanReview: "unreviewed",
    segments: [
      {
        id: `${id}-segment-1`,
        arabic: "نص عربي قصير.",
        english: sentence,
        pages: [
          {
            volume: 8,
            printedPage: 3,
            readerPage: 3916,
            providerPage: "https://usul.ai/t/isaba-fi-tamyiz/3916",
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
        summary: "Machine validation passed.",
      },
    ],
    provenance: {
      sourceArtifactId: `al-isabah:entry:${sequence}`,
      sourceArtifactSha256:
        "f12585cea28d7c7b318728f74b1a95a0d8b2812cb25d6e70f1b9e7b0b9422a3f",
    },
  };
}

const firstItem = item(
  "isabah-entry-00010759",
  10759,
  "First short entry",
  "The first short translated record.",
);
const rightsBoundFirstItem = {
  ...firstItem,
  cohortId: "distribution:synthetic-v2",
  source: {
    authorityId: "al-isabah-openiti-5835c18-aco-v1",
    producerAuthorityId: "openiti-cleaned-arabic-comparison",
    entryNumber: 10759,
    pages: ["V08P003"],
    sourceTextSha256:
      "f12585cea28d7c7b318728f74b1a95a0d8b2812cb25d6e70f1b9e7b0b9422a3f",
    sourceUrl:
      "https://github.com/OpenITI/0875AH/blob/5835c183b8bbf4ea454d5c1be2b168b669403771/data/source.mARkdown",
    license: {
      spdx: "CC-BY-NC-SA-4.0",
      url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
    },
    attribution: "OpenITI synthetic fixture",
    englishRights: {
      license: {
        spdx: "CC-BY-NC-SA-4.0",
        url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
      },
      attribution: "Al-Isabah project synthetic English content",
    },
    rightsMatrix: {
      id: "al-isabah-rights-synthetic",
      schema: "al-isabah.book-rights-matrix.v1" as const,
      decision: "approved-under-cc-by-nc-sa-4.0" as const,
      reviewedOn: "2026-08-15",
      followUp: "required-on-change" as const,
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
    sourceArtifactSha256:
      "bc9db8134c8278973967c91c00324531833f643fc0fb2c8ebe318c9ed4469eea",
    sourceTextSha256:
      "f12585cea28d7c7b318728f74b1a95a0d8b2812cb25d6e70f1b9e7b0b9422a3f",
  },
};
const secondItem = item(
  "isabah-entry-00010760",
  10760,
  "Second short entry",
  "The following short record continues in the same reading section.",
);
const linkedSectionId = "volume-08-pages-0126-0150";
const linkedItem = item(
  "isabah-entry-00011827",
  11827,
  "Directly linked entry",
  "The directly linked record renders after its reading section loads.",
);
const untranslatedItem = {
  ...secondItem,
  title: { ...secondItem.title, en: "Entry 10760" },
  translationState: "untranslated" as const,
  segments: secondItem.segments.map((segment) => ({
    ...segment,
    english: "",
  })),
};

beforeEach(() => {
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  if (originalScrollIntoView)
    Object.defineProperty(
      HTMLElement.prototype,
      "scrollIntoView",
      originalScrollIntoView,
    );
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  window.history.replaceState(null, "", "/");
});

function indexedItem(record: ReturnType<typeof item>, recordSectionId: string) {
  return {
    id: record.id,
    kind: record.kind,
    sequence: record.sequence,
    printedEntryNumber: record.printedEntryNumber,
    volume: record.volume,
    printedPageStart: recordSectionId === sectionId ? 3 : 126,
    printedPageEnd: recordSectionId === sectionId ? 3 : 126,
    sectionId: recordSectionId,
    titleEn: record.title.en,
    titleAr: record.title.ar,
    translationState: record.translationState,
    machineAssessment: record.machineAssessment,
    humanReview: record.humanReview,
    unresolvedCount: 0,
  };
}

function readingSection(
  id: string,
  records: ReturnType<typeof item>[],
  position = 1,
) {
  return {
    schemaVersion: "2.0.0",
    corpusId,
    id,
    volume: 8,
    label: "Pages 126–150",
    availability: "complete_translation",
    position,
    totalSections: 2,
    printedPageStart: 126,
    printedPageEnd: 150,
    previousSectionId: position === 1 ? null : sectionId,
    nextSectionId: position === 1 ? linkedSectionId : null,
    items: records,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((nextResolve) => {
    resolve = nextResolve;
  });
  return { promise, resolve };
}

function installScrollSpy() {
  const scrollIntoView = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: scrollIntoView,
  });
  return scrollIntoView;
}

function installReaderFetch(
  records: Array<{
    record: ReturnType<typeof item>;
    section: string;
  }>,
  sections: Map<
    string,
    | ReturnType<typeof readingSection>
    | Promise<ReturnType<typeof readingSection>>
  >,
) {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const path = typeof input === "string" ? input : input.toString();
    if (path === "/api/corpus/al-isabah/index")
      return {
        ok: true,
        json: async () => ({
          schemaVersion: "2.0.0",
          corpusId,
          items: records.map(({ record, section }) =>
            indexedItem(record, section),
          ),
        }),
      };
    if (path === "/api/corpus/al-isabah/reviews")
      return {
        ok: true,
        json: async () => ({ corpusId, reviewedItems: 0, items: {} }),
      };
    if (path === "/api/session")
      return { ok: false, json: async () => ({ error: "anonymous" }) };
    const prefix = "/api/corpus/al-isabah/sections/";
    const body = path.startsWith(prefix)
      ? sections.get(decodeURIComponent(path.slice(prefix.length)))
      : undefined;
    return {
      ok: body !== undefined,
      json: async () => await body,
    };
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function sectionResponses(
  entries: Array<
    [
      string,
      (
        | ReturnType<typeof readingSection>
        | Promise<ReturnType<typeof readingSection>>
      ),
    ]
  >,
) {
  return new Map(entries);
}

describe("CorpusReader", () => {
  it("scrolls a direct entry link after its section finishes loading", async () => {
    const sectionResponse = deferred<ReturnType<typeof readingSection>>();
    const scrollIntoView = installScrollSpy();
    window.history.replaceState(
      null,
      "",
      `/works/al-isabah/?volume=8&section=${linkedSectionId}#${linkedItem.id}`,
    );
    const fetchMock = installReaderFetch(
      [{ record: linkedItem, section: linkedSectionId }],
      sectionResponses([[linkedSectionId, sectionResponse.promise]]),
    );

    render(<CorpusReader />);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/corpus/al-isabah/sections/${linkedSectionId}`,
        expect.objectContaining({ credentials: "same-origin" }),
      ),
    );
    expect(scrollIntoView).not.toHaveBeenCalled();

    sectionResponse.resolve(readingSection(linkedSectionId, [linkedItem], 2));

    expect(
      await screen.findByText(linkedItem.segments[0]!.english),
    ).toBeTruthy();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(scrollIntoView.mock.contexts[0]).toBe(
      document.getElementById(linkedItem.id),
    );
    expect(window.location.hash).toBe(`#${linkedItem.id}`);
  });

  it("keeps a changed hash pending while the target section renders", async () => {
    const sectionResponse = deferred<ReturnType<typeof readingSection>>();
    const scrollIntoView = installScrollSpy();
    window.history.replaceState(
      null,
      "",
      `/works/al-isabah/?volume=8&section=${sectionId}`,
    );
    const fetchMock = installReaderFetch(
      [
        { record: firstItem, section: sectionId },
        { record: linkedItem, section: linkedSectionId },
      ],
      sectionResponses([
        [sectionId, readingSection(sectionId, [firstItem])],
        [linkedSectionId, sectionResponse.promise],
      ]),
    );

    render(<CorpusReader />);
    expect(
      await screen.findByText(firstItem.segments[0]!.english),
    ).toBeTruthy();

    window.history.pushState(null, "", `#${linkedItem.id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/corpus/al-isabah/sections/${linkedSectionId}`,
        expect.objectContaining({ credentials: "same-origin" }),
      ),
    );
    expect(scrollIntoView).not.toHaveBeenCalled();

    sectionResponse.resolve(readingSection(linkedSectionId, [linkedItem], 2));

    expect(
      await screen.findByText(linkedItem.segments[0]!.english),
    ).toBeTruthy();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(scrollIntoView.mock.contexts[0]).toBe(
      document.getElementById(linkedItem.id),
    );
    expect(window.location.search).toContain(`section=${linkedSectionId}`);
    expect(window.location.hash).toBe(`#${linkedItem.id}`);
  });

  it("leaves an unknown anchor harmlessly pending", async () => {
    const scrollIntoView = installScrollSpy();
    window.history.replaceState(
      null,
      "",
      `/works/al-isabah/?volume=8&section=${sectionId}#missing-entry`,
    );
    installReaderFetch(
      [{ record: firstItem, section: sectionId }],
      sectionResponses([[sectionId, readingSection(sectionId, [firstItem])]]),
    );

    render(<CorpusReader />);

    expect(
      await screen.findByText(firstItem.segments[0]!.english),
    ).toBeTruthy();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(window.location.hash).toBe("#missing-entry");
  });

  it("clears a stale entry hash when navigating to another section", async () => {
    const scrollIntoView = installScrollSpy();
    vi.stubGlobal("scrollTo", vi.fn());
    window.history.replaceState(
      null,
      "",
      `/works/al-isabah/?volume=8&section=${linkedSectionId}#${linkedItem.id}`,
    );
    installReaderFetch(
      [
        { record: firstItem, section: sectionId },
        { record: linkedItem, section: linkedSectionId },
      ],
      sectionResponses([
        [sectionId, readingSection(sectionId, [firstItem])],
        [linkedSectionId, readingSection(linkedSectionId, [linkedItem], 2)],
      ]),
    );

    const firstMount = render(<CorpusReader />);
    expect(
      await screen.findByText(linkedItem.segments[0]!.english),
    ).toBeTruthy();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByRole("button", { name: /Pages 1–5/ }));

    expect(
      await screen.findByText(firstItem.segments[0]!.english),
    ).toBeTruthy();
    await waitFor(() =>
      expect(window.location.search).toContain(`section=${sectionId}`),
    );
    expect(window.location.hash).toBe("");

    firstMount.unmount();
    render(<CorpusReader />);
    expect(
      await screen.findByText(firstItem.segments[0]!.english),
    ).toBeTruthy();
    expect(window.location.hash).toBe("");
    expect(
      scrollIntoView.mock.contexts.filter(
        (target) =>
          target instanceof HTMLElement && target.id === linkedItem.id,
      ),
    ).toHaveLength(1);
  });

  it("replaces an existing entry hash when opening a search result", async () => {
    const sectionResponse = deferred<ReturnType<typeof readingSection>>();
    const scrollIntoView = installScrollSpy();
    vi.stubGlobal("scrollTo", vi.fn());
    window.history.replaceState(
      null,
      "",
      `/works/al-isabah/?volume=8&section=${sectionId}#${firstItem.id}`,
    );
    installReaderFetch(
      [
        { record: firstItem, section: sectionId },
        { record: linkedItem, section: linkedSectionId },
      ],
      sectionResponses([
        [sectionId, readingSection(sectionId, [firstItem])],
        [linkedSectionId, sectionResponse.promise],
      ]),
    );

    render(<CorpusReader />);
    expect(
      await screen.findByText(firstItem.segments[0]!.english),
    ).toBeTruthy();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByRole("button", { name: "Search this book" }));
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Phrase, name, or entry number" }),
      { target: { value: "Directly linked" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Directly linked entry/ }),
    );

    expect(window.location.hash).toBe(`#${linkedItem.id}`);
    expect(scrollIntoView).toHaveBeenCalledOnce();

    sectionResponse.resolve(readingSection(linkedSectionId, [linkedItem], 2));
    expect(
      await screen.findByText(linkedItem.segments[0]!.english),
    ).toBeTruthy();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2));
    expect(scrollIntoView.mock.contexts[1]).toBe(
      document.getElementById(linkedItem.id),
    );
  });

  it("scrolls again when search reopens the same entry after navigating away", async () => {
    const scrollIntoView = installScrollSpy();
    vi.stubGlobal("scrollTo", vi.fn());
    window.history.replaceState(
      null,
      "",
      `/works/al-isabah/?volume=8&section=${linkedSectionId}#${linkedItem.id}`,
    );
    installReaderFetch(
      [
        { record: firstItem, section: sectionId },
        { record: linkedItem, section: linkedSectionId },
      ],
      sectionResponses([
        [sectionId, readingSection(sectionId, [firstItem])],
        [linkedSectionId, readingSection(linkedSectionId, [linkedItem], 2)],
      ]),
    );

    render(<CorpusReader />);
    expect(
      await screen.findByText(linkedItem.segments[0]!.english),
    ).toBeTruthy();
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByRole("button", { name: /Pages 1–5/ }));
    expect(
      await screen.findByText(firstItem.segments[0]!.english),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Search this book" }));
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Phrase, name, or entry number" }),
      { target: { value: "Directly linked" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Directly linked entry/ }),
    );

    expect(
      await screen.findByText(linkedItem.segments[0]!.english),
    ).toBeTruthy();
    await waitFor(() =>
      expect(
        scrollIntoView.mock.contexts.filter(
          (target) =>
            target instanceof HTMLElement && target.id === linkedItem.id,
        ),
      ).toHaveLength(2),
    );
  });

  it("requires an explicit meter label before styling text as poetry", () => {
    const prose = englishReadingBlocks(
      "ibn Abd al-Muttalib al-Hashimiyya\n\nal-Daraqutni mentioned her in the Book of Siblings.",
    );

    expect(prose).toEqual([
      { kind: "prose", paragraphs: ["ibn Abd al-Muttalib al-Hashimiyya"] },
      {
        kind: "prose",
        paragraphs: ["al-Daraqutni mentioned her in the Book of Siblings."],
      },
    ]);

    expect(
      englishReadingBlocks(
        "The first verse.\n\nMeter: al-Rajaz\n\nThe prose resumes.",
      ),
    ).toEqual([
      {
        kind: "poetry",
        paragraphs: ["The first verse."],
        meter: "al-Rajaz",
        continuation: undefined,
      },
      { kind: "prose", paragraphs: ["The prose resumes."] },
    ]);
  });

  it("lets anonymous visitors read while keeping approval controls gated", async () => {
    const responses = new Map<string, unknown>([
      [
        "/api/corpus/al-isabah/summary",
        {
          schemaVersion: "2.0.0",
          work: {
            slug: "al-isabah",
            titleAr: "Ø§Ù„Ø¥ØµØ§Ø¨Ø©",
            titleEn: "Al-Isabah fi Tamyiz al-Sahabah",
          },
          corpus: {
            id: corpusId,
            sourceRepository: "https://github.com/yaqub0r/al-isabah",
            sourceCommit: "a3b76bfc72cc9d5d8f6d7d26f249f2f32b0ef178",
            generatedAt: "2026-08-12T00:00:00.000Z",
            promotionStatus: "blocked",
          },
          counts: {
            entries: 2,
            passages: 0,
            translated: 2,
            needsAttention: 0,
            unresolvedItems: 0,
            humanReviewed: 0,
            sourceInventory: 16,
            quarantined: 14,
          },
          exclusions: {
            contextualPassagesPendingPublicSourceAlignment: 14,
            recordsPendingRemediation: 0,
          },
          volumes: [
            {
              id: "volume-08",
              number: 8,
              label: "Volume 8",
              availability: "complete_translation",
              itemCount: 2,
              sectionCount: 1,
              firstPrintedPage: 3,
              lastPrintedPage: 3,
              description: "Complete working translation.",
            },
          ],
        },
      ],
      [
        "/api/corpus/al-isabah/index",
        {
          schemaVersion: "2.0.0",
          corpusId,
          items: [firstItem, secondItem].map((record) => ({
            id: record.id,
            kind: record.kind,
            sequence: record.sequence,
            printedEntryNumber: record.printedEntryNumber,
            volume: record.volume,
            printedPageStart: 3,
            printedPageEnd: 3,
            sectionId,
            titleEn: record.title.en,
            titleAr: record.title.ar,
            translationState: record.translationState,
            machineAssessment: record.machineAssessment,
            humanReview: record.humanReview,
            unresolvedCount: 0,
            searchText: normalizeHonorificSearch(
              `${record.title.en} ${record.segments[0]?.english} ${record === secondItem ? "Muhammad ﷺ" : ""}`,
            ),
          })),
        },
      ],
      [
        "/api/corpus/al-isabah/reviews",
        { corpusId, reviewedItems: 0, items: {} },
      ],
      [
        `/api/corpus/al-isabah/sections/${sectionId}`,
        {
          schemaVersion: "2.0.0",
          corpusId,
          id: sectionId,
          volume: 8,
          label: "Pages 1â€“25",
          availability: "complete_translation",
          position: 1,
          totalSections: 1,
          printedPageStart: 3,
          printedPageEnd: 3,
          previousSectionId: null,
          nextSectionId: null,
          items: [rightsBoundFirstItem, secondItem],
        },
      ],
    ]);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const path = typeof input === "string" ? input : input.toString();
        if (path === "/api/session") {
          return { ok: false, json: async () => ({ error: "anonymous" }) };
        }
        const body = responses.get(path);
        return { ok: body !== undefined, json: async () => body };
      }),
    );

    render(<CorpusReader />);

    expect(
      (
        await screen.findByRole("button", { name: "Contents: Volume 8" })
      ).getAttribute("aria-expanded"),
    ).toBe("true");
    expect(screen.queryByText("Coverage by source volume")).toBeNull();
    expect(
      await screen.findByText("The first short translated record."),
    ).toBeTruthy();
    expect(
      await screen.findByText(/Independently authored English:/),
    ).toBeTruthy();
    expect(screen.getByText("al-isabah-rights-synthetic")).toBeTruthy();
    expect(screen.getByText("distribution:synthetic-v2")).toBeTruthy();
    expect(
      await screen.findByText(
        "Have an invitation to review or correct the text?",
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Approve this translation" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Search this book" }));
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Phrase, name, or entry number" }),
      { target: { value: "peace and blessings be upon him" } },
    );
    expect(
      screen.getByRole("button", { name: /Second short entry/ }),
    ).toBeTruthy();
  });

  it("renders source headings between records instead of inside biography prose", async () => {
    const headedItem = {
      ...firstItem,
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
    const responses = new Map<string, unknown>([
      [
        "/api/corpus/al-isabah/summary",
        {
          schemaVersion: "2.0.0",
          work: { slug: "al-isabah", titleAr: "الإصابة", titleEn: "Al-Isabah" },
          corpus: {
            id: corpusId,
            sourceRepository: "https://github.com/yaqub0r/al-isabah",
            sourceCommit: "a3b76bfc72cc9d5d8f6d7d26f249f2f32b0ef178",
            generatedAt: "2026-08-12T00:00:00.000Z",
            promotionStatus: "blocked",
          },
          counts: {
            entries: 1,
            passages: 0,
            translated: 1,
            needsAttention: 0,
            unresolvedItems: 0,
            humanReviewed: 0,
          },
          volumes: [
            {
              id: "volume-08",
              number: 8,
              label: "Volume 8",
              availability: "selected_passages",
              itemCount: 1,
              sectionCount: 1,
              firstPrintedPage: 3,
              lastPrintedPage: 3,
              description: "Working translation.",
            },
          ],
        },
      ],
      [
        "/api/corpus/al-isabah/index",
        {
          schemaVersion: "2.0.0",
          corpusId,
          items: [
            {
              id: firstItem.id,
              kind: firstItem.kind,
              sequence: firstItem.sequence,
              printedEntryNumber: firstItem.printedEntryNumber,
              volume: 8,
              printedPageStart: 3,
              printedPageEnd: 3,
              sectionId,
              titleEn: firstItem.title.en,
              titleAr: firstItem.title.ar,
              translationState: "translated",
              machineAssessment: "passed",
              humanReview: "unreviewed",
              unresolvedCount: 0,
            },
          ],
        },
      ],
      [
        "/api/corpus/al-isabah/reviews",
        { corpusId, reviewedItems: 0, items: {} },
      ],
      [
        `/api/corpus/al-isabah/sections/${sectionId}`,
        {
          schemaVersion: "2.0.0",
          corpusId,
          id: sectionId,
          volume: 8,
          label: "Pages 1–25",
          availability: "selected_passages",
          position: 1,
          totalSections: 1,
          printedPageStart: 3,
          printedPageEnd: 3,
          previousSectionId: null,
          nextSectionId: null,
          items: [headedItem],
        },
      ],
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/session") return Promise.resolve({ ok: false });
        const body = responses.get(url);
        return Promise.resolve({
          ok: body !== undefined,
          json: async () => body,
        });
      }),
    );

    render(<CorpusReader />);

    expect(
      await screen.findByRole("heading", { name: "Sections Two and Three" }),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Section Four" })).toBeTruthy();
    expect(
      screen.getByText("No entries are recorded in either section."),
    ).toBeTruthy();
    const rows = document.querySelectorAll(".source-structure-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.children[0]?.textContent).toContain(
      "Sections Two and Three",
    );
    expect(rows[0]?.children[1]?.textContent).toContain(
      "القسم الثاني والقسم الثالث",
    );
    expect(rows[1]?.children[0]?.textContent).toContain("Section Four");
    expect(rows[1]?.children[1]?.textContent).toContain("الرابع");
    expect(
      document.querySelector(".source-structure-heading + .reading-record"),
    ).toBeTruthy();
  });

  it("presents consecutive short records inside a volume reading section", async () => {
    const responses = new Map<string, unknown>([
      [
        "/api/corpus/al-isabah/summary",
        {
          schemaVersion: "2.0.0",
          work: {
            slug: "al-isabah",
            titleAr: "الإصابة في تمييز الصحابة",
            titleEn: "Al-Isabah fi Tamyiz al-Sahabah",
          },
          corpus: {
            id: corpusId,
            sourceRepository: "https://github.com/yaqub0r/al-isabah",
            sourceCommit: "a3b76bfc72cc9d5d8f6d7d26f249f2f32b0ef178",
            generatedAt: "2026-08-12T00:00:00.000Z",
            promotionStatus: "blocked",
          },
          counts: {
            entries: 2,
            passages: 0,
            translated: 1,
            needsAttention: 0,
            unresolvedItems: 0,
            humanReviewed: 0,
          },
          volumes: [
            {
              id: "volume-08",
              number: 8,
              label: "Volume 8",
              availability: "complete_translation",
              itemCount: 2,
              sectionCount: 1,
              firstPrintedPage: 3,
              lastPrintedPage: 3,
              description: "Complete working translation.",
            },
          ],
        },
      ],
      [
        "/api/session",
        {
          identity: {
            login: "reader",
            membershipStatus: "active",
          },
        },
      ],
      ["/api/corpus/al-isabah/progress", { corpusId, readItems: 0, items: {} }],
      [
        "/api/corpus/al-isabah/index",
        {
          schemaVersion: "2.0.0",
          corpusId,
          items: [firstItem, untranslatedItem].map((record) => ({
            id: record.id,
            kind: record.kind,
            sequence: record.sequence,
            printedEntryNumber: record.printedEntryNumber,
            volume: record.volume,
            printedPageStart: 3,
            printedPageEnd: 3,
            sectionId,
            titleEn: record.title.en,
            titleAr: record.title.ar,
            translationState: record.translationState,
            machineAssessment: record.machineAssessment,
            humanReview: record.humanReview,
            unresolvedCount: 0,
          })),
        },
      ],
      [
        "/api/corpus/al-isabah/reviews",
        {
          corpusId,
          reviewedItems: 1,
          items: {
            [firstItem.id]: {
              approvalCount: 1,
              currentUserApproved: false,
              latestApprovalAt: 1_765_000_000,
            },
          },
        },
      ],
      [
        `/api/corpus/al-isabah/sections/${sectionId}`,
        {
          schemaVersion: "2.0.0",
          corpusId,
          id: sectionId,
          volume: 8,
          label: "Pages 1–25",
          availability: "complete_translation",
          position: 1,
          totalSections: 1,
          printedPageStart: 3,
          printedPageEnd: 3,
          previousSectionId: null,
          nextSectionId: null,
          items: [firstItem, untranslatedItem],
        },
      ],
    ]);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const path = typeof input === "string" ? input : input.toString();
        if (path === `/api/corpus/al-isabah/progress/${firstItem.id}`) {
          return {
            ok: true,
            json: async () => ({ state: { readAt: 1_765_000_002 } }),
          };
        }
        const body = responses.get(path);
        return { ok: body !== undefined, json: async () => body };
      }),
    );

    render(<CorpusReader />);

    expect(await screen.findByRole("heading", { name: "Page 3" })).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Contents: Volume 8" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(
      await screen.findByText("The first short translated record."),
    ).toBeTruthy();
    expect(
      screen.getByText("English text is contained in the entry heading."),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "This Arabic-only record has no translation to approve. Add or correct the translation through the review workspace first.",
      ),
    ).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: "Approve this translation" }),
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
    expect(
      await screen.findByRole("button", { name: "Mark unread" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reading settings" }));
    fireEvent.click(screen.getByRole("tab", { name: "Entries" }));
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Hide translations I’ve read" }),
    );
    expect(screen.queryByText("The first short translated record.")).toBeNull();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Hide translations I’ve read" }),
    );
    expect(screen.getAllByText("Review record")).toHaveLength(2);
    expect(
      screen.getByText("Human reviewed · 1 current approval"),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Reviewed records",
      }),
    );
    expect(screen.queryByText("The first short translated record.")).toBeNull();
    expect(
      screen.getByText("English text is contained in the entry heading."),
    ).toBeTruthy();
    expect(
      screen.getAllByText("Showing 1 of 2 records in this section")[0],
    ).toBeTruthy();
    await waitFor(() =>
      expect(
        document.querySelectorAll(".reading-record.short-record"),
      ).toHaveLength(1),
    );
    expect(document.body.textContent?.toLocaleLowerCase()).not.toContain(
      "khadijah",
    );
  });
});
