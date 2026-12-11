import { BiographyPhraseSearch } from "./BiographyPhraseSearch";
import {
  ReadingRecord,
  EnglishReadingText,
  ArabicReadingText,
  ReviewEvidence,
  SourceEvidence,
} from "./CorpusReadingRecord";
export { englishReadingBlocks } from "./CorpusReadingRecord";
import { ReaderDialog, ReaderTabs } from "./ReaderDialog";
import "../styles/reader.css";
import {
  readingSizes,
  readingPages,
  volumeTitle,
  pageLabel,
  readReaderLocation,
  windowItems,
  readerUrl,
  type ReaderLocation,
} from "../lib/reader-navigation";
import {
  biographyApi,
  biographyEdition,
  biographyReturnTo,
  biographyRoot,
} from "../lib/biography-edition";
import {
  applyReadingLocations,
  parseReviewCorpusIndex,
  parseReviewCorpusSection,
  normalizeHonorificSearch,
  type ReviewCorpusIndex,
  type ReviewCorpusItem,
  type ReviewCorpusSection,
} from "@sabiqah/release-model";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import { CorpusAccess } from "./CorpusAccess";
import { HonorificText } from "./HonorificText";
import { SelectionReporter } from "./SelectionReporter";
import { ReviewWalkthroughLink } from "./ReviewWalkthrough";
import {
  TranslationApproval,
  type TranslationReadState,
  type TranslationReadSummary,
  type TranslationReviewState,
  type TranslationReviewSummary,
} from "./TranslationApproval";

interface SessionIdentity {
  login: string;
  membershipStatus: "active" | "limited" | "suspended";
}

function locationAnchor(): string {
  const anchor = window.location.hash.slice(1);
  try {
    return decodeURIComponent(anchor);
  } catch {
    return anchor;
  }
}

