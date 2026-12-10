import {
  biographyFormat,
  editionPrefix,
  identifier,
  parseManifest,
  readVerified,
  selectionKey,
  selectionSchema,
} from "../../../packages/release-model/src/bookView.ts";

export async function loadBookEdition(
  bucket: R2Bucket,
  book: string,
  requested?: string,
) {
  let edition = requested,
    expected: string | undefined;
  if (edition === undefined) {
    const pointer = await bucket.get(selectionKey(book));
    if (!pointer) return null;
    const selection = selectionSchema.parse(await pointer.json());
    if (selection.book !== book) throw Error("Book selection mismatch");
    edition = selection.edition;
    expected = selection.manifestSha256;
  }
  const prefix = editionPrefix(book, identifier.parse(edition));
  const object = await bucket.get(prefix + "/manifest.json");
  if (!object && requested !== undefined) return null;
  if (!object) throw Error("Selected edition is missing");
  expected ??= await (await bucket.get(prefix + "/manifest.sha256"))?.text();
  if (!expected) throw Error("Missing edition checksum");
  const manifest = parseManifest(
    JSON.parse(await readVerified(object, expected)),
  );
  if (manifest.book !== book || manifest.edition !== edition)
    throw Error("Edition identity mismatch");
  if (manifest.formatVersion === biographyFormat) {
    const receipt = await bucket.get(
      editionPrefix(book, "view-corpora") + "/" + manifest.corpusId + ".sha256",
    );
    if (!receipt || (await receipt.text()) !== manifest.corpusManifestSha256)
      throw Error("Unverified biography corpus identity");
  }
  return { manifest, prefix };
}
