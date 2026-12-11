import { Fragment } from "react";
import { pagesByVolume, type ReviewCorpusItem } from "@sabiqah/release-model";
import { biographyEdition, biographyRoot } from "../lib/biography-edition";
import { HonorificText } from "./HonorificText";
import {
  TranslationApproval,
  type TranslationReadState,
  type TranslationReviewState,
} from "./TranslationApproval";
interface EnglishReadingBlock {
  kind: "prose" | "poetry";
  paragraphs: string[];
  meter?: string;
  continuation?: string;
}

const METER_LABEL =
  /^Meter:\s*(al-[\p{L}\p{M}-]+)(?:\s+(And the remaining verses\.))?$/iu;

export function englishReadingBlocks(text: string): EnglishReadingBlock[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const poetryByStart = new Map<
    number,
    { end: number; meter: string; continuation?: string }
  >();

  for (let meterIndex = 0; meterIndex < paragraphs.length; meterIndex += 1) {
    const meter = paragraphs[meterIndex]?.match(METER_LABEL);
    if (!meter || meterIndex === 0) continue;
    let start = meterIndex - 1;
    while (
      start > 0 &&
      meterIndex - start < 12 &&
      !paragraphs[start - 1]?.endsWith(":") &&
      !paragraphs[start - 1]?.match(METER_LABEL)
    ) {
      start -= 1;
    }
    poetryByStart.set(start, {
      end: meterIndex,
      meter: meter[1]!,
      continuation: meter[2],
    });
  }

  const blocks: EnglishReadingBlock[] = [];
  for (let index = 0; index < paragraphs.length; index += 1) {
    const poetry = poetryByStart.get(index);
    if (poetry) {
      blocks.push({
        kind: "poetry",
        paragraphs: paragraphs.slice(index, poetry.end),
        meter: poetry.meter,
        continuation: poetry.continuation,
      });
      index = poetry.end;
      continue;
    }
    blocks.push({ kind: "prose", paragraphs: [paragraphs[index]!] });
  }
  return blocks;
}

export function EnglishReadingText({ text }: { text: string }) {
  return englishReadingBlocks(text).map((block, index) =>
    block.kind === "poetry" ? (
      <figure className="poetry-block" key={`poetry-${index}`}>
        <blockquote aria-label="Poetry">
          {block.paragraphs.map((paragraph, paragraphIndex) => (
            <p key={paragraphIndex}>
              <HonorificText text={paragraph} language="en" />
            </p>
          ))}
        </blockquote>
        <figcaption>Meter: {block.meter}</figcaption>
        {block.continuation && <p>{block.continuation}</p>}
      </figure>
    ) : (
      <p className="corpus-text" key={`prose-${index}`}>
        <HonorificText text={block.paragraphs[0]!} language="en" />
      </p>
    ),
  );
}

export function ArabicReadingText({ text }: { text: string }) {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph, index) => {
      const lines = paragraph.split("\n").map((line) => line.trim());
      if (lines.length === 1) {
        return (
          <p className="arabic corpus-text" key={index}>
            <HonorificText text={paragraph} language="ar" />
          </p>
        );
      }
      return (
        <Fragment key={index}>
          <p className="arabic corpus-text">
            <HonorificText text={lines[0]!} language="ar" />
          </p>
          <div className="arabic arabic-poetry" aria-label="Poetry">
            {lines.slice(1).map((line, lineIndex) => (
              <p key={lineIndex}>
                <HonorificText text={line} language="ar" />
              </p>
            ))}
          </div>
        </Fragment>
      );
    });
}

