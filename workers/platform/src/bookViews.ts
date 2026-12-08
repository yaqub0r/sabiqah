import {
  editionPrefix,
  identifier,
  legacyFormat,
  parseManifest,
  sectionSchema,
  selectionSchema,
  readVerified,
  type ViewSection,
  type ViewManifest,
} from "../../../packages/release-model/src/bookView";
import {
  projectRecord,
  type BukhariRecord,
} from "../../../packages/release-model/src/bukhariView";
import books from "../../../packages/release-model/src/viewBooks.json";
import { renderBookPage } from "./bookViewHtml";

const missing = () =>
  new Response("Book page not found.", {
    status: 404,
    headers: { "cache-control": "no-store" },
  });
const unavailable = () =>
  new Response("The selected book edition is unavailable.", {
    status: 503,
    headers: { "cache-control": "no-store" },
  });
export function decodeSection(manifest: ViewManifest, contents: string) {
  const data = JSON.parse(contents);
  return sectionSchema.parse(
    manifest.formatVersion === legacyFormat
      ? {
          id: data.id,
          entries: data.records.map((record: BukhariRecord) =>
            projectRecord(record),
          ),
        }
      : data,
  );
}
export async function readBookPage(
  request: Request,
  bucket: R2Bucket,
  assets: Fetcher,
): Promise<Response | null> {
  const url = new URL(request.url);
  const parts = url.pathname.split("/");
  if (!books.includes(parts[2])) return null;
  if (!["GET", "HEAD"].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const book = parts[2],
    pinned = parts[3] === "editions";
  const tail = parts.slice(pinned ? 5 : 3);
  if (tail.at(-1) === "") tail.pop();
  if (
    tail.length > 1 ||
    (tail.length && !identifier.safeParse(tail[0]).success)
  )
    return missing();
  const page = tail[0] ?? "";
  if (pinned && !identifier.safeParse(parts[4]).success) return missing();
  try {
    let edition = parts[4],
      expected: string | undefined;
    if (!pinned) {
      const pointer = await bucket.get(`public-corpora/${book}/current.json`);
      // The existing deployment remains readable until its first activation.
      if (!pointer) return null;
      const selection = selectionSchema.parse(await pointer.json());
      if (selection.book !== book) return unavailable();
      edition = selection.edition;
      expected = selection.manifestSha256;
    }
    const prefix = editionPrefix(book, edition);
    const object = await bucket.get(prefix + "/manifest.json");
    if (!object) return pinned ? missing() : unavailable();

    if (pinned)
      expected = await (await bucket.get(prefix + "/manifest.sha256"))?.text();
    if (!expected) return unavailable();
    const bytes = await readVerified(object, expected);
    const manifest = parseManifest(JSON.parse(bytes));
    if (manifest.book !== book || manifest.edition !== edition)
      return unavailable();
    const ref = manifest.sections.find((s) => s.id === page);
    if (page && page !== "about" && !ref) return missing();
    if (!url.pathname.endsWith("/")) {
      url.pathname += "/";
      return Response.redirect(url.toString(), 308);
    }
    let section: ViewSection | undefined;
    if (ref) {
      const shard = await bucket.get(`${prefix}/sections/${ref.id}.json`);
      if (!shard) return unavailable();
      const body = await readVerified(shard, ref.sha256);
      section = decodeSection(manifest, body);
      if (section.id !== ref.id || section.entries.length !== ref.count)
        return unavailable();
    }
    const headers = {
      "content-type": "text/html; charset=utf-8",
      "cache-control": pinned ? "public, max-age=300" : "no-store",
      "x-book-edition": edition,
    };
    if (request.method === "HEAD") return new Response(null, { headers });
    const shell = await assets.fetch(
      new Request(new URL("/book-reader/", url)),
    );
    if (!shell.ok) return unavailable();
    const title =
      page === "about"
        ? `About ${manifest.title}`
        : ref
          ? `${ref.title} · ${manifest.title}`
          : manifest.title;
    const response = new HTMLRewriter()
      .on("body", {
        element(el) {
          el.setAttribute("id", "book:top");
        },
      })
      .on("title", {
        element(el) {
          el.setInnerContent(title + " · Sabiqah");
        },
      })
      .on('meta[name="description"]', {
        element(el) {
          el.setAttribute("content", manifest.introduction);
        },
      })
      .on("main", {
        element(el) {
          el.setInnerContent(renderBookPage(manifest, page, pinned, section), {
            html: true,
          });
        },
      })
      .transform(shell);
    return new Response(response.body, { headers });
  } catch {
    return unavailable();
  }
}
