import { json } from "./http";
import { isSameOrigin } from "./translationReviews";

// Bump together with the content version in ReviewWalkthrough.tsx.
export const WALKTHROUGH_VERSION = 1;

export async function reviewerWalkthrough(
  request: Request,
  db: D1Database,
  member: { id: number; status: string } | null,
): Promise<Response> {
  if (!member || member.status !== "active")
    return json({ error: "Active reviewer access required" }, { status: 403 });
  if (request.method === "GET") {
    const row = await db
      .prepare(
        "SELECT completed_at FROM reviewer_walkthroughs WHERE member_id = ? AND version = ?",
      )
      .bind(member.id, WALKTHROUGH_VERSION)
      .first();
    return json({ version: WALKTHROUGH_VERSION, completed: row !== null });
  }
  if (request.method !== "PUT")
    return json({ error: "Method not allowed" }, { status: 405 });
  if (!isSameOrigin(request))
    return json({ error: "Same-origin request required" }, { status: 403 });
  const body = (await request.json().catch(() => null)) as {
    version?: unknown;
  } | null;
  if (body?.version !== WALKTHROUGH_VERSION)
    return json(
      { error: "Refresh the page for the current walkthrough." },
      { status: 400 },
    );
  await db
    .prepare(
      "INSERT INTO reviewer_walkthroughs (member_id, version) VALUES (?, ?) ON CONFLICT (member_id, version) DO NOTHING",
    )
    .bind(member.id, WALKTHROUGH_VERSION)
    .run();
  return json({ version: WALKTHROUGH_VERSION, completed: true });
}
