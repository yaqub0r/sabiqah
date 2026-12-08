import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import test from "node:test";
import { sha256 } from "../../packages/release-model/src/bookView.ts";
import { developmentBucket } from "./development.mjs";
import { current, select, stage } from "./store.mjs";

const fixture = "docs/book-views/v1/example";
const manifest = JSON.parse(await readFile(fixture + "/manifest.json", "utf8"));
const shard = await readFile(fixture + "/sections/opening.json", "utf8");
function candidate(m = manifest, section = shard) {
  return { body: JSON.stringify(m), readSection: () => section };
}
function storage() {
  const objects = new Map();
  return {
    get: async (key) => {
      const item = objects.get(key);
      return (
        item && {
          etag: item.etag,
          text: async () => item.body,
          arrayBuffer: async () => new TextEncoder().encode(item.body).buffer,
          json: async () => JSON.parse(item.body),
        }
      );
    },
    put: async (key, body, { onlyIf } = {}) => {
      const saved = objects.get(key);
      if (
        (onlyIf?.etagDoesNotMatch === "*" && saved) ||
        (onlyIf?.etagMatches && onlyIf.etagMatches !== saved?.etag)
      )
        return null;
      const item = { body, etag: crypto.randomUUID() };
      objects.set(key, item);
      return item;
    },
  };
}
test("validated declaration stages idempotently; selected and retained editions survive rejected imports", async () => {
  const bucket = storage(),
    a = manifest.edition,
    b = "example-v2",
    book = manifest.book;
  await stage(bucket, candidate());
  const first = await select(bucket, book, a, "absent");
  await stage(bucket, candidate());
  assert.deepEqual(await select(bucket, book, a, first.revision), first);
  await assert.rejects(
    stage(bucket, candidate({ ...manifest, formatVersion: "2.0.0" })),
  );
  await assert.rejects(
    stage(bucket, candidate({ ...manifest, title: "replacement" })),
    /collision/,
  );
  await assert.rejects(
    stage(bucket, candidate(manifest, shard + " ")),
    /checksum/,
  );
  await assert.rejects(
    select(bucket, book, "missing", first.revision),
    /not been imported/,
  );
  assert.deepEqual((await current(bucket, book)).selection, first);
  await stage(bucket, candidate({ ...manifest, edition: b }));
  const racing = await Promise.allSettled([
    select(bucket, book, b, first.revision),
    select(bucket, book, b, first.revision),
  ]);
  assert.deepEqual(racing.map((x) => x.status).sort(), [
    "fulfilled",
    "rejected",
  ]);
  const second = (await current(bucket, book)).selection;
  assert.equal(second.edition, b);
  const restored = await select(bucket, book, a, second.revision);
  assert.equal(restored.edition, a);
  assert.notEqual(restored.revision, first.revision);
  await assert.rejects(
    select(bucket, book, b, first.revision),
    /selection changed/,
  );
});
test("cross-section duplicates, unsupported source shapes, unsafe links and reserved route identities fail before staging", async () => {
  const section = JSON.parse(shard);
  section.entries[1].id = section.entries[0].id;
  const bytes = JSON.stringify(section);
  await assert.rejects(
    stage(
      storage(),
      candidate(
        {
          ...manifest,
          sections: [{ ...manifest.sections[0], sha256: await sha256(bytes) }],
        },
        bytes,
      ),
    ),
    /Duplicate/,
  );
  const otherSection = JSON.stringify({ ...JSON.parse(shard), id: "later" });
  const later = {
    ...manifest.sections[0],
    id: "later",
    sha256: await sha256(otherSection),
  };
  await assert.rejects(
    stage(storage(), {
      body: JSON.stringify({
        ...manifest,
        sections: [...manifest.sections, later],
      }),
      readSection: (id) => (id === "later" ? otherSection : shard),
    }),
    /Duplicate/,
  );
  for (const change of [
    { source: { ...manifest.source, release: "javascript:alert(1)" } },
    { sections: [{ ...manifest.sections[0], id: "about" }] },
    { sections: [...manifest.sections, ...manifest.sections] },
    { formatVersion: "sahih-al-bukhari-distribution-1" },
    { origin: "unknown" },
    { privateTrace: "hidden" },
  ])
    await assert.rejects(
      stage(storage(), candidate({ ...manifest, ...change })),
    );
});

test("selection rejects changed raw bytes that a forgiving UTF-8 decoder would normalize", async () => {
  const bucket = storage();
  await stage(bucket, candidate());
  const first = await select(bucket, manifest.book, manifest.edition, "absent");
  const key = `public-corpora/${manifest.book}/${manifest.edition}/sections/opening.json`;
  await bucket.put(key, "\uFEFF" + shard);
  await assert.rejects(
    select(bucket, manifest.book, manifest.edition, first.revision),
    /checksum/,
  );
  assert.deepEqual((await current(bucket, manifest.book)).selection, first);
});

test("development S3 uses the dedicated bucket and profile with conditional puts and exact readback", async () => {
  const calls = [];
  const stored = new Map();
  const execute = async (binary, args, { env }) => {
    calls.push(args);
    assert.equal(binary, "aws");
    assert.equal(args[args.indexOf("--bucket") + 1], "sabiqah-assets-dev");
    assert.equal(args[args.indexOf("--profile") + 1], "sabiqah-r2-dev");
    assert.equal(env.AWS_ACCESS_KEY_ID, undefined);
    const key = args[args.indexOf("--key") + 1];
    if (args[1] === "get-object") {
      if (!stored.has(key))
        throw Object.assign(Error(), { stderr: "(NoSuchKey)" });
      await writeFile(args.at(-1), stored.get(key));
    } else {
      if (args.includes("--if-none-match") && stored.has(key))
        throw Object.assign(Error(), { stderr: "(PreconditionFailed)" });
      stored.set(key, await readFile(args[args.indexOf("--body") + 1]));
    }
    return { stdout: JSON.stringify({ ETag: '"synthetic-etag"' }) };
  };
  const bucket = await developmentBucket(
    manifest.book,
    "a".repeat(32),
    execute,
  );
  try {
    await stage(bucket, candidate());
    const first = await select(
      bucket,
      manifest.book,
      manifest.edition,
      "absent",
    );
    const next = { ...manifest, edition: "example-next" };
    await stage(bucket, candidate(next));
    await select(bucket, manifest.book, next.edition, first.revision);
    assert(
      calls.some(
        (args) => args[args.indexOf("--if-match") + 1] === '"synthetic-etag"',
      ),
    );
    await assert.rejects(
      bucket.get("public-corpora/other/current.json"),
      /Unexpected/,
    );
  } finally {
    await bucket.dispose();
  }
});
