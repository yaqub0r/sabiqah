import { reuseSection } from "../../../packages/release-model/src/bookReuse";
import type {
  ViewEntry,
  ViewManifest,
  ViewSection,
} from "../../../packages/release-model/src/bookView";

// Only template literals create markup. All interpolated book text and attributes
// are escaped, including recursively interpolated arrays of rendered children.
class Markup {
  constructor(readonly html: string) {}
}
type Value = Markup | string | number | false | null | undefined | Value[];
function escape(value: Value): string {
  if (value instanceof Markup) return value.html;
  if (Array.isArray(value)) return value.map(escape).join("");
  if (value == null || value === false) return "";
  return String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}
function html(strings: TemplateStringsArray, ...values: Value[]): Markup {
  return new Markup(
    strings.reduce((out, part, i) => out + part + escape(values[i]), ""),
  );
}
function english(text: string) {
  return text
    .split(
      /([\p{Script=Arabic}\p{Mark}]+(?:[\s\u200c\u200d]*[\p{Script=Arabic}\p{Mark}]+)*)/gu,
    )
    .map((part, index) =>
      index % 2 ? html`<bdi lang="ar" dir="rtl">${part}</bdi>` : part,
    );
}
function record(entry: ViewEntry, sectionUrl: string, bukhari: boolean) {
  return html`<article
    class="bukhari-record"
    id="${entry.id}"
    aria-labelledby="heading:${entry.id}"
  >
    <header class="bukhari-record-heading">
      <h2 id="heading:${entry.id}">
        <a href="#${entry.id}">${entry.label}</a>
      </h2>
    </header>
    <div class="bukhari-bilingual">
      <div class="bukhari-english">
        <p class="segment-meta">
          ${bukhari ? "English · working translation" : "English"}
        </p>
        <p dir="auto">${english(entry.english)}</p>
      </div>
      <div class="bukhari-arabic" lang="ar" dir="rtl">
        <p class="segment-meta" lang="en" dir="ltr">
          ${bukhari ? "Arabic · source text" : "Arabic"}
        </p>
        <p>${entry.arabic}</p>
      </div>
    </div>
    ${entry.disclosures.length > 0 &&
    html`<aside class="issue-banner" aria-label="Uncertainty disclosures">
      <h3>Uncertainties</h3>
      <ul>
        ${entry.disclosures.map(
          (note) =>
            html`<li>
              <strong>${note.label}:</strong>
              <span dir="auto">${note.text}</span>
            </li>`,
        )}
      </ul>
    </aside>`}
    <details class="bukhari-evidence bukhari-record-details">
      <summary>${entry.evidence[0]?.title ?? "Source details"}</summary>
      <p>
        Stable source unit <code>${entry.id}</code> · source order
        ${entry.ordinal} · human review: ${entry.review}.
      </p>
      <p><a href="${sectionUrl}#${entry.id}">Cite this edition and entry</a></p>
      ${entry.evidence.length > 0 &&
      html`<div class="bukhari-source-graph">
        ${entry.evidence.map(
          (group) =>
            html` <section class="bukhari-path">
              <h3>${group.title}</h3>
              ${group.lines.map(
                (line) =>
                  html`<p
                    lang="${line.language}"
                    dir="${line.language === "ar" ? "rtl" : "ltr"}"
                  >
                    ${line.text}
                  </p>`,
              )}
            </section>`,
        )}
      </div>`}
    </details>
  </article>`;
}
function note(manifest: ViewManifest, base: string) {
  return html`<p class="book-edition-note">
    ${manifest.review} ${manifest.sourceNote}
    <a href="${base}about/">About this book, sources, and reuse</a>.
  </p>`;
}
function about(m: ViewManifest, base: string) {
  return html`<article
    class="shell book-about ${m.view === "biography" ? "biography-about" : ""}"
  >
    <nav class="book-about-breadcrumb" aria-label="Breadcrumb">
      <a href="/works/">All books</a><span aria-hidden="true">/</span
      ><a href="${base}">${m.title}</a><span aria-hidden="true">/</span
      ><span aria-current="page">About</span>
    </nav>
    <header class="book-about-header">
      <p class="${m.view === "biography" ? "eyebrow" : "book-about-category"}">
        ${m.category}
      </p>
      <h1>About ${m.title}</h1>
      <p class="book-about-arabic" lang="ar" dir="rtl">${m.arabicTitle}</p>
      <p class="lede">${m.introduction}</p>
      <nav class="book-navigation" aria-label="${m.title} book navigation">
        <a class="button" href="${base}">Read ${m.title}</a>
      </nav>
    </header>
    <div class="book-about-layout">
      <nav class="book-about-contents" aria-label="On this page">
        <p>On this page</p>
        <ul>
          ${m.about.map(
            (s) => html`<li><a href="#${s.id}">${s.title}</a></li>`,
          )}
        </ul>
      </nav>
      <div class="book-about-content">
        ${!m.about.some((section) =>
          section.paragraphs.includes(m.attribution),
        ) && html`<p>${m.attribution}</p>`}${m.about.map(
          (s) =>
            html`<section aria-labelledby="${s.id}">
              <h2 id="${s.id}">${s.title}</h2>
              ${s.paragraphs.map((p) => html`<p>${p}</p>`)}${s.items.length >
                0 &&
              html`<ul>
                ${s.items.map((item) => html`<li>${item}</li>`)}
              </ul>`}
              ${s.links.length > 0 &&
              (s.id === "reuse-and-credit"
                ? html`<p>
                    ${s.links.map(
                      (l, i) =>
                        html`${i > 0 ? " · " : ""}<a href="${l.url}"
                            >${l.label}</a
                          >`,
                    )}
                  </p>`
                : html`<ul>
                    ${s.links.map(
                      (l) => html`<li><a href="${l.url}">${l.label}</a></li>`,
                    )}
                  </ul>`)}
            </section>`,
        )}
      </div>
    </div>
    <nav
      class="book-navigation book-about-return"
      aria-label="Return to ${m.title}"
    >
      <a class="button secondary" href="${base}">Return to reading</a
      ><a href="#book:top">Back to top</a>
    </nav>
  </article>`;
}
export function renderBookPage(
  m: ViewManifest,
  page: string,
  pinned: boolean,
  section?: ViewSection,
): string {
  const active = `/works/${m.book}/`;
  const permanent = active + `editions/${m.edition}/`;
  const base = pinned ? permanent : active;
  if (page === "about") {
    const publishedBukhari =
      m.book === "sahih-al-bukhari" &&
      [
        "bukhari-opening-faith-working-1",
        "bukhari-complete-collection-working-8",
      ].includes(m.edition);
    return about(
      publishedBukhari
        ? { ...m, about: [reuseSection("sahih-al-bukhari"), ...m.about] }
        : m,
      base,
    ).html;
  }
  const breadcrumb = html`<p class="breadcrumb">
    <a href="/works/">All books</a> / <a href="${base}">${m.title}</a>
  </p>`;
  if (!section)
    return html`<section class="shell bukhari-reader">
      ${breadcrumb}
      <p class="eyebrow">${m.category}</p>
      <h1>${m.title}</h1>
      <p class="lede" lang="ar" dir="rtl">${m.arabicTitle}</p>
      <p class="lede">${m.scope}</p>
      ${note(m, base)}
      <nav class="book-grid" aria-label="${m.title} reading sections">
        ${m.sections.map(
          (s) =>
            html`<a class="book-card" href="${base}${s.id}/"
              ><h2>${s.title}</h2>
              <p>${s.count} records · Arabic and English</p></a
            >`,
        )}
      </nav>
    </section>`.html;
  const index = m.sections.findIndex((s) => s.id === section.id);
  const previous = m.sections[index - 1],
    next = m.sections[index + 1];
  const numbered = section.entries.filter((e) => e.number !== null);
  const totals = new Map<number, number>(),
    seen = new Map<number, number>();
  for (const e of numbered)
    totals.set(e.number!, (totals.get(e.number!) ?? 0) + 1);
  const jumpLinks = numbered.map((e) => {
    const ordinal = (seen.get(e.number!) ?? 0) + 1;
    seen.set(e.number!, ordinal);
    const total = totals.get(e.number!)!;
    return html`<a href="#${e.id}"
      >${e.label}${total > 1 ? ` (${ordinal} of ${total})` : ""}</a
    >`;
  });
  return html`<section class="shell bukhari-reader">
    ${breadcrumb}
    <h1>${m.sections[index].title}</h1>
    ${note(m, base)}
    <details class="bukhari-evidence bukhari-sections">
      <summary>Reading sections</summary>
      <nav class="bukhari-section-nav" aria-label="Reading sections">
        ${m.sections.map(
          (s) =>
            html`<a
              href="${base}${s.id}/"
              ${s.id === section.id && html` aria-current="page"`}
              >${s.title}</a
            >`,
        )}
      </nav>
    </details>
    ${jumpLinks.length > 0 &&
    html`<details class="bukhari-evidence bukhari-jump">
      <summary>
        Jump to a numbered ${m.view === "hadith" ? "report" : "entry"}
      </summary>
      <nav
        aria-label="${m.view === "hadith"
          ? "Numbered reports"
          : "Numbered entries"}"
        class="bukhari-report-links"
      >
        ${jumpLinks}
      </nav>
    </details>`}
    <div class="bukhari-records">
      ${section.entries.map((e) =>
        record(
          e,
          permanent + section.id + "/",
          m.book === "sahih-al-bukhari" && m.origin === "consumer-projection",
        ),
      )}
    </div>
    <nav class="bukhari-section-nav" aria-label="Continue reading">
      ${previous &&
      html`<a class="button secondary" href="${base}${previous.id}/"
        >← ${previous.title}</a
      >`}
      ${next &&
      html`<a class="button secondary" href="${base}${next.id}/"
        >${next.title} →</a
      >`}<a href="#book:top">Back to top</a>
    </nav>
  </section>`.html;
}
