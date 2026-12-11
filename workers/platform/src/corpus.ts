import { readingLocationsFile } from "../../../packages/release-model/src/readingLocations";
import type { Crypto as WorkerCrypto } from "@cloudflare/workers-types";
import {
  biographyFormat,
  identifier,
  readVerified,
  sha256,
  type BiographyManifest,
} from "../../../packages/release-model/src/bookView";
import { loadBookEdition } from "./bookEdition";
import { json } from "./http";

export const LEGACY_CORPUS_ID = "al-isabah-public-openiti-5835c18-v11";
export const CORPUS_POINTER_KEY = "public-corpora/al-isabah/current.json";
const ITEM_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,199}$/;
const CORPUS_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,199}$/;

export interface CorpusContext {
  id: string;
  prefix: string;
  biography?: BiographyManifest;
  pinned?: boolean;
}

export const LEGACY_CORPUS_CONTEXT: CorpusContext = {
  id: LEGACY_CORPUS_ID,
  prefix: `public-corpora/al-isabah/${LEGACY_CORPUS_ID}`,
};

interface CorpusPointer {
  schemaVersion: "1.0.0";
  corpusId: string;
  prefix: string;
}

export interface CorpusMember {
  status: "active" | "limited" | "suspended";
}

export function corpusObjectKey(
  context: CorpusContext,
  path: "summary" | "index" | "exclusions",
): string;
export function corpusObjectKey(
  context: CorpusContext,
  path: "item",
  id: string,
): string;
export function corpusObjectKey(
  context: CorpusContext,
  path: "section",
  id: string,
): string;
export function corpusObjectKey(
  context: CorpusContext,
  path: "summary" | "index" | "exclusions" | "item" | "section",
  id?: string,
): string {
  if (path === "item") {
    if (!id || !ITEM_ID.test(id)) throw new Error("Invalid corpus item ID");
    return `${context.prefix}/items/${id}.json`;
  }
  if (path === "section") {
    if (!id || !ITEM_ID.test(id)) throw new Error("Invalid corpus section ID");
    return `${context.prefix}/sections/${id}.json`;
  }
  return `${context.prefix}/${path}.json`;
}

export async function resolveCorpusContext(
  bucket: R2Bucket,
  edition?: string,
): Promise<CorpusContext> {
  if (edition !== undefined && !identifier.safeParse(edition).success)
    throw new MissingBiographyEdition();
  const view = await loadBookEdition(bucket, "al-isabah", edition);
  if (view) {
    if (view.manifest.formatVersion !== biographyFormat)
      throw Error("Invalid biography profile");
    return {
      id: view.manifest.corpusId,
      prefix: view.prefix,
      biography: view.manifest,
      pinned: edition !== undefined,
    };
  }
  if (edition !== undefined) throw new MissingBiographyEdition();
  const object = await bucket.get(CORPUS_POINTER_KEY);
  if (!object) return LEGACY_CORPUS_CONTEXT;
  let pointer: Partial<CorpusPointer>;
  try {
    pointer = JSON.parse(await object.text()) as Partial<CorpusPointer>;
  } catch {
    throw new Error("Active corpus pointer is invalid");
  }
  if (
    pointer.schemaVersion !== "1.0.0" ||
    typeof pointer.corpusId !== "string" ||
    !CORPUS_ID.test(pointer.corpusId) ||
    pointer.prefix !== `public-corpora/al-isabah/${pointer.corpusId}`
  )
    throw new Error("Active corpus pointer is inconsistent");
  return { id: pointer.corpusId, prefix: pointer.prefix };
}

export function canReviewCorpus(member: CorpusMember | null): boolean {
  return member?.status === "active";
}

export class MissingBiographyEdition extends Error {}

export async function corpusItem(
  bucket: R2Bucket,
  context: CorpusContext,
  id: string,
) {
  const key = corpusObjectKey(context, "item", id);
  if (!context.biography) return bucket.get(key);
  const group = (await sha256(id)).slice(0, 2);
  const ref = context.biography.itemGroups.find((g) => g.id === group);
  if (!ref) return null;
  const object = await bucket.get(
    context.prefix + "/item-groups/" + group + ".json",
  );
  if (!object) throw Error("Missing biography lookup group");
  const items = JSON.parse(await readVerified(object, ref.sha256)) as Record<
    string,
    string
  >;
  if (!Object.hasOwn(items, id)) return null;
  const bytes = items[id];
  return { text: async () => bytes, json: async () => JSON.parse(bytes) };
}

export async function corpusReadingLocations(
  bucket: R2Bucket,
  context: CorpusContext,
) {
  const edition = context.biography;
  const object =
    edition && (await bucket.get(context.prefix + "/" + readingLocationsFile));
  if (!edition || !object)
    return json(
      { error: "No derived reading locations for this edition." },
      { status: 404 },
    );
  const overlay = await object.json<{
    corpusId: string;
    indexSha256: string;
    locations: unknown[];
  }>();
  if (
    overlay.corpusId !== context.id ||
    overlay.indexSha256 !== edition.resources.index ||
    !Array.isArray(overlay.locations)
  )
    throw Error("Reading locations do not match the admitted index");
  return json(
    { corpusId: overlay.corpusId, locations: overlay.locations },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function corpusJson(
  bucket: R2Bucket,
  key: string,
  context?: CorpusContext,
): Promise<Response> {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control":
      context && !context.pinned
        ? "no-store"
        : "public, max-age=300, s-maxage=3600",
    "x-content-type-options": "nosniff",
  };
  if (context?.biography) {
    const path = key.slice(context.prefix.length + 1);
    if (path.startsWith("items/")) {
      const item = await corpusItem(bucket, context, path.slice(6, -5));
      return item
        ? new Response(await item.text(), { headers })
        : json({ error: "Unknown biography item" }, { status: 404 });
    }
    const ref = path.startsWith("sections/")
      ? context.biography.sections.find((s) => s.id === path.slice(9, -5))
          ?.sha256
      : context.biography.resources[
          path.slice(0, -5) as keyof BiographyManifest["resources"]
        ];
    if (!ref)
      return json({ error: "Unknown biography resource" }, { status: 404 });
    const object = await bucket.get(key);
    if (!object) throw Error("Missing biography resource");
    // R2 supplies a SHA-256 for objects uploaded with that checksum. Older
    // verified objects use a bounded-memory pass and an ETag-conditional reread.
    const hex = (digest: ArrayBuffer) =>
      Array.from(new Uint8Array(digest), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
    const sourceHash = object.checksums?.sha256;
    if (sourceHash) {
      if (hex(sourceHash) !== ref)
        throw Error("Biography resource verification failed");
      return new Response(object.body, { headers });
    }
    const verifier = new (crypto as unknown as WorkerCrypto).DigestStream(
      "SHA-256",
    );
    await object.body.pipeTo(verifier as unknown as WritableStream<Uint8Array>);
    if (hex(await verifier.digest) !== ref)
      throw Error("Biography resource verification failed");
    const checked = await bucket.get(key, {
      onlyIf: { etagMatches: object.etag },
    });
    if (!checked || !("body" in checked))
      throw Error("Biography resource changed during verification");
    return new Response(checked.body, { headers });
  }
  const object = await bucket.get(key);
  return object
    ? new Response(object.body, { headers })
    : json({ error: "Review corpus is not available." }, { status: 503 });
}
