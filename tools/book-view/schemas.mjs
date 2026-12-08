import { readFile, writeFile } from "node:fs/promises";
import {
  manifestSchema,
  sectionSchema,
} from "../../packages/release-model/src/bookView.ts";

for (const [name, schema] of [
  ["manifest", manifestSchema],
  ["section", sectionSchema],
]) {
  const json = schema.toJSONSchema();
  const path = `docs/book-views/v1/${name}.schema.json`;
  const contents = JSON.stringify(json, null, 2) + "\n";
  if (process.argv.includes("--check")) {
    if (contents !== (await readFile(path, "utf8")))
      throw Error("Viewing schema differs from the validator: " + path);
  } else await writeFile(path, contents);
}
