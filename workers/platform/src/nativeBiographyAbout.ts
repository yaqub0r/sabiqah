import { biographyReuse } from "../../../packages/release-model/src/bookReuse";
import { parseReviewCorpusSummary } from "../../../packages/release-model/src/reviewCorpus";
import { corpusObjectKey, resolveCorpusContext } from "./corpus";

export async function nativeBiographyAbout(
  request: Request,
  bucket: R2Bucket,
  assets: Fetcher,
) {
  // The static asset's validators identify a shell that can span several editions.
  const shell = await assets.fetch(new Request(request.url, { method: "GET" }));
  if (shell.status !== 200) return shell;
  const context = await resolveCorpusContext(bucket);
  const obj = await bucket.get(corpusObjectKey(context, "summary"));
  if (!obj) throw Error("The active biography rights summary is unavailable");
  const summary = parseReviewCorpusSummary(await obj.json());
  if (summary.corpus.id !== context.id)
    throw Error("Native biography summary identity differs");
  const terms = biographyReuse(summary);
  let item = 0,
    link = 0;
  const rewritten = new HTMLRewriter()
    .on("[data-book-reuse-points] li", {
      element(el) {
        el.setInnerContent(terms.items[item++]);
      },
    })
    .on("[data-book-reuse-links] a", {
      element(el) {
        const ref = terms.links[link++];
        el.setAttribute("href", ref.url);
        el.setInnerContent(ref.label);
      },
    })
    .transform(shell);
  const response = new Response(
    request.method === "HEAD" ? null : rewritten.body,
    rewritten,
  );
  for (const header of [
    "etag",
    "last-modified",
    "content-length",
    "content-range",
    "accept-ranges",
  ])
    response.headers.delete(header);
  response.headers.set("cache-control", "no-store");
  return response;
}
