import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";
import {
  identifier,
  parseManifest,
  sha256,
} from "../../packages/release-model/src/bookView.ts";
import { prepareBukhari } from "./bukhari.mjs";
import { current, select, stage, validatePackage } from "./store.mjs";

import { developmentBucket } from "./development.mjs";

const args = process.argv.slice(2);
const development = args[0] === "--development";
const [action, book, edition, argument] = development ? args.slice(1) : args;
const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const registration = await read("packages/release-model/src/viewBooks.json");
async function declared(directory) {
  const readUtf8 = async (path) =>
    new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      await readFile(path),
    );
  const body = await readUtf8(join(directory, "manifest.json"));
  const manifest = parseManifest(JSON.parse(body));
  const readSection = (id) =>
    readUtf8(join(directory, "sections", identifier.parse(id) + ".json"));
  if (manifest.origin !== "book-declaration")
    throw Error("Expected producer declaration");
  await validatePackage(body, readSection);
  return { body, manifest, readSection };
}
if (action === "validate" && book && !edition) {
  const { manifest } = await declared(book);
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
    else if (action === "import" && edition) {
      identifier.parse(edition);
      let candidate;
      if (argument) {
        candidate = await declared(argument);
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
          pin.sourceCommit !== candidate.manifest.source.commit
        )
          throw Error("Declaration does not match reviewed release pin");
      } else {
        if (book !== "sahih-al-bukhari")
          throw Error("A reviewed producer declaration is required");
        candidate = await prepareBukhari(edition);
      }
      result = await stage(bucket, candidate);
    } else
      throw Error(
        "Use validate DIRECTORY, status BOOK, import BOOK EDITION [DIRECTORY], or select BOOK EDITION EXPECTED-REVISION",
      );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await platform?.dispose();
    await remote?.dispose();
  }
}
