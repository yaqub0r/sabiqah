import { biographyReuse } from "../../../packages/release-model/src/bookReuse";
import { renderBookPage } from "./bookViewHtml";
import { parseReviewCorpusSummary } from "../../../packages/release-model/src/reviewCorpus";
import {
  type BiographyManifest,
  readVerified,
} from "../../../packages/release-model/src/bookView";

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
    .on(".book-edition-note", {
      element(el) {
        el.setInnerContent(
          manifest.scope + " " + manifest.sourceNote + " " + manifest.review,
        );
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
    if (
      !("cohorts" in summary.corpus) ||
      summary.corpus.id !== manifest.corpusId
    )
      throw Error("Invalid biography rights summary");
    const about = [
      biographyReuse(summary),
      ...manifest.about,
      {
        id: "source-and-review",
        title: "Source limits and corrections",
        paragraphs: [
          manifest.review,
          "Page references are not scan-verified. Each record carries its source, review evidence and unresolved questions.",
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
      ...[...summary.corpus.cohorts]
        .sort((a, b) => b.membership.itemCount - a.membership.itemCount)
        .map((cohort, i) => ({
          id: "cohort-" + (i + 1),
          title:
            (cohort.kind === "distribution-v2"
              ? "Public distribution "
              : "Retained source ") + cohort.id.split(":").at(-1),
          paragraphs: [
            "Cohort " +
              cohort.id +
              ". " +
              cohort.membership.itemCount +
              " public records. Rights matrix " +
              cohort.rights.matrix.id +
              ".",
          ],
          items: [
            "Arabic source: " +
              cohort.rights.arabicSource.attribution +
              " (" +
              cohort.rights.arabicSource.license.spdx +
              ")",
            ...cohort.rights.excludedMaterial.map(
              (material) => "Excluded from these terms: " + material,
            ),
            "English: " +
              cohort.rights.englishTranslation.attribution +
              " (" +
              cohort.rights.englishTranslation.license.spdx +
              ")",
          ],
          links: [
            {
              label: "Arabic source repository",
              url: cohort.source.repository,
            },
            {
              label: "Arabic reuse terms",
              url: cohort.rights.arabicSource.license.url,
            },
            {
              label: "English reuse terms",
              url: cohort.rights.englishTranslation.license.url,
            },
          ],
        })),
    ];
    rewriter.on("main", {
      element(el) {
        el.setInnerContent(
          renderBookPage({ ...manifest, about }, "about", true),
          { html: true },
        );
      },
    });
  }
  const html = rewriter.transform(shell);
  return new Response(html.body, { headers });
}
