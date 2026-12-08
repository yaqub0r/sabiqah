import { z } from "zod";

export const identifier = z.string().regex(/^[a-z0-9][a-z0-9-]{0,119}$/);
const text = z.string().min(1);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const count = z.number().int().nonnegative();
const https = z.url({ protocol: /^https$/ }).regex(/^https:\/\//);
const link = z.strictObject({ label: text, url: https });
const note = z.strictObject({ label: text, text });
const line = z.strictObject({ text, language: z.enum(["en", "ar"]) });
const evidenceGroup = z.strictObject({
  title: text,
  lines: z.array(line).min(1),
});

export const entrySchema = z.strictObject({
  id: identifier,
  ordinal: count.positive(),
  label: text,
  number: count.nullable(),
  arabic: text,
  english: text,
  review: text,
  disclosures: z.array(note),
  evidence: z.array(evidenceGroup),
});
export const sectionSchema = z.strictObject({
  id: identifier,
  entries: z.array(entrySchema).min(1),
});
export const formatVersion = "1.0.0";
export const legacyFormat = "sahih-al-bukhari-distribution-1";
const sectionRef = z.strictObject({
  id: identifier,
  title: text,
  count: count.positive(),
  sha256: digest,
});
const fields = {
  book: identifier,
  edition: identifier,
  title: text,
  arabicTitle: text,
  view: z.enum(["hadith", "biography"]),
  source: z.strictObject({
    repository: z.string().regex(/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/),
    commit: z.string().regex(/^[0-9a-f]{40}$/),
    manifestSha256: digest,
    release: https,
    releaseId: identifier,
  }),
  origin: z.enum(["book-declaration", "consumer-projection"]),
  category: text,
  introduction: text,
  scope: text,
  review: text,
  sourceNote: text,
  attribution: text,
  about: z
    .array(
      z.strictObject({
        id: identifier,
        title: text,
        paragraphs: z.array(text),
        items: z.array(text),
        links: z.array(link),
      }),
    )
    .min(1),
  sections: z.array(sectionRef).min(1),
};
export const manifestSchema = z.strictObject({
  formatVersion: z.literal(formatVersion),
  ...fields,
});
export const biographyFormat = "1.1.0";
export const biographyManifestSchema = z.strictObject({
  ...fields,
  formatVersion: z.literal(biographyFormat),
  view: z.literal("biography"),
  profile: z.literal("review-corpus-5.0.0"),
  corpusId: identifier,
  corpusManifestSha256: digest,
  resources: z.strictObject({
    index: digest,
    summary: digest,
    exclusions: digest,
  }),
  itemGroups: z
    .array(
      z.strictObject({ id: z.string().regex(/^[a-f0-9]{2}$/), sha256: digest }),
    )
    .min(1)
    .max(256),
});
export type BiographyManifest = z.infer<typeof biographyManifestSchema>;
export function selectionKey(book: string) {
  // Preserve the native Al-Isabah ingestion pointer throughout migration.
  return `public-corpora/${identifier.parse(book)}/${book === "al-isabah" ? "view-current" : "current"}.json`;
}
const legacyManifestSchema = z.strictObject({
  ...fields,
  formatVersion: z.literal(legacyFormat),
  view: z.literal("hadith"),
  book: z.literal("sahih-al-bukhari"),
  origin: z.literal("consumer-projection"),
});
export type ViewManifest =
  | z.infer<typeof manifestSchema>
  | z.infer<typeof legacyManifestSchema>
  | BiographyManifest;
export type ViewSection = z.infer<typeof sectionSchema>;
export type ViewEntry = z.infer<typeof entrySchema>;
export function parseManifest(input: unknown): ViewManifest {
  const manifest = z
    .union([manifestSchema, legacyManifestSchema, biographyManifestSchema])
    .parse(input);
  for (const list of [manifest.sections, manifest.about]) {
    if (new Set(list.map((x) => x.id)).size !== list.length)
      throw Error("Duplicate section identity");
  }
  if (manifest.sections.some((x) => ["about", "editions"].includes(x.id)))
    throw Error("Reserved section identity");
  if (
    manifest.book === "al-isabah" &&
    manifest.formatVersion !== biographyFormat
  )
    throw Error("Al-Isabah requires a cohort-aware biography declaration");
  if (
    manifest.formatVersion === biographyFormat &&
    (manifest.edition === manifest.corpusId ||
      new Set(manifest.itemGroups.map((group) => group.id)).size !==
        manifest.itemGroups.length)
  )
    throw Error("Invalid biography edition or item groups");
  return manifest;
}
export function editionPrefix(book: string, edition: string) {
  return `public-corpora/${identifier.parse(book)}/${identifier.parse(edition)}`;
}
export const selectionSchema = z.strictObject({
  version: z.literal(1),
  book: identifier,
  edition: identifier,
  manifestSha256: digest,
  revision: z.uuid(),
});
export async function sha256(
  value: string | ArrayBuffer | Uint8Array<ArrayBuffer>,
) {
  const bytes =
    typeof value === "string" ? new TextEncoder().encode(value) : value;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function strictUtf8(bytes: ArrayBuffer): string {
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    bytes,
  );
}
export async function readVerified(
  object: { arrayBuffer(): Promise<ArrayBuffer> },
  expected: string,
) {
  const bytes = await object.arrayBuffer();
  if ((await sha256(bytes)) !== expected)
    throw Error("Stored bytes failed checksum verification");
  return strictUtf8(bytes);
}
