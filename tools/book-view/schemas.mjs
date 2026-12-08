import {
  reviewCorpusIndexSchema,
  reviewCorpusSectionSchema,
  reviewCorpusSummarySchema,
} from "../../packages/release-model/src/reviewCorpus.ts";
import { readFile, writeFile } from "node:fs/promises";
import {
  biographyManifestSchema,
  manifestSchema,
  sectionSchema,
} from "../../packages/release-model/src/bookView.ts";

for (const [name, schema] of [
  ["v1.1/manifest", biographyManifestSchema],
  ["v1.1/index", reviewCorpusIndexSchema],
  ["v1.1/summary", reviewCorpusSummarySchema],
  ["v1.1/section", reviewCorpusSectionSchema],
  ["v1/manifest", manifestSchema],
  ["v1/section", sectionSchema],
]) {
  const json = schema.toJSONSchema();
  const path = `docs/book-views/${name}.schema.json`;
  const contents = JSON.stringify(json, null, 2) + "\n";
  if (process.argv.includes("--check")) {
    if (contents !== (await readFile(path, "utf8")))
      throw Error("Viewing schema differs from the validator: " + path);
  } else await writeFile(path, contents);
}
