import { describe, expect, it, vi } from "vitest";
import { reviewerWalkthrough } from "../src/reviewerWalkthrough";

function database() {
  const rows = new Set<string>();
  const prepare = vi.fn((sql: string) => ({
    bind: (id: number, version: number) => ({
      first: async () =>
        rows.has(`${id}:${version}`) ? { completed_at: 123 } : null,
      run: async () => {
        expect(sql).toContain("ON CONFLICT");
        rows.add(`${id}:${version}`);
      },
    }),
  }));
  return { db: { prepare } as unknown as D1Database, rows, prepare };
}
function request(
  method = "GET",
  body?: unknown,
  origin = "https://dev.sabiqah.org",
) {
  return new Request("https://dev.sabiqah.org/api/reviewer/walkthrough", {
    method,
    headers: { origin, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
const member = { id: 7, status: "active" };

describe("member walkthrough preference", () => {
  it("isolates members and versions and stores completion idempotently", async () => {
    const { db, rows } = database();
    rows.add("7:0");
    expect(
      await (await reviewerWalkthrough(request(), db, member)).json(),
    ).toEqual({ version: 1, completed: false });
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await reviewerWalkthrough(
        request("PUT", { version: 1, memberId: 99 }),
        db,
        member,
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    expect(rows).toEqual(new Set(["7:0", "7:1"]));
    expect(
      await (await reviewerWalkthrough(request(), db, member)).json(),
    ).toEqual({ version: 1, completed: true });
    expect(
      await (
        await reviewerWalkthrough(request(), db, { ...member, id: 99 })
      ).json(),
    ).toEqual({ version: 1, completed: false });
  });
  it("rejects anonymous, inactive, cross-origin and stale-version writes", async () => {
    const { db, prepare } = database();
    for (const identity of [
      null,
      { ...member, status: "limited" },
      { ...member, status: "suspended" },
    ]) {
      expect((await reviewerWalkthrough(request(), db, identity)).status).toBe(
        403,
      );
      expect(
        (
          await reviewerWalkthrough(
            request("PUT", { version: 1 }),
            db,
            identity,
          )
        ).status,
      ).toBe(403);
    }
    expect(
      (
        await reviewerWalkthrough(
          request("PUT", { version: 1 }, "https://other.example"),
          db,
          member,
        )
      ).status,
    ).toBe(403);
    expect(
      (await reviewerWalkthrough(request("PUT", { version: 2 }), db, member))
        .status,
    ).toBe(400);
    expect(
      (await reviewerWalkthrough(request("DELETE"), db, member)).status,
    ).toBe(405);
    expect(prepare).not.toHaveBeenCalled();
  });
});