export function ReviewEvidence({
  item,
  expanded = false,
}: {
  item: ReviewCorpusItem;
  expanded?: boolean;
}) {
  return (
    <details className="record-evidence" open={expanded || undefined}>
      <summary>
        Review record
        {item.unresolved.length > 0 &&
          ` · ${item.unresolved.length} unresolved`}
      </summary>
      {item.unresolved.length > 0 && (
        <section>
          <h4>Unresolved work</h4>
          {item.unresolved.map((note, index) => (
            <article key={`${note.category}-${index}`}>
              <strong>{note.category.replaceAll("_", " ")}</strong>
              {note.arabicSpan && (
                <p lang="ar" dir="rtl">
                  <HonorificText text={note.arabicSpan} language="ar" />
                </p>
              )}
              <p>{note.explanation}</p>
            </article>
          ))}
        </section>
      )}
      {item.decisions && item.decisions.length > 0 && (
        <section>
          <h4>Editorial decisions</h4>
          {item.decisions.map((decision) => (
            <article key={decision.issue}>
              <strong>{decision.issue}</strong>
              <p>{decision.resolution}</p>
              <small>{decision.basis}</small>
            </article>
          ))}
        </section>
      )}
      <section>
        <h4>Translation workflow</h4>
        <ol className="compact-workflow">
          {item.workflowStages.map((stage, index) => (
            <li key={`${stage.stage}-${index}`}>
              <strong>{stage.stage.replaceAll("_", " ")}</strong>
              <span
                className={`badge ${stage.state === "complete" ? "" : "warning"}`}
              >
                {stage.state.replaceAll("_", " ")}
              </span>
              <p>{stage.summary}</p>
              {stage.englishText && (
                <details>
                  <summary>View this stage’s English text</summary>
                  <p className="corpus-text">{stage.englishText}</p>
                </details>
              )}
              {stage.issues?.map((issue, issueIndex) => (
                <article key={`${issue.category}-${issueIndex}`}>
                  <strong>
                    {issue.severity}: {issue.category}
                  </strong>
                  <p>{issue.explanation}</p>
                  {issue.suggestedFix && (
                    <p>Suggested fix: {issue.suggestedFix}</p>
                  )}
                </article>
              ))}
            </li>
          ))}
        </ol>
      </section>
      <SourceEvidence item={item} />
    </details>
  );
}

export function SourceEvidence({ item }: { item: ReviewCorpusItem }) {
  return (
    <p className="provenance-line">
      {item.source ? (
        <>
          Public source{" "}
          <a href={item.source.sourceUrl}>
            OpenITI entry {item.source.entryNumber}
          </a>{" "}
          · {item.source.license.spdx} · integrity{" "}
          <code>{item.source.sourceTextSha256}</code>
          {item.source.englishRights && item.source.rightsMatrix && (
            <span className="rights-boundary">
              {item.cohortId && (
                <span>
                  Provenance and rights cohort <code>{item.cohortId}</code>
                </span>
              )}
              <span>
                Arabic source: {item.source.attribution} (
                {item.source.license.spdx})
              </span>
              <span>
                {item.source.englishRights.license.spdx === "CC-BY-4.0"
                  ? "Project English translation:"
                  : "Independently authored English:"}{" "}
                {item.source.englishRights.attribution} (
                {item.source.englishRights.license.spdx})
              </span>
              <span>
                Rights matrix <code>{item.source.rightsMatrix.id}</code> (
                {item.source.rightsMatrix.schema})
              </span>
            </span>
          )}
        </>
      ) : (
        <>
          Provenance{" "}
          <code>
            {"sourceArtifactId" in item.provenance
              ? item.provenance.sourceArtifactId
              : item.provenance.sourceAuthorityId}
          </code>{" "}
          · integrity <code>{item.provenance.sourceArtifactSha256}</code>
        </>
      )}
    </p>
  );
}

