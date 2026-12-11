import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";
import {
  biographyFormat,
  identifier,
  parseManifest,
  sha256,
} from "../../packages/release-model/src/bookView.ts";
import { prepareBukhari } from "./bukhari.mjs";
import {
  backfillPhraseSearch,
  backfillReadingLocations,
  current,
  select,
  stage,
  validatePackage,
} from "./store.mjs";
import { loadBookEdition } from "../../workers/platform/src/bookEdition.ts";

import { developmentBucket } from "./development.mjs";

const args = process.argv.slice(2);
const development = args[0] === "--development";
const [action, book, edition, argument, nativeDirectory, bookSource] =
  development ? args.slice(1) : args;
const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const registration = await read("packages/release-model/src/viewBooks.json");
async function declared(directory, native) {
  const readUtf8 = async (path) =>
    new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      await readFile(path),
    );
  const body = await readUtf8(join(directory, "manifest.json"));
  const manifest = parseManifest(JSON.parse(body));
  const readSection = (id) =>
    readUtf8(join(directory, "sections", identifier.parse(id) + ".json"));
  const readResource = (name) => readUtf8(join(directory, name));
  if (
    manifest.origin !== "book-declaration" &&
    manifest.formatVersion !== biographyFormat
  )
    throw Error("Expected producer declaration");
  const capturedDigest = await sha256(body);
  const verifyNative = (sourceDirectory, sourceDigest) => {
    if (Boolean(sourceDirectory) !== Boolean(sourceDigest))
      throw Error(
        "Supply the canonical source checkout and reviewed binding digest together",
      );
    if (!native)
      throw Error(
        "Supply the original public native corpus directory for biography verification",
      );
    return execFileSync(
      process.env.PYTHON || "python",
      [
        "scripts/prepare_biography_view.py",
        "--verify-binding",
        ...(sourceDirectory
          ? ["--book-source", sourceDirectory, "--binding-sha256", sourceDigest]
          : []),
        "--manifest-sha256",
        capturedDigest,
        native,
        directory,
      ],
      { encoding: "utf8" },
    ).trim();
  };
  return { body, manifest, readSection, readResource, verifyNative };
}
if (action === "validate" && book && !bookSource) {
  const { manifest, body, readSection, readResource, verifyNative } =
    await declared(book, edition);
  if (
    manifest.formatVersion === biographyFormat &&
    (!argument || !nativeDirectory)
  )
    throw Error(
      "Biography validation requires the canonical source and reviewed binding digest",
    );
  if (
    manifest.formatVersion === biographyFormat &&
    verifyNative(argument, nativeDirectory) !== manifest.corpusManifestSha256
  )
    throw Error("Unverified biography corpus");
  await validatePackage(body, readSection, readResource);
  console.log(
    "Validated declaration",
    manifest.book,
    manifest.edition,
    manifest.formatVersion,
  );
} else {
  if (!registration.includes(book)) throw Error("Select a registered book");
  const platform = development
    ? undefined
    : await getPlatformProxy({ remoteBindings: false });
  const remote = development ? await developmentBucket(book) : undefined;
  try {
    const bucket = remote ?? platform.env.REVIEW_CORPUS;
    let result;
    if (action === "status" && !edition)
      result = (await current(bucket, book)).selection;
    else if (action === "select" && argument)
      result = await select(bucket, book, edition, argument);
    else if (
      (action === "index-search" || action === "index-pages") &&
      book === "al-isabah" &&
      edition
    ) {
      const view = await loadBookEdition(bucket, book, edition);
      if (!view) throw Error("Edition must be admitted before indexing");
      const backfill =
        action === "index-pages"
          ? backfillReadingLocations
          : backfillPhraseSearch;
      result = await backfill(bucket, view.manifest, view.prefix);
    } else if (action === "import" && edition) {
      identifier.parse(edition);
      let candidate;
      if (argument) {
        candidate = await declared(argument, nativeDirectory);
        const pin = await read(
          `evidence/releases/${book}.${edition}.view-pin.json`,
        );
        if (
          pin.classification !== "approved-for-publication" ||
          pin.book !== book ||
          pin.edition !== edition ||
          pin.manifestSha256 !== (await sha256(candidate.body)) ||
          candidate.manifest.book !== book ||
          candidate.manifest.edition !== edition ||
          pin.repository !== candidate.manifest.source.repository ||
          pin.sourceCommit !== candidate.manifest.source.commit ||
          (candidate.manifest.formatVersion === biographyFormat &&
            pin.corpusId !== candidate.manifest.corpusId) ||
          (candidate.manifest.formatVersion === biographyFormat &&
            pin.corpusManifestSha256 !==
              candidate.manifest.corpusManifestSha256)
        )
          throw Error("Declaration does not match reviewed release pin");
        if (candidate.manifest.formatVersion === biographyFormat) {
          if (!pin.sourceBindingSha256)
            throw Error(
              "Biography intake requires a reviewed canonical source binding",
            );
          const verifyNative = candidate.verifyNative;
          candidate.verifyNative = () =>
            verifyNative(bookSource, pin.sourceBindingSha256);
        }
      } else {
        if (book !== "sahih-al-bukhari")
          throw Error("A reviewed producer declaration is required");
        candidate = await prepareBukhari(edition);
      }
      result = await stage(bucket, candidate);
    } else
      throw Error(
        "Use validate DIRECTORY, status BOOK, import BOOK EDITION [DIRECTORY], select BOOK EDITION EXPECTED-REVISION, index-search al-isabah EDITION, or index-pages al-isabah EDITION",
      );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await platform?.dispose();
    await remote?.dispose();
  }
}
