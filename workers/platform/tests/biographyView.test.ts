import { describe, expect, it } from "vitest";
import example from "../../../docs/book-views/v1/example/manifest.json";
import {
  biographyManifestSchema,
  parseManifest,
  sha256,
} from "../../../packages/release-model/src/bookView";
import { corpusItem, corpusJson, resolveCorpusContext } from "../src/corpus";
import { loadBookEdition } from "../src/bookEdition";

async function setup() {
  const item = '{"id":"sample-entry","humanReview":"unreviewed"}\n';
  const group = (await sha256("sample-entry")).slice(0, 2);
  const groupBytes = JSON.stringify({ "sample-entry": item });
  const index = '{"items":[]}\n';
  const ref = await sha256(index);
  const m = biographyManifestSchema.parse({
    ...example,
    book: "al-isabah",
    view: "biography",
    formatVersion: "1.1.0",
    profile: "review-corpus-5.0.0",
    corpusId: "example-corpus",
    corpusManifestSha256: "b".repeat(64),
    resources: { index: ref, summary: ref, exclusions: ref },
    itemGroups: [{ id: group, sha256: await sha256(groupBytes) }],
  });
  const prefix = "public-corpora/al-isabah/" + m.edition;
  const native =
    "public-corpora/al-isabah/view-corpora/" + m.corpusId + ".sha256";
  const bytes = JSON.stringify(m);
  const objects = new Map([
    [native, m.corpusManifestSha256],
    [prefix + "/manifest.json", bytes],
    [prefix + "/manifest.sha256", await sha256(bytes)],
    [prefix + "/item-groups/" + group + ".json", groupBytes],
    [prefix + "/index.json", index],
    [
      "public-corpora/al-isabah/view-current.json",
      JSON.stringify({
        version: 1,
        book: m.book,
        edition: m.edition,
        manifestSha256: await sha256(bytes),
        revision: crypto.randomUUID(),
      }),
    ],
  ]);
  const keys: string[] = [];
  const bucket = {
    get: async (key: string) => {
      keys.push(key);
      const value = objects.get(key);
      if (value === undefined) return null;
      const data = new TextEncoder().encode(value);
      return {
        text: async () => value,
        json: async () => JSON.parse(value),
        arrayBuffer: async () => data.buffer,
        checksums: { sha256: await crypto.subtle.digest("SHA-256", data) },
        body: new Response(value).body,
      };
    },
  } as unknown as R2Bucket;
  return { m, native, prefix, objects, keys, bucket, item, group, index };
}

describe("biography edition identity", () => {
  it("resolves a retained edition without consulting either active pointer and requires the native admission receipt", async () => {
    const { m, native, objects, keys, bucket } = await setup();
    const context = await resolveCorpusContext(bucket, m.edition);
    expect(context.id).toBe(m.corpusId);
    expect(context.pinned).toBe(true);
    expect(keys.some((key) => key.endsWith("current.json"))).toBe(false);
    objects.set(native, "c".repeat(64));
    await expect(loadBookEdition(bucket, m.book, m.edition)).rejects.toThrow(
      "Unverified biography corpus",
    );
    await expect(
      resolveCorpusContext(bucket, "does-not-exist"),
    ).rejects.toThrow();
    expect(() => parseManifest({ ...example, book: "al-isabah" })).toThrow(
      "cohort-aware",
    );
  });
  it("preserves original item bytes for approval hashes and rejects modified lookup groups", async () => {
    const { bucket, m, prefix, group, item, objects } = await setup();
    const context = await resolveCorpusContext(bucket, m.edition);
    expect(
      await (await corpusItem(bucket, context, "sample-entry"))?.text(),
    ).toBe(item);
    expect(await corpusItem(bucket, context, "unlisted-item")).toBeNull();
    objects.set(prefix + "/item-groups/" + group + ".json", "{}");
    await expect(corpusItem(bucket, context, "sample-entry")).rejects.toThrow(
      "checksum",
    );
  });
  it("streams verified bytes and only caches edition-qualified responses", async () => {
    const { bucket, m, prefix, index, objects } = await setup();
    for (const edition of [undefined, m.edition]) {
      const context = await resolveCorpusContext(bucket, edition);
      const response = await corpusJson(
        bucket,
        prefix + "/index.json",
        context,
      );
      expect(await response.text()).toBe(index);
      expect(response.headers.get("cache-control")).toBe(
        edition ? "public, max-age=300, s-maxage=3600" : "no-store",
      );
    }
    const context = await resolveCorpusContext(bucket, m.edition);
    objects.set(prefix + "/index.json", '{"changed":true}');
    await expect(
      corpusJson(bucket, prefix + "/index.json", context),
    ).rejects.toThrow("verification");
  });
});