export function ReadingRecord({
  item,
  reviewState,
  onReviewStateChange,
  reviewStateLoaded,
  canReview,
  readState,
  onReadStateChange,
  readStateLoaded,
  canTrackReading,
  anchorRef,
  quiet = false,
  onOpen,
  reviewed = false,
}: {
  item: ReviewCorpusItem;
  reviewState?: TranslationReviewState;
  onReviewStateChange: (state: TranslationReviewState) => void;
  reviewStateLoaded: boolean;
  canReview: boolean;
  readState?: TranslationReadState;
  onReadStateChange: (state: TranslationReadState | null) => void;
  readStateLoaded: boolean;
  canTrackReading: boolean;
  anchorRef: (target: HTMLElement | null) => void;
  quiet?: boolean;
  onOpen?: () => void;
  reviewed?: boolean;
}) {
  const sourcePages = pagesByVolume(item);
  const pageLabel = [...sourcePages]
    .map(([volume, pageSet]) => {
      const pages = [...pageSet];
      const range = pages.every(
        (page, i) => i === 0 || page === pages[i - 1]! + 1,
      )
        ? `${pages[0]}–${pages.at(-1)}`
        : pages.join(", ");
      const label = pages.length === 1 ? `p. ${pages[0]}` : `pp. ${range}`;
      return sourcePages.size > 1 || volume !== item.volume
        ? `Vol. ${volume}, ${label}`
        : label;
    })
    .join(" · ");
  const englishLength = item.segments.reduce(
    (total, segment) => total + segment.english.trim().length,
    0,
  );
  const isShort = item.segments.length === 1 && englishLength < 280;
  return (
    <Fragment>
      {item.headingsBefore && item.headingsBefore.length > 0 && (
        <header
          className={`source-structure-heading${item.headingsBefore.some((heading) => heading.context === "continued") ? " continued" : ""}`}
          aria-label="Source structure"
        >
          {item.headingsBefore.some(
            (heading) => heading.context === "continued",
          ) && (
            <p className="source-structure-context">
              <span>Continued source context</span>
              <span lang="ar" dir="rtl">
                سياق المصدر المستمر
              </span>
            </p>
          )}
          <div className="source-structure-sequence">
            {item.headingsBefore.map((heading) => (
              <section
                className={`source-structure-row${heading.noteEn || heading.noteAr ? " empty" : ""}`}
                key={`${heading.level}-${heading.ar}`}
              >
                <div>
                  <p className="eyebrow">{heading.level}</p>
                  <h2>{heading.en}</h2>
                  {heading.noteEn && (
                    <p className="source-structure-note">{heading.noteEn}</p>
                  )}
                </div>
                <div lang="ar" dir="rtl">
                  <h2>{heading.ar}</h2>
                  {heading.noteAr && (
                    <p className="source-structure-note">{heading.noteAr}</p>
                  )}
                </div>
              </section>
            ))}
          </div>
        </header>
      )}
      <article
        className={`reading-record${isShort ? " short-record" : ""}`}
        id={item.id}
        ref={anchorRef}
      >
        <header>
          <p className="record-number">
            <button
              type="button"
              className="reader-entry-link"
              onClick={onOpen}
            >
              {item.printedEntryNumber
                ? `Entry ${item.printedEntryNumber}`
                : "Translated passage"}
            </button>
            {pageLabel && <span>{pageLabel}</span>}
            <span className="reader-record-status">
              {reviewed
                ? "Human reviewed"
                : reviewStateLoaded
                  ? "Unreviewed"
                  : "Review state unavailable"}
            </span>
            {biographyEdition() && (
              <a href={biographyRoot() + "#" + encodeURIComponent(item.id)}>
                Cite this edition
              </a>
            )}
          </p>
          <div>
            <h3
              data-report-item-id={item.id}
              data-report-segment-id="title"
              data-report-field="title"
              data-report-language="English"
            >
              <HonorificText text={item.title.en} language="en" />
            </h3>
            <p
              lang="ar"
              dir="rtl"
              data-report-item-id={item.id}
              data-report-segment-id="title"
              data-report-field="title"
              data-report-language="Arabic"
            >
              <HonorificText text={item.title.ar} language="ar" />
            </p>
          </div>
        </header>
        {item.relationship && (
          <p className="passage-context">{item.relationship}</p>
        )}
        {item.segments.map((segment) => (
          <section className="reading-bilingual" key={segment.id}>
            <div
              lang="en"
              dir="ltr"
              data-report-item-id={item.id}
              data-report-segment-id={segment.id}
              data-report-field="segment"
              data-report-language="English"
            >
              {segment.english ? (
                <EnglishReadingText text={segment.english} />
              ) : (
                <p className="corpus-text continuation-note">
                  English text is contained in the entry heading.
                </p>
              )}
            </div>
            <div
              lang="ar"
              dir="rtl"
              data-report-item-id={item.id}
              data-report-segment-id={segment.id}
              data-report-field="segment"
              data-report-language="Arabic"
            >
              <ArabicReadingText text={segment.arabic} />
            </div>
          </section>
        ))}
        {!quiet &&
          canTrackReading &&
          item.translationState === "translated" && (
            <TranslationApproval
              itemId={item.id}
              state={reviewState}
              onChange={onReviewStateChange}
              ready={reviewStateLoaded}
              canApprove={canReview}
              readState={readState}
              onReadChange={onReadStateChange}
              readStateReady={readStateLoaded}
            />
          )}
        {!quiet && canReview && item.translationState === "untranslated" && (
          <p className="issue-banner">
            This Arabic-only record has no translation to approve. Add or
            correct the translation through the review workspace first.
          </p>
        )}
        {!quiet && (
          <>
            <button
              type="button"
              className="reader-text-button"
              onClick={onOpen}
            >
              Entry details
            </button>
            <ReviewEvidence item={item} />
          </>
        )}
      </article>
    </Fragment>
  );
}
