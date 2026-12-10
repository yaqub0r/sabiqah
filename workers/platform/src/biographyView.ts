import { biographyReuse } from "../../../packages/release-model/src/bookReuse";
import { renderBookPage } from "./bookViewHtml";
import {
  parseReviewCorpusSummary,
  type ReviewCorpusSummary,
} from "../../../packages/release-model/src/reviewCorpus";
import {
  type BiographyManifest,
  readVerified,
} from "../../../packages/release-model/src/bookView";

export function biographyAboutHtml(
  manifest: BiographyManifest,
  summary: ReviewCorpusSummary,
) {
  if (!("cohorts" in summary.corpus) || summary.corpus.id !== manifest.corpusId)
    throw Error("Invalid biography rights summary");
  // Superseded cohorts remain in the immutable history but no longer supply text.
  const active = summary.corpus.cohorts.filter(
    (cohort) => cohort.membership.itemCount > 0,
  );
  const reuse = biographyReuse(summary);
  reuse.items.push(
    ...new Set(
      active.flatMap((cohort) => [
        "Arabic transcription: " +
          cohort.rights.arabicSource.attribution +
          " (" +
          cohort.rights.arabicSource.license.spdx +
          ").",
        "English translation credit: " +
          cohort.rights.englishTranslation.attribution +
          ".",
      ]),
    ),
  );
  for (const cohort of active) {
    const license = cohort.rights.arabicSource.license;
    if (!reuse.links.some((link) => link.url === license.url))
      reuse.links.push({
        label: "Arabic source notice: " + license.spdx,
        url: license.url,
      });
  }
  const pinned = `/works/${manifest.book}/editions/${manifest.edition}/`;
  const { entries, passages } = summary.counts;
  const scope = `${entries.toLocaleString("en-US")} ${entries === 1 ? "biography" : "biographies"} and ${passages.toLocaleString("en-US")} contextual ${passages === 1 ? "passage" : "passages"}.`;
  const review = manifest.review.replace(
    "Human scholarly review is ongoing. Canonical promotion is blocked.",
    "Working edition. Scholarly review is ongoing.",
  );
  const about = [
    reuse,
    ...manifest.about.map((section) =>
      section.id === "source"
        ? {
            ...section,
            title:
              active.length === 1
                ? "Current distribution"
                : "Distributions in this edition",
            paragraphs: section.paragraphs.filter(
              (p) =>
                p !==
                "This retained public corpus combines independently attributed source cohorts.",
            ),
            links: section.links.map((link) =>
              link.label === "Canonical public distribution"
                ? { ...link, label: "View public distribution" }
                : link,
            ),
          }
        : section,
    ),
    {
      id: "source-and-review",
      title: "Edition and review",
      paragraphs: [
        scope,
        review,
        "Working English accompanies the Arabic source. Page references are not scan-verified. Each record carries its source, review evidence and unresolved questions.",
      ],
      items: [],
      links: [
        { label: "Coverage and review", url: pinned + "coverage/" },
        {
          label: "Public exclusion report",
          url: "/api/corpus/al-isabah/exclusions?edition=" + manifest.edition,
        },
        {
          label: "Canonical book issues and corrections",
          url: "https://github.com/" + manifest.source.repository + "/issues",
        },
        {
          label: "Sabiqah reader corrections",
          url: "https://github.com/yaqub0r/sabiqah/issues",
        },
      ],
    },
  ];
  // Old About fragments now land at the consolidated notice for that same edition.
  const aliases = summary.corpus.cohorts
    .map((_, i) => `<span id="cohort-${i + 1}" aria-hidden="true"></span>`)
    .join("");
  return renderBookPage({ ...manifest, about }, "about", true).replace(
    '<h2 id="reuse-and-credit">',
    aliases + '<h2 id="reuse-and-credit">',
  );
}

export async function biographyPage(
  request: Request,
  assets: Fetcher,
  manifest: BiographyManifest,
  page: string,
  bucket: R2Bucket,
  prefix: string,
) {
  if (!["", "about", "coverage", "review"].includes(page))
    return new Response("Biography page not found.", { status: 404 });
  const url = new URL(request.url);
  if (!url.pathname.endsWith("/")) {
    url.pathname += "/";
    return Response.redirect(url.toString(), 308);
  }
  const root = "/works/" + manifest.book + "/";
  const pinned = root + "editions/" + manifest.edition + "/";
  const headers = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-book-edition": manifest.edition,
  };
  if (request.method === "HEAD") return new Response(null, { headers });
  const shell = await assets.fetch(
    new Request(new URL(root + (page ? page + "/" : ""), url)),
  );
  if (!shell.ok) throw Error("Biography reader shell unavailable");
  const rewriter = new HTMLRewriter()
    .on("body", {
      element(el) {
        el.setAttribute("data-biography-edition", manifest.edition);
        if (page === "about") el.setAttribute("id", "book:top");
      },
    })
    .on("main a[href]", {
      element(el) {
        const href = el.getAttribute("href");
        if (href?.startsWith(root))
          el.setAttribute("href", pinned + href.slice(root.length));
        if (href === "/api/corpus/al-isabah/exclusions")
          el.setAttribute("href", href + "?edition=" + manifest.edition);
      },
    });
  if (page === "about") {
    const object = await bucket.get(prefix + "/summary.json");
    if (!object) throw Error("Missing biography source summary");
    const summary = parseReviewCorpusSummary(
      JSON.parse(await readVerified(object, manifest.resources.summary)),
    );
    rewriter.on("main", {
      element(el) {
        el.setInnerContent(biographyAboutHtml(manifest, summary), {
          html: true,
        });
      },
    });
  }
  const html = rewriter.transform(shell);
  return new Response(html.body, { headers });
}