export function CorpusReader({ siteKey }: { siteKey?: string }) {
  const [index, setIndex] = useState<ReviewCorpusIndex>();
  const [location, setLocation] = useState<ReaderLocation>();
  const [records, setRecords] = useState<ReviewCorpusItem[]>();
  const [partial, setPartial] = useState(false);
  const [reviewSummary, setReviewSummary] =
    useState<TranslationReviewSummary>();
  const [readSummary, setReadSummary] = useState<TranslationReadSummary>();
  const [identity, setIdentity] = useState<SessionIdentity>();
  const [session, setSession] = useState<
    "loading" | "anonymous" | "active" | "limited"
  >("loading");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [navOpen, setNavOpen] = useState(true);
  const [mobile, setMobile] = useState(false);
  const [navTab, setNavTab] = useState<"Chapters" | "Sections" | "Page">(
    "Sections",
  );
  const [settings, setSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<
    "Text" | "Reading" | "Entries"
  >("Text");
  const [chapterInfo, setChapterInfo] = useState(false);
  const [entryId, setEntryId] = useState<string>();
  const [entryTab, setEntryTab] = useState<
    "Text" | "Notes" | "Source" | "Review"
  >("Text");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [chapterQuery, setChapterQuery] = useState("");
  const [sectionQuery, setSectionQuery] = useState("");
  const [pageInput, setPageInput] = useState("");
  const [pageError, setPageError] = useState("");
  const [theme, setTheme] = useState<"paper" | "low-glare" | "dark">("paper");
  const [mode, setMode] = useState<"bilingual" | "reading">("bilingual");
  const [language, setLanguage] = useState<"en" | "ar">("en");
  const [englishSize, setEnglishSize] = useState(18);
  const [arabicSize, setArabicSize] = useState(26);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const sectionCache = useRef(new Map<string, ReviewCorpusSection>());
  const handledAnchor = useRef("");
  const anchorFrame = useRef<number | null>(null);
  const navTrigger = useRef<HTMLButtonElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const sectionHeading = useRef<HTMLHeadingElement>(null);
  const showSectionStart = useRef(false);
  const [toolbarHeight, setToolbarHeight] = useState(80);
  useEffect(() => {
    if (!index || !toolbar.current || typeof ResizeObserver === "undefined")
      return;
    const observer = new ResizeObserver(() =>
      setToolbarHeight(toolbar.current?.getBoundingClientRect().height ?? 80),
    );
    observer.observe(toolbar.current);
    return () => observer.disconnect();
  }, [index]);
  const scrollToRequestedAnchor = useCallback(
    (candidate: HTMLElement | null = null) => {
      const anchor = locationAnchor();
      if (!anchor || handledAnchor.current === anchor) return;
      const target =
        candidate?.id === anchor ? candidate : document.getElementById(anchor);
      if (!target) return;
      if (anchorFrame.current !== null)
        cancelAnimationFrame(anchorFrame.current);
      anchorFrame.current = requestAnimationFrame(() => {
        if (locationAnchor() !== anchor || !target.isConnected) return;
        target.scrollIntoView({ block: "start" });
        handledAnchor.current = anchor;
      });
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    const indexRequest = fetch(biographyApi("/api/corpus/al-isabah/index"), {
      credentials: "same-origin",
    }).then(async (response) => {
      if (!response.ok)
        throw Error("The table of contents could not be loaded.");
      return parseReviewCorpusIndex(await response.json());
    });
    const locationsRequest = biographyEdition()
      ? fetch(biographyApi("/api/corpus/al-isabah/reading-locations")).then(
          async (response) => {
            if (response.status === 404) return null;
            if (!response.ok)
              throw Error("The reading locations could not be loaded.");
            return response.json() as Promise<
              Parameters<typeof applyReadingLocations>[1]
            >;
          },
        )
      : Promise.resolve(null);
    Promise.all([indexRequest, locationsRequest])
      .then(([index, locations]) =>
        locations ? applyReadingLocations(index, locations) : index,
      )
      .then((next) => {
        if (alive) {
          setIndex(next);
          setLocation(readReaderLocation(next, new URL(window.location.href)));
        }
      })
      .catch((caught) => {
        if (alive) setError(caught.message);
      });
    fetch("/api/session", { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) throw Error("anonymous");
        return (await response.json()) as { identity: SessionIdentity };
      })
      .then(({ identity: next }) => {
        if (alive) {
          setIdentity(next);
          setSession(next.membershipStatus === "active" ? "active" : "limited");
        }
      })
      .catch(() => {
        if (alive) setSession("anonymous");
      });
    const media = window.matchMedia?.("(max-width: 600px)");
    const resize = () => {
      setMobile(media?.matches ?? false);
    };
    resize();
    if (media?.matches) setNavOpen(false);
    media?.addEventListener("change", resize);
    try {
      const stored = JSON.parse(
        localStorage.getItem("sabiqah-reader-text-v1") ?? "{}",
      );
      if (stored.theme === "low-glare" || stored.theme === "dark")
        setTheme(stored.theme);
      if (stored.mode === "reading") setMode("reading");
      if (stored.language === "ar") setLanguage("ar");
      if (
        Number.isInteger(stored.english) &&
        stored.english >= 16 &&
        stored.english <= 32
      )
        setEnglishSize(stored.english);
      if (
        Number.isInteger(stored.arabic) &&
        stored.arabic >= 22 &&
        stored.arabic <= 40
      )
        setArabicSize(stored.arabic);
    } catch {
      /* Reading remains available when storage is blocked. */
    }
    setPreferencesLoaded(true);
    return () => {
      alive = false;
      media?.removeEventListener("change", resize);
      if (anchorFrame.current !== null)
        cancelAnimationFrame(anchorFrame.current);
    };
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    try {
      localStorage.setItem(
        "sabiqah-reader-text-v1",
        JSON.stringify({
          theme,
          mode,
          language,
          english: englishSize,
          arabic: arabicSize,
        }),
      );
    } catch {
      /* Optional preference storage. */
    }
  }, [theme, mode, language, englishSize, arabicSize, preferencesLoaded]);

  useEffect(() => {
    let alive = true;
    fetch(biographyApi("/api/corpus/al-isabah/reviews"), {
      credentials: "same-origin",
    })
      .then(async (response) => {
        if (!response.ok)
          throw Error(
            "Human review state could not be loaded. Review filters are unavailable.",
          );
        return (await response.json()) as TranslationReviewSummary;
      })
      .then((value) => {
        if (alive) setReviewSummary(value);
      })
      .catch((caught) => {
        if (alive) setError(caught.message);
      });
    if (session === "active" || session === "limited") {
      fetch(biographyApi("/api/corpus/al-isabah/progress"), {
        credentials: "same-origin",
      })
        .then(async (response) => {
          if (!response.ok)
            throw Error("Reading progress could not be loaded.");
          return (await response.json()) as TranslationReadSummary;
        })
        .then((value) => {
          if (alive) setReadSummary(value);
        })
        .catch((caught) => {
          if (alive) setError(caught.message);
        });
    }
    return () => {
      alive = false;
    };
  }, [session]);

  useEffect(() => {
    if (!index) return;
    const restore = () => {
      handledAnchor.current = "";
      setLocation(readReaderLocation(index, new URL(window.location.href)));
      scrollToRequestedAnchor();
    };
    window.addEventListener("popstate", restore);
    window.addEventListener("hashchange", restore);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("hashchange", restore);
    };
  }, [index, scrollToRequestedAnchor]);

  const selectedItems = useMemo(
    () => (index && location ? windowItems(index, location) : []),
    [index, location],
  );
  const sectionIds = [
    ...new Set(selectedItems.map((item) => item.sectionId)),
  ].join("|");
  useEffect(() => {
    if (!index || !location) return;
    let alive = true;
    setRecords(undefined);
    setLoadError("");
    const ids = sectionIds ? sectionIds.split("|") : [];
    Promise.all(
      ids.map(async (id) => {
        const cached = sectionCache.current.get(id);
        if (cached) return cached;
        const response = await fetch(
          biographyApi(
            `/api/corpus/al-isabah/sections/${encodeURIComponent(id)}`,
          ),
          { credentials: "same-origin" },
        );
        if (!response.ok)
          throw Error(
            "This reading section is not available. Your place has been kept.",
          );
        const section = parseReviewCorpusSection(await response.json());
        if (section.corpusId !== index.corpusId || section.id !== id)
          throw Error(
            "The edition changed while loading. Reload to open a consistent edition.",
          );
        sectionCache.current.set(id, section);
        if (sectionCache.current.size > 8)
          sectionCache.current.delete(
            sectionCache.current.keys().next().value!,
          );
        return section;
      }),
    )
      .then((sections) => {
        if (!alive) return;
        const byId = new Map(
          sections
            .flatMap((section) => section.items)
            .map((item) => [item.id, item]),
        );
        setPartial(
          sections.some(
            (section) => section.availability !== "complete_translation",
          ),
        );
        const result = selectedItems.map((item) => byId.get(item.id));
        if (result.some((item) => !item))
          throw Error(
            "Some records are missing from this edition. Your place has been kept.",
          );
        setRecords(result as ReviewCorpusItem[]);
      })
      .catch((caught) => {
        if (alive) setLoadError(caught.message);
      });
    return () => {
      alive = false;
    };
  }, [
    index,
    location?.volume,
    location?.page,
    location?.size,
    sectionIds,
    retry,
  ]);

  useEffect(() => {
    if (index && location)
      window.history.replaceState(
        null,
        "",
        readerUrl(index, location, new URL(window.location.href)),
      );
  }, [index, location]);
  useEffect(() => {
    scrollToRequestedAnchor();
  }, [records, scrollToRequestedAnchor]);
  useEffect(() => {
    if (!showSectionStart.current) return;
    // Wait for the mobile Contents dialog to unlock scrolling and restore focus.
    const frame = requestAnimationFrame(() => {
      showSectionStart.current = false;
      sectionHeading.current?.focus({ preventScroll: true });
      sectionHeading.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [location]);

  function navigate(next: ReaderLocation, anchor = "", push = true) {
    if (!index) return;
    showSectionStart.current =
      !anchor &&
      (next.volume !== location?.volume ||
        next.page !== location?.page ||
        next.size !== location?.size);
    handledAnchor.current = "";
    window.history[push ? "pushState" : "replaceState"](
      null,
      "",
      readerUrl(index, next, new URL(window.location.href), anchor),
    );
    setLocation(next);
    if (mobile) setNavOpen(false);
  }
  function goPage(page: number | null, volume = location!.volume) {
    navigate({ ...location!, page, volume });
    setPageError("");
  }
  function openEntry(id: string) {
    setEntryId(id);
    setEntryTab("Text");
  }
  function updateReviewState(itemId: string, state: TranslationReviewState) {
    setReviewSummary((current) => ({
      corpusId: current?.corpusId ?? index!.corpusId,
      reviewedItems:
        (current?.reviewedItems ?? 0) +
        (state.approvalCount > 0 ? 1 : 0) -
        ((current?.items[itemId]?.approvalCount ?? 0) > 0 ? 1 : 0),
      items: { ...current?.items, [itemId]: state },
    }));
  }
  function updateReadState(itemId: string, state: TranslationReadState | null) {
    setReadSummary((current) => {
      const items = { ...current?.items };
      if (state) items[itemId] = state;
      else delete items[itemId];
      return {
        corpusId: current?.corpusId ?? index!.corpusId,
        readItems: Object.keys(items).length,
        items,
      };
    });
  }
  const reviewReady =
    reviewSummary?.corpusId === index?.corpusId && reviewSummary !== undefined;
  const readReady =
    readSummary?.corpusId === index?.corpusId && readSummary !== undefined;
  const reviewed = (item: ReviewCorpusItem) =>
    item.humanReview === "reviewed" ||
    item.humanReview === "verified" ||
    (reviewReady && (reviewSummary?.items[item.id]?.approvalCount ?? 0) > 0);
  const visibleItems =
    records?.filter(
      (item) =>
        (!reviewReady ||
          location?.review === "all" ||
          (location?.review === "reviewed"
            ? reviewed(item)
            : !reviewed(item))) &&
        (!readReady || !location?.unread || !readSummary?.items[item.id]),
    ) ?? [];
  const searchResults = useMemo(() => {
    const normalized = normalizeHonorificSearch(query.trim());
    if (!normalized || !index) return [];
    return index.items
      .filter(
        (item) =>
          (
            item.searchText ??
            normalizeHonorificSearch(`${item.titleEn} ${item.titleAr}`)
          ).includes(normalized) ||
          String(item.printedEntryNumber ?? "").includes(normalized),
      )
      .slice(0, 50);
  }, [index, query]);

  if (!index || !location)
    return (
      <div data-reader-theme={theme}>
        {error ? (
          <p className="issue-banner" role="alert">
            {error}
          </p>
        ) : (
          <p role="status">Opening the table of contents…</p>
        )}
      </div>
    );
  const pages = readingPages(index);
  const volumes = [...new Set(pages.map((page) => page.volume))];
  const volumePages = pages.filter((page) => page.volume === location.volume);
  const maxPage = volumePages.reduce(
    (max, page) => Math.max(max, page.page ?? 0),
    0,
  );
  const end =
    location.page === null
      ? null
      : Math.min(maxPage, location.page + location.size - 1);
  const title = volumeTitle(index, location.volume);
  const volumeInfo = index.volumes?.find((v) => v.volume === location.volume);
  const windows = [
    ...new Set(
      volumePages.map((page) =>
        page.page === null
          ? null
          : page.page === 0
            ? 0
            : Math.floor((page.page - 1) / location.size) * location.size + 1,
      ),
    ),
  ];
  const earlierPage = [...volumePages]
    .reverse()
    .find(
      (p) =>
        p.page !== null && location.page !== null && p.page < location.page,
    )?.page;
  const laterPage = volumePages.find(
    (p) => p.page !== null && end !== null && p.page > end,
  )?.page;
  const previous =
    location.page === null
      ? windows.filter((p) => p !== null).at(-1)
      : earlierPage == null
        ? undefined
        : Math.max(
            volumePages.some((p) => p.page === 0) ? 0 : 1,
            Math.min(
              location.page - location.size,
              Math.floor((earlierPage - 1) / location.size) * location.size + 1,
            ),
          );
  const next =
    location.page === null
      ? undefined
      : laterPage == null
        ? volumePages.some((p) => p.page === null)
          ? null
          : undefined
        : Math.max(
            end! + 1,
            Math.floor((laterPage - 1) / location.size) * location.size + 1,
          );
  const detailPosition =
    records?.findIndex((item) => item.id === entryId) ?? -1;
  const detail = records?.[detailPosition];
  const readingProps = (item: ReviewCorpusItem) => ({
    item,
    reviewState: reviewReady ? reviewSummary?.items[item.id] : undefined,
    onReviewStateChange: (state: TranslationReviewState) =>
      updateReviewState(item.id, state),
    reviewStateLoaded: reviewReady,
    canReview: session === "active",
    readState: readReady ? readSummary?.items[item.id] : undefined,
    onReadStateChange: (state: TranslationReadState | null) =>
      updateReadState(item.id, state),
    readStateLoaded: readReady,
    canTrackReading: session === "active" || session === "limited",
    anchorRef: scrollToRequestedAnchor,
  });
  const closeNavigation = () => {
    setNavOpen(false);
    navTrigger.current?.focus({ preventScroll: true });
  };
  function openSearchResult(id: string, volume: number, page: number | null) {
    setSearchOpen(false);
    navigate({ ...location!, volume, page, review: "all", unread: false }, id);
  }

  const navigation = (
    <>
      <ReaderTabs
        label="Find your place"
        values={["Chapters", "Sections", "Page"] as const}
        selected={navTab}
        onChange={setNavTab}
        prefix="reader-nav"
      />
      <div
        id="reader-nav-panel"
        role="tabpanel"
        aria-labelledby={`reader-nav-${navTab}`}
      >
        {navTab === "Chapters" && (
          <>
            <label>
              Find a chapter
              <input
                type="search"
                value={chapterQuery}
                onChange={(e) => setChapterQuery(e.target.value)}
                placeholder="Chapter or volume name"
              />
            </label>
            <ol className="reader-nav-list">
              {volumes
                .filter((v) =>
                  volumeTitle(index, v)
                    .toLocaleLowerCase()
                    .includes(chapterQuery.toLocaleLowerCase()),
                )
                .map((volume) => (
                  <li key={volume}>
                    <button
                      type="button"
                      aria-current={
                        volume === location.volume ? "true" : undefined
                      }
                      onClick={() => {
                        navigate({
                          ...location,
                          volume,
                          page: pages.find((p) => p.volume === volume)!.page,
                        });
                        setNavTab("Sections");
                        if (mobile) setNavOpen(true);
                      }}
                    >
                      <span>{volumeTitle(index, volume)}</span>
                      <small>
                        {index.items
                          .filter((item) => item.volume === volume)
                          .length.toLocaleString()}{" "}
                        records
                      </small>
                    </button>
                  </li>
                ))}
            </ol>
          </>
        )}
        {navTab === "Sections" && (
          <>
            <button
              type="button"
              className="reader-text-button"
              onClick={() => setNavTab("Chapters")}
            >
              ‹ All chapters
            </button>
            <h3>{title}</h3>
            <label className="visually-hidden" htmlFor="reader-section-search">
              Find a reading section
            </label>
            <input
              id="reader-section-search"
              type="search"
              value={sectionQuery}
              onChange={(e) => setSectionQuery(e.target.value)}
              placeholder="Find a page or section"
            />
            <h4>Reading sections</h4>
            <ol className="reader-nav-list">
              {windows
                .filter((start) =>
                  pageLabel(
                    start,
                    start === null
                      ? null
                      : Math.min(maxPage, start + location.size - 1),
                  )
                    .toLowerCase()
                    .includes(sectionQuery.toLowerCase()),
                )
                .map((start) => {
                  const label = pageLabel(
                    start,
                    start === null
                      ? null
                      : Math.min(maxPage, start + location.size - 1),
                  );
                  const count = windowItems(index, {
                    ...location,
                    page: start,
                  }).length;
                  return (
                    <li key={start ?? "unpaginated"}>
                      <button
                        type="button"
                        aria-current={
                          location.page === start ||
                          (start !== null &&
                            location.page !== null &&
                            location.page >= start &&
                            location.page < start + location.size)
                            ? "true"
                            : undefined
                        }
                        onClick={() => goPage(start)}
                      >
                        <span>{label}</span>
                        <small>{count.toLocaleString()} records</small>
                      </button>
                    </li>
                  );
                })}
            </ol>
          </>
        )}
        {navTab === "Page" && (
          <>
            <h3>{title}</h3>
            <form
              className="reader-page-jump"
              onSubmit={(event) => {
                event.preventDefault();
                const value = Number(pageInput);
                if (
                  !pageInput.trim() ||
                  !Number.isInteger(value) ||
                  value < 0 ||
                  value > maxPage
                ) {
                  setPageError(`Enter a page from 0 to ${maxPage}.`);
                  return;
                }
                goPage(value);
              }}
            >
              <label htmlFor="reader-page-number">Go to page</label>
              <div>
                <input
                  id="reader-page-number"
                  inputMode="numeric"
                  type="number"
                  min="0"
                  max={maxPage}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                />
                <button type="submit">Go</button>
              </div>
            </form>
            {pageError && <p role="alert">{pageError}</p>}
            <p className="reader-help">Pages with available records</p>
            <div className="reader-page-grid">
              {volumePages.map((page) => (
                <button
                  type="button"
                  key={page.page ?? "unpaginated"}
                  aria-current={
                    page.page === location.page ? "page" : undefined
                  }
                  aria-label={pageLabel(page.page)}
                  onClick={() => goPage(page.page)}
                >
                  {page.page ?? "Unpaginated"}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );

  return (
    <div
      className="reader-experience"
      data-reader-theme={theme}
      style={
        {
          "--reader-english": `${englishSize / 16}rem`,
          "--reader-arabic": `${arabicSize / 16}rem`,
          "--reader-toolbar-height": `${toolbarHeight}px`,
        } as CSSProperties
      }
    >
      {error && (
        <p className="issue-banner" role="alert">
          {error}
        </p>
      )}
      <div ref={toolbar} className="reader-toolbar" id="reader-position">
        <button
          ref={navTrigger}
          className="reader-current"
          type="button"
          aria-label={`Contents: ${title}`}
          aria-expanded={navOpen}
          aria-controls="reader-contents"
          onClick={() => setNavOpen(!navOpen)}
        >
          <span>{title}</span>
          <span aria-hidden="true">{navOpen ? "‹" : "›"}</span>
        </button>
        <div className="reader-layout-actions">
          <div
            className="reader-modes"
            role="group"
            aria-label="Reading layout"
          >
            <button
              type="button"
              aria-pressed={mode === "bilingual"}
              onClick={() => setMode("bilingual")}
            >
              Bilingual
            </button>
            <button
              type="button"
              aria-pressed={mode === "reading"}
              onClick={() => setMode("reading")}
            >
              Reading
            </button>
          </div>
          <button
            type="button"
            className="reader-book-search"
            aria-label="Search this book"
            aria-haspopup="dialog"
            onClick={() => setSearchOpen(true)}
          >
            Search
          </button>
        </div>
        <button
          type="button"
          className="reader-icon"
          aria-label="Reading settings"
          onClick={() => setSettings(true)}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <path d="m9 3-1 3-3 1-2 3 2 2-1 3 2 3 3-1 2 3h3l1-3 3-1 2-3-2-2 1-3-2-3-3 1-2-3Z" />
            <circle cx="11.5" cy="11.5" r="3" />
          </svg>
        </button>
      </div>
      <section
        className={`book-reader reader-layout${navOpen && !mobile ? " nav-open" : ""}`}
        aria-label="Al-Isabah working translation"
      >
        {!mobile && (
          <div
            className="reader-nav-column"
            inert={!navOpen}
            aria-hidden={!navOpen}
          >
            <aside
              className="reader-contents"
              id="reader-contents"
              aria-label="Book contents"
            >
              <header>
                <h2>Contents</h2>
                <button
                  type="button"
                  className="reader-icon"
                  aria-label="Close contents"
                  onClick={closeNavigation}
                >
                  ×
                </button>
              </header>
              {navigation}
            </aside>
          </div>
        )}
        <div
          className={`reading-page reader-${mode} reader-language-${language}`}
        >
          <header className="reading-section-header">
            <h2 ref={sectionHeading} tabIndex={-1}>
              {pageLabel(location.page, end)}
            </h2>
            <div className="reader-section-actions">
              <button
                type="button"
                className="reader-text-button"
                onClick={() => {
                  setNavTab("Page");
                  setNavOpen(true);
                }}
              >
                Go to page
              </button>
              <button
                type="button"
                className="reader-text-button"
                onClick={() => setChapterInfo(true)}
              >
                Chapter info
              </button>
            </div>
            {partial && (
              <p className="issue-banner">
                Selected translated passages; intervening text is not yet
                available.
              </p>
            )}
            {mode === "reading" && (
              <div
                className="reader-modes"
                role="group"
                aria-label="Reading language"
              >
                <button
                  type="button"
                  aria-pressed={language === "en"}
                  onClick={() => setLanguage("en")}
                >
                  English
                </button>
                <button
                  type="button"
                  aria-pressed={language === "ar"}
                  onClick={() => setLanguage("ar")}
                >
                  العربية
                </button>
              </div>
            )}
          </header>
          <div className="reader-section-status" role="status">
            {records
              ? visibleItems.length !== records.length &&
                `Showing ${visibleItems.length.toLocaleString()} of ${records.length.toLocaleString()} records in this section`
              : loadError
                ? "Section unavailable"
                : "Opening reading section…"}
          </div>
          {loadError && (
            <p className="issue-banner" role="alert">
              {loadError}{" "}
              <button type="button" onClick={() => setRetry((n) => n + 1)}>
                Try again
              </button>
            </p>
          )}
          <div className="reading-flow" aria-busy={!records && !loadError}>
            {visibleItems.map((item) => (
              <ReadingRecord
                {...readingProps(item)}
                key={item.id}
                quiet={mode === "reading"}
                onOpen={() => openEntry(item.id)}
                reviewed={reviewed(item)}
              />
            ))}
            {records && visibleItems.length === 0 && (
              <div className="empty-reading-state">
                <p>
                  {records.length
                    ? "No records match these preferences."
                    : "No records begin on these pages in this edition."}
                </p>
                {records.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        { ...location, review: "all", unread: false },
                        window.location.hash,
                        false,
                      )
                    }
                  >
                    Show all records
                  </button>
                )}
              </div>
            )}
          </div>
          {session === "active" && (
            <SelectionReporter corpusId={index.corpusId} />
          )}
          <nav className="section-pagination" aria-label="Reading sections">
            <button
              className="button secondary"
              type="button"
              disabled={previous === undefined}
              onClick={() => previous !== undefined && goPage(previous)}
            >
              Previous section
            </button>
            <span>{pageLabel(location.page, end)}</span>
            <button
              className="button secondary"
              type="button"
              disabled={next === undefined}
              onClick={() => next !== undefined && goPage(next)}
            >
              Next section
            </button>
          </nav>
          <div className="reader-member-tools">
            {session === "active" && <ReviewWalkthroughLink />}
            {session === "anonymous" && (
              <details className="reviewer-invitation">
                <summary>
                  Have an invitation to review or correct the text?
                </summary>
                <CorpusAccess
                  siteKey={siteKey}
                  returnTo={biographyReturnTo("/works/al-isabah/")}
                />
              </details>
            )}
            {session === "limited" && (
              <p>
                @{identity?.login} can read this working edition. Review and
                correction access is currently limited.
              </p>
            )}
          </div>
        </div>
      </section>
      {mobile && navOpen && (
        <ReaderDialog title="Contents" onClose={closeNavigation} drawer="left">
          <div id="reader-contents">{navigation}</div>
        </ReaderDialog>
      )}
      {searchOpen && (
        <ReaderDialog
          title="Search this book"
          onClose={() => setSearchOpen(false)}
          drawer="right"
        >
          <form onSubmit={(event) => event.preventDefault()}>
            <label>
              Phrase, name, or entry number
              <input
                type="search"
                dir="auto"
                value={query}
                maxLength={160}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <BiographyPhraseSearch
              key={query}
              query={query}
              corpusId={index.corpusId}
              onOpen={(hit) => {
                const item = index.items.find((row) => row.id === hit.id);
                openSearchResult(
                  hit.id,
                  item?.volume ?? hit.volume,
                  item ? item.printedPageStart : hit.page,
                );
              }}
            />
          </form>
          {searchResults.length > 0 && (
            <>
              <h3>
                {searchResults.length === 50
                  ? "First 50 entry matches"
                  : "Entry matches"}
              </h3>
              <ol className="reader-nav-list">
                {searchResults.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() =>
                        openSearchResult(
                          item.id,
                          item.volume,
                          item.printedPageStart,
                        )
                      }
                    >
                      <span>{item.titleEn}</span>
                      <small>
                        {volumeTitle(index, item.volume)} ·{" "}
                        {pageLabel(item.printedPageStart)}
                      </small>
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}
        </ReaderDialog>
      )}
      {settings && (
        <ReaderDialog
          title="Reading settings"
          onClose={() => setSettings(false)}
          drawer="right"
        >
          <ReaderTabs
            label="Reading preferences"
            values={["Text", "Reading", "Entries"] as const}
            selected={settingsTab}
            onChange={setSettingsTab}
            prefix="reader-settings"
          />
          <div
            id="reader-settings-panel"
            role="tabpanel"
            aria-labelledby={`reader-settings-${settingsTab}`}
          >
            {settingsTab === "Text" && (
              <>
                <fieldset className="reader-theme-options">
                  <legend>Theme</legend>
                  <div>
                    {(
                      [
                        ["paper", "Paper"],
                        ["low-glare", "Low glare"],
                        ["dark", "Dark"],
                      ] as const
                    ).map(([value, label]) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="reader-theme"
                          checked={theme === value}
                          onChange={() => setTheme(value)}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="reader-text-preview">
                  <p>Read at a comfortable pace.</p>
                  <p lang="ar" dir="rtl">
                    اقرأ بالوتيرة التي تناسبك.
                  </p>
                  <small>Text size preview</small>
                </div>
                <label>
                  English text size <output>{englishSize}px</output>
                  <input
                    aria-label="English text size"
                    type="range"
                    min="16"
                    max="32"
                    step="1"
                    value={englishSize}
                    onChange={(e) => setEnglishSize(Number(e.target.value))}
                  />
                </label>
                <label>
                  Arabic text size <output>{arabicSize}px</output>
                  <input
                    aria-label="Arabic text size"
                    type="range"
                    min="22"
                    max="40"
                    step="1"
                    value={arabicSize}
                    onChange={(e) => setArabicSize(Number(e.target.value))}
                  />
                </label>
                <button
                  type="button"
                  className="reader-text-button"
                  onClick={() => {
                    setEnglishSize(18);
                    setArabicSize(26);
                  }}
                >
                  Reset text sizes
                </button>
              </>
            )}
            {settingsTab === "Reading" && (
              <>
                <h3>Pages at a time</h3>
                <p>
                  Your current starting page stays in place when you change
                  this.
                </p>
                <div
                  className="reader-size-choices"
                  role="group"
                  aria-label="Pages at a time"
                >
                  {readingSizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      aria-pressed={location.size === size}
                      onClick={() =>
                        navigate(
                          { ...location, size },
                          window.location.hash,
                          false,
                        )
                      }
                    >
                      {size}
                    </button>
                  ))}
                </div>
                <p className="reader-help">
                  A record stays complete even when it continues onto another
                  page. These are source-page references, not scanned page
                  images.
                </p>
              </>
            )}
            {settingsTab === "Entries" && (
              <>
                <h3>Show records</h3>
                <p>
                  A reading section can contain both reviewed and unreviewed
                  records. These choices apply to each record.
                </p>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={location.review !== "unreviewed"}
                    disabled={!reviewReady || location.review === "reviewed"}
                    onChange={(e) =>
                      navigate(
                        {
                          ...location,
                          review: e.target.checked ? "all" : "unreviewed",
                        },
                        window.location.hash,
                        false,
                      )
                    }
                  />
                  Reviewed records
                </label>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={location.review !== "reviewed"}
                    disabled={!reviewReady || location.review === "unreviewed"}
                    onChange={(e) =>
                      navigate(
                        {
                          ...location,
                          review: e.target.checked ? "all" : "reviewed",
                        },
                        window.location.hash,
                        false,
                      )
                    }
                  />
                  Unreviewed records
                </label>
                <p className="reader-help">
                  At least one review state stays visible. Human review is
                  ongoing; an approval does not make the text final.
                </p>
                {!reviewReady && (
                  <p role="status">
                    Review preferences will be available when review state
                    loads.
                  </p>
                )}
                {(session === "active" || session === "limited") && (
                  <label className="choice">
                    <input
                      type="checkbox"
                      checked={location.unread}
                      disabled={!readReady}
                      onChange={(e) =>
                        navigate(
                          { ...location, unread: e.target.checked },
                          window.location.hash,
                          false,
                        )
                      }
                    />
                    Hide translations I’ve read
                  </label>
                )}
                <p role="status">
                  Showing {visibleItems.length} of {records?.length ?? 0}{" "}
                  records in this section
                </p>
              </>
            )}
          </div>
          <button
            type="button"
            className="reader-done"
            onClick={() => setSettings(false)}
          >
            Done
          </button>
        </ReaderDialog>
      )}
      {chapterInfo && (
        <ReaderDialog
          title="Chapter info"
          onClose={() => setChapterInfo(false)}
        >
          <p className="eyebrow">Al-Isabah · Working translation</p>
          <h3>{title}</h3>
          {volumeInfo?.description && <p>{volumeInfo.description}</p>}
          <p>
            Reading sections contain records beginning on the indicated source
            pages. Page references are not scan-verified.
          </p>
          <p>
            {index.items
              .filter((item) => item.volume === location.volume)
              .length.toLocaleString()}{" "}
            records ·{" "}
            {volumePages
              .filter((p) => p.page !== null)
              .length.toLocaleString()}{" "}
            source pages with records
          </p>
          <p>
            Source headings, uncertainties and review evidence remain attached
            to their records. Human scholarly review is ongoing.
          </p>
          <p>
            <a href={biographyRoot() + "about/"}>
              About this edition, sources, rights and limitations
            </a>
          </p>
          <button
            type="button"
            onClick={() => {
              setChapterInfo(false);
              setNavTab("Sections");
              setNavOpen(true);
            }}
          >
            Explore reading sections
          </button>
        </ReaderDialog>
      )}
      {detail && (
        <ReaderDialog
          title="Entry details"
          onClose={() => setEntryId(undefined)}
        >
          <p className="reader-help">Al-Isabah · {title}</p>
          <h3>
            <HonorificText text={detail.title.en} language="en" />
          </h3>
          <p className="arabic" lang="ar" dir="rtl">
            <HonorificText text={detail.title.ar} language="ar" />
          </p>
          <nav
            className="reader-detail-navigation"
            aria-label="Entries in this reading section"
          >
            <button
              type="button"
              className="button secondary"
              disabled={detailPosition <= 0}
              onClick={() => setEntryId(records![detailPosition - 1]!.id)}
            >
              Previous entry
            </button>
            <span>
              {detailPosition + 1} of {records!.length}
            </span>
            <button
              type="button"
              className="button secondary"
              disabled={detailPosition >= records!.length - 1}
              onClick={() => setEntryId(records![detailPosition + 1]!.id)}
            >
              Next entry
            </button>
          </nav>
          <ReaderTabs
            label="Entry information"
            values={["Text", "Notes", "Source", "Review"] as const}
            selected={entryTab}
            onChange={setEntryTab}
            prefix="reader-entry"
          />
          <div
            id="reader-entry-panel"
            role="tabpanel"
            aria-labelledby={`reader-entry-${entryTab}`}
          >
            {entryTab === "Text" &&
              detail.segments.map((segment) => (
                <div className="reading-bilingual" key={segment.id}>
                  <div lang="en" dir="ltr">
                    <EnglishReadingText text={segment.english} />
                  </div>
                  <div lang="ar" dir="rtl">
                    <ArabicReadingText text={segment.arabic} />
                  </div>
                </div>
              ))}
            {entryTab === "Notes" && (
              <>
                {detail.relationship && <p>{detail.relationship}</p>}
                {detail.rationale && <p>{detail.rationale}</p>}
                {detail.unresolved.map((note, i) => (
                  <section key={i}>
                    <h4>{note.category.replaceAll("_", " ")}</h4>
                    {note.arabicSpan && (
                      <p lang="ar" dir="rtl">
                        {note.arabicSpan}
                      </p>
                    )}
                    <p>{note.explanation}</p>
                  </section>
                ))}
                {detail.decisions?.map((decision) => (
                  <section key={decision.issue}>
                    <h4>{decision.issue}</h4>
                    <p>{decision.resolution}</p>
                    <small>{decision.basis}</small>
                  </section>
                ))}
                {!detail.relationship &&
                  !detail.rationale &&
                  !detail.unresolved.length &&
                  !detail.decisions?.length && (
                    <p>No editorial notes are supplied for this record.</p>
                  )}
              </>
            )}
            {entryTab === "Source" && <SourceEvidence item={detail} />}
            {entryTab === "Review" && (
              <>
                <p>
                  {reviewed(detail)
                    ? "Human-reviewed record. Review remains ongoing."
                    : "Awaiting human review."}
                </p>
                <p>
                  Upstream review state:{" "}
                  {detail.humanReview.replaceAll("_", " ")}
                </p>
                {(session === "active" || session === "limited") &&
                  detail.translationState === "translated" && (
                    <TranslationApproval
                      itemId={detail.id}
                      state={reviewSummary?.items[detail.id]}
                      onChange={(state) => updateReviewState(detail.id, state)}
                      ready={reviewReady}
                      canApprove={session === "active"}
                      readState={readSummary?.items[detail.id]}
                      onReadChange={(state) =>
                        updateReadState(detail.id, state)
                      }
                      readStateReady={readReady}
                    />
                  )}
                <ReviewEvidence item={detail} expanded />
              </>
            )}
          </div>
        </ReaderDialog>
      )}
    </div>
  );
}
