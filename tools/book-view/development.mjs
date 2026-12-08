import { execFile } from "node:child_process";
import { mkdtemp, readFile, unlink, writeFile, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { identifier } from "../../packages/release-model/src/bookView.ts";

const run = promisify(execFile);
// The operator explicitly selects the existing development bucket and profile.
// Never infer a production target or pass a book-supplied storage endpoint.
export async function developmentBucket(
  book,
  account = process.env.CLOUDFLARE_ACCOUNT_ID,
  execute = run,
) {
  identifier.parse(book);
  if (!/^[a-f0-9]{32}$/.test(account ?? ""))
    throw Error("Set the development Cloudflare account ID");
  const env = { ...process.env };
  for (const key of [
    "AWS_ACCESS_KEY_ID",
    "AWS_SECRET_ACCESS_KEY",
    "AWS_SESSION_TOKEN",
    "AWS_PROFILE",
    "AWS_DEFAULT_PROFILE",
  ])
    delete env[key];
  const dir = await mkdtemp(join(tmpdir(), "sabiqah-book-view-"));
  const file = join(dir, "public-object");
  const prefix = "public-corpora/" + book + "/";
  async function operation(name, key, args) {
    if (!key.startsWith(prefix) || key.includes(".."))
      throw Error("Unexpected development object key");
    try {
      const { stdout } = await execute(
        "aws",
        [
          "s3api",
          name,
          "--bucket",
          "sabiqah-assets-dev",
          "--key",
          key,
          "--endpoint-url",
          `https://${account}.r2.cloudflarestorage.com`,
          "--profile",
          "sabiqah-r2-dev",
          "--region",
          "auto",
          "--no-cli-pager",
          "--output",
          "json",
          ...args,
        ],
        { env },
      );
      return JSON.parse(stdout);
    } catch (error) {
      if (
        name === "get-object" &&
        /\((NoSuchKey|404|NotFound)\)/.test(error.stderr ?? "")
      )
        return null;
      if (
        name === "put-object" &&
        /\((PreconditionFailed|412)\)/.test(error.stderr ?? "")
      )
        return null;
      throw Error(
        "Development R2 " +
          name +
          " failed; inspect the AWS CLI configuration and access",
      );
    }
  }
  return {
    async get(key) {
      const object = await operation("get-object", key, [file]);
      if (!object) return null;
      const bytes = Uint8Array.from(await readFile(file)).buffer;
      const text = () =>
        new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
          bytes,
        );
      return {
        etag: object.ETag,
        arrayBuffer: async () => bytes,
        text: async () => text(),
        json: async () => JSON.parse(text()),
      };
    },
    async put(key, body, { onlyIf }) {
      const condition = onlyIf.etagMatches
        ? ["--if-match", onlyIf.etagMatches]
        : ["--if-none-match", "*"];
      await writeFile(file, body);
      return operation("put-object", key, ["--body", file, ...condition]);
    },
    async dispose() {
      await unlink(file).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
      await rmdir(dir);
    },
  };
}
