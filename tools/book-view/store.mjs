import { publishReadingLocations } from "./reading-locations.mjs";
import { biographyFiles, validateBiography } from "./biography.mjs";
import { publishPhraseSearch } from "./phrase-search.mjs";
import {
  biographyFormat,
  selectionKey,
  editionPrefix,
  identifier,
  legacyFormat,
  parseManifest,
  sectionSchema,
  selectionSchema,
  sha256,
  readVerified,
  strictUtf8,
} from "../../packages/release-model/src/bookView.ts";
import { projectRecord } from "../../packages/release-model/src/bukhariView.ts";

export async function validatePackage(body, readSection, readResource) {
  const manifest = parseManifest(JSON.parse(body));
  if (manifest.formatVersion === biographyFormat) {
    await validateBiography(manifest, readSection, readResource);
    return manifest;
  }
  const ids = new Set();
  let ordinal = 0;
  for (const ref of manifest.sections) {
    const bytes = await readSection(ref.id, ref.sha256);
    if (typeof bytes !== "string" || (await sha256(bytes)) !== ref.sha256)
      throw Error("Section checksum mismatch");
    const data = JSON.parse(bytes);
    const section = sectionSchema.parse(
      manifest.formatVersion === legacyFormat
        ? { id: data.id, entries: data.records.map(projectRecord) }
        : data,
    );
    if (section.id !== ref.id || section.entries.length !== ref.count)
      throw Error("Section identity or count mismatch");
    for (const entry of section.entries) {
      if (ids.has(entry.id) || entry.ordinal <= ordinal)
        throw Error("Duplicate identity or unordered entry");
      ids.add(entry.id);
      ordinal = entry.ordinal;
    }
  }
  return manifest;
}

async function immutable(bucket, key, body) {
  const checksum = await sha256(body);
  const result = await bucket.put(key, body, {
    sha256: checksum,
    onlyIf: { etagDoesNotMatch: "*" },
  });
  const stored = await bucket.get(key);
  if (!stored || (await sha256(await stored.arrayBuffer())) !== checksum)
    throw Error("Immutable object collision or unverified write");
  return result;
}
export async function stage(bucket, candidate) {
  const { body, readSection, readResource } = candidate;
  const m = await validatePackage(body, readSection, readResource);
  const prefix = editionPrefix(m.book, m.edition);
  const digest = await sha256(body);
  if (m.formatVersion === biographyFormat) {
    if (
      typeof candidate.verifyNative !== "function" ||
      (await candidate.verifyNative()) !== m.corpusManifestSha256
    )
      throw Error(
        "A verified public native corpus is required for biography admission",
      );
    await immutable(
      bucket,
      editionPrefix(m.book, "view-corpora") + "/" + m.corpusId + ".sha256",
      m.corpusManifestSha256,
    );
  }
  await immutable(bucket, prefix + "/manifest.sha256", digest);
  for (const ref of m.sections) {
    const bytes = await readSection(ref.id, ref.sha256);
    if ((await sha256(bytes)) !== ref.sha256)
      throw Error("Section changed after validation");
    await immutable(bucket, `${prefix}/sections/${ref.id}.json`, bytes);
  }
  if (m.formatVersion === biographyFormat) {
    for (const [name, expected] of biographyFiles(m)) {
      const bytes = await readResource(name, expected);
      if ((await sha256(bytes)) !== expected)
        throw Error("Biography resource changed after validation");
      await immutable(bucket, prefix + "/" + name, bytes);
    }
    await publishReadingLocations(m, prefix, readSection, (key, bytes) =>
      immutable(bucket, key, bytes),
    );
    await publishPhraseSearch(m, prefix, readSection, (key, bytes) =>
      immutable(bucket, key, bytes),
    );
  }
  // Only the manifest makes an edition visible to a permanent citation.
  await immutable(bucket, prefix + "/manifest.json", body);
  return {
    book: m.book,
    edition: m.edition,
    format: m.formatVersion,
    manifestSha256: digest,
    sections: m.sections.length,
  };
}

export async function backfillPhraseSearch(bucket, manifest, prefix) {
  if (manifest.formatVersion !== biographyFormat)
    throw Error("Expected a verified biography edition");
  await publishPhraseSearch(
    manifest,
    prefix,
    async (id, expected) => {
      const object = await bucket.get(prefix + "/sections/" + id + ".json");
      if (!object) throw Error("Missing biography section");
      return readVerified(object, expected);
    },
    (key, bytes) => immutable(bucket, key, bytes),
  );
  return {
    edition: manifest.edition,
    indexedSections: manifest.sections.length,
  };
}

export async function backfillReadingLocations(bucket, manifest, prefix) {
  if (manifest.formatVersion !== biographyFormat)
    throw Error("Expected a verified biography edition");
  const locations = await publishReadingLocations(
    manifest,
    prefix,
    async (id, expected) => {
      const object = await bucket.get(prefix + "/sections/" + id + ".json");
      if (!object) throw Error("Missing biography section");
      return readVerified(object, expected);
    },
    (key, bytes) => immutable(bucket, key, bytes),
  );
  return {
    edition: manifest.edition,
    auditedSections: manifest.sections.length,
    locations,
  };
}

export async function current(bucket, book) {
  identifier.parse(book);
  const key = selectionKey(book);
  const object = await bucket.get(key);
  if (!object) return { key, selection: null, etag: null };
  const selection = selectionSchema.parse(await object.json());
  if (selection.book !== book) throw Error("Pointer belongs to another book");
  return { key, selection, etag: object.etag };
}

export async function select(bucket, book, edition, expectedRevision) {
  const captured = await current(bucket, book);
  if ((captured.selection?.revision ?? "absent") !== expectedRevision)
    throw Error("The active selection changed");
  const prefix = editionPrefix(book, edition);
  const object = await bucket.get(prefix + "/manifest.json");
  if (!object) throw Error("Edition has not been imported");
  const binding = await bucket.get(prefix + "/manifest.sha256");
  if (!binding) throw Error("Unverified edition manifest");
  const body = await readVerified(
    object,
    strictUtf8(await binding.arrayBuffer()),
  );
  const readStored = async (path, expected) => {
    const shard = await bucket.get(`${prefix}/${path}`);
    if (!shard) throw Error("Missing edition section");
    return readVerified(shard, expected);
  };
  const m = await validatePackage(
    body,
    (id, digest) => readStored("sections/" + id + ".json", digest),
    readStored,
  );
  if (m.book !== book || m.edition !== edition)
    throw Error("Edition identity mismatch");
  if (m.formatVersion === biographyFormat) {
    const receipt = await bucket.get(
      editionPrefix(m.book, "view-corpora") + "/" + m.corpusId + ".sha256",
    );
    if (!receipt || (await receipt.text()) !== m.corpusManifestSha256)
      throw Error("Missing verified biography admission");
  }
  const digest = await sha256(body);
  if (
    captured.selection?.edition === edition &&
    captured.selection.manifestSha256 === digest
  )
    return captured.selection;
  const selection = {
    version: 1,
    book,
    edition,
    manifestSha256: digest,
    revision: crypto.randomUUID(),
  };
  const onlyIf = captured.etag
    ? { etagMatches: captured.etag }
    : { etagDoesNotMatch: "*" };
  if (!(await bucket.put(captured.key, JSON.stringify(selection), { onlyIf })))
    throw Error("Concurrent activation rejected");
  return selection;
}
