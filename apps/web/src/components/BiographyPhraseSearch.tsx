import { useEffect, useRef, useState } from "react";
import { phraseExcerpt, searchTerms } from "@sabiqah/release-model";
import type { ReviewCorpusSection } from "@sabiqah/release-model";
import { biographyApi } from "../lib/biography-edition";

type Hit = {
  id: string;
  lang: "ar" | "en";
  title: string;
  volume: number;
  page: number | null;
  excerpt: NonNullable<ReturnType<typeof phraseExcerpt>>;
};
type Index = { corpusId: string; edition: string; sections: string[] };

export function BiographyPhraseSearch({
  query,
  corpusId,
  onOpen,
}: {
  query: string;
  corpusId: string;
  onOpen: (item: { id: string; volume: number; page: number | null }) => void;
}) {
  const [hits, setHits] = useState<Hit[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const work = useRef<{ index: Index; cursor: number } | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), [query]);

  async function search(continuation: boolean) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const signal = controller.signal;
    const terms = searchTerms(query);
    if (!terms.length || terms.length > 24 || query.length > 160) {
      setMessage("Enter a phrase of up to 160 characters and 24 words.");
      return;
    }
    if (!continuation) {
      work.current = null;
      setHits([]);
    }
    setBusy(true);
    setMore(false);
    setMessage("Searching published text…");
    try {
      if (!work.current) {
        const path = biographyApi("/api/corpus/al-isabah/phrase-search");
        const url = new URL(path, window.location.origin);
        url.searchParams.set("q", query.trim());
        const response = await fetch(url.pathname + url.search, { signal });
        if (response.status === 404) {
          setMessage("Phrase search is unavailable for this edition.");
          return;
        }
        if (!response.ok) throw Error("Search index unavailable");
        const index: Index = await response.json();
        if (signal.aborted) return;
        if (index.corpusId !== corpusId) throw Error("Edition changed");
        work.current = { index, cursor: 0 };
      }
      const { index, cursor } = work.current;
      const sections = index.sections.slice(cursor, cursor + 4);
      const data = await Promise.all(
        sections.map(async (id) => {
          const response = await fetch(
            "/api/corpus/al-isabah/sections/" +
              encodeURIComponent(id) +
              "?edition=" +
              encodeURIComponent(index.edition),
            { signal },
          );
          if (!response.ok) throw Error("Section unavailable");
          const section: ReviewCorpusSection = await response.json();
          if (section.corpusId !== corpusId || section.id !== id)
            throw Error("Edition changed");
          return section;
        }),
      );
      if (signal.aborted) return;
      const found: Hit[] = [];
      for (const section of data)
        for (const item of section.items) {
          for (const lang of ["ar", "en"] as const) {
            for (const segment of item.segments) {
              const excerpt = phraseExcerpt(
                lang === "ar" ? segment.arabic : segment.english,
                terms,
              );
              if (!excerpt) continue;
              found.push({
                id: item.id,
                lang,
                title: lang === "ar" ? item.title.ar : item.title.en,
                volume: item.volume,
                page:
                  item.segments
                    .flatMap((s) => s.pages)
                    .find(
                      (p) => p.volume === item.volume && p.printedPage !== null,
                    )?.printedPage ?? null,
                excerpt,
              });
              break;
            }
          }
        }
      const total = found.length + (continuation ? hits.length : 0);
      work.current.cursor += sections.length;
      const remaining = work.current.cursor < index.sections.length;
      setHits(continuation ? [...hits, ...found] : found);
      setMore(remaining);
      setMessage(
        total
          ? `${total} phrase ${total === 1 ? "match" : "matches"}`
          : remaining
            ? "No phrase matches in the sections checked so far."
            : "No phrase matches.",
      );
    } catch {
      if (!signal.aborted) {
        setMessage("Could not finish searching. Try again.");
        setMore(continuation);
      }
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  return (
    <>
      <button
        type="submit"
        disabled={busy || !query.trim()}
        onClick={(event) => {
          event.preventDefault();
          void search(false);
        }}
      >
        Search text
      </button>
      <p role="status" className="reader-help">
        {message}
      </p>
      {hits.length > 0 && (
        <ol className="reader-nav-list">
          {hits.map((hit) => (
            <li key={hit.id + hit.lang}>
              <button type="button" onClick={() => onOpen(hit)}>
                <strong
                  className="reader-search-title"
                  lang={hit.lang}
                  dir={hit.lang === "ar" ? "rtl" : "ltr"}
                >
                  {hit.title}
                </strong>
                <small>
                  Volume {hit.volume} ·{" "}
                  {hit.page === null ? "Unpaginated" : `Page ${hit.page}`} ·{" "}
                  {hit.lang === "ar" ? "Arabic" : "English"}
                </small>
                <span
                  className="reader-search-excerpt"
                  lang={hit.lang}
                  dir={hit.lang === "ar" ? "rtl" : "ltr"}
                >
                  {hit.excerpt.before}
                  <mark>{hit.excerpt.match}</mark>
                  {hit.excerpt.after}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {more && (
        <button type="button" disabled={busy} onClick={() => void search(true)}>
          Search more sections
        </button>
      )}
    </>
  );
}
