// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import example from "../../../docs/book-views/v1/example/manifest.json";
import { sha256 } from "../../../packages/release-model/src/bookView";
import { readBookPage } from "../src/bookViews";
import { renderBookPage } from "../src/bookViewHtml";
import {
  parseManifest,
  sectionSchema,
} from "../../../packages/release-model/src/bookView";
import section from "../../../docs/book-views/v1/example/sections/opening.json";

const book = "sahih-al-bukhari";
const path = "/works/" + book;
const m = { ...example, book };
function storage(values: Record<string, string>) {
  const get = vi.fn(async (key: string) =>
    key in values
      ? {
          text: async () => values[key],
          arrayBuffer: async () => new TextEncoder().encode(values[key]).buffer,
          json: async () => JSON.parse(values[key]),
        }
      : null,
  );
  return { get, bucket: { get } as unknown as R2Bucket };
}
const request = (url: string) => new Request("https://reader.example" + url);
const assets = { fetch: vi.fn() } as unknown as Fetcher;
describe("edition routing", () => {
  it("leaves unregistered books and the transition fallback intact", async () => {
    const { bucket, get } = storage({});
    expect(
      await readBookPage(request("/works/unknown/"), bucket, assets),
    ).toBeNull();
    expect(get).not.toHaveBeenCalled();
    expect(
      await readBookPage(request("/works/al-isabah/"), bucket, assets),
    ).toBeNull();
    expect(get).toHaveBeenCalledWith(
      "public-corpora/al-isabah/view-current.json",
    );
    expect(await readBookPage(request(path + "/"), bucket, assets)).toBeNull();
    expect(get).toHaveBeenCalledWith(
      "public-corpora/" + book + "/current.json",
    );
  });
  it("reaches a retained edition without reading the active pointer", async () => {
    const prefix = "public-corpora/" + book + "/" + m.edition;
    const { bucket, get } = storage({
      [prefix + "/manifest.json"]: JSON.stringify(m),
      [prefix + "/manifest.sha256"]: await sha256(JSON.stringify(m)),
    });
    const response = await readBookPage(
      new Request(request(path + "/editions/" + m.edition + "/about/"), {
        method: "HEAD",
      }),
      bucket,
      assets,
    );
    expect(response?.status).toBe(200);
    expect(response?.headers.get("x-book-edition")).toBe(m.edition);
    expect(get.mock.calls).toEqual([
      [prefix + "/manifest.json"],
      [prefix + "/manifest.sha256"],
    ]);
    expect(
      (
        await readBookPage(
          request(path + "/editions/absent/about/"),
          bucket,
          assets,
        )
      )?.status,
    ).toBe(404);
  });
  it("fails closed on malformed selections, incompatible declarations, and corrupt selected bytes", async () => {
    const prefix = "public-corpora/" + book;
    for (const [manifest, pointerHash] of [
      [m, "0".repeat(64)],
      [{ ...m, formatVersion: "2.0.0" }, null],
    ] as const) {
      const body = JSON.stringify(manifest);
      const selection = {
        version: 1,
        book,
        edition: m.edition,
        manifestSha256: pointerHash ?? (await sha256(body)),
        revision: crypto.randomUUID(),
      };
      const { bucket } = storage({
        [prefix + "/current.json"]: JSON.stringify(selection),
        [prefix + "/" + m.edition + "/manifest.json"]: body,
      });
      expect(
        (await readBookPage(request(path + "/"), bucket, assets))?.status,
      ).toBe(503);
    }
    const { bucket } = storage({ [prefix + "/current.json"]: "{}" });
    expect(
      (await readBookPage(request(path + "/"), bucket, assets))?.status,
    ).toBe(503);
  });
  it("escapes book text, retains repeated labels and renders the exact edition citation", () => {
    const manifest = parseManifest(m),
      data = sectionSchema.parse(section);
    data.entries[0].english = "<img onerror=alert(1)>";
    expect(renderBookPage(manifest, data.id, false, data)).not.toContain(
      "working translation",
    );
    const page = renderBookPage(manifest, data.id, false, data);
    expect(page).toContain("&lt;img onerror=alert(1)&gt;");
    expect(page).not.toContain("<img");
    const dom = new DOMParser().parseFromString(page, "text/html");
    const jumps = [...dom.querySelectorAll(".bukhari-jump a")].map((a) => [
      a.getAttribute("href"),
      a.textContent.trim(),
    ]);
    expect(jumps).toEqual([
      ["#sample-entry-a", "Entry 7 (1 of 2)"],
      ["#sample-entry-b", "Entry 7 (2 of 2)"],
    ]);
    expect(page).toContain(
      path + "/editions/" + m.edition + "/opening/#sample-entry-b",
    );
    data.entries[0].id = "top";
    data.entries[1].id = "top-title";
    const anchors = new DOMParser().parseFromString(
      renderBookPage(manifest, data.id, false, data),
      "text/html",
    );
    const ids = [...anchors.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(renderBookPage(manifest, "about", false)).toContain(m.attribution);
  });
});
