import { createRoot, type Root } from "react-dom/client";
import { page, userEvent } from "vitest/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TranslationApproval } from "../../apps/web/src/components/TranslationApproval";
import { ReviewWalkthroughLink } from "../../apps/web/src/components/ReviewWalkthrough";
import "../../apps/web/src/styles/global.css";

let root: Root;
beforeEach(() => {
  let completed = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: unknown, init?: RequestInit) => {
      if (init?.method === "PUT") completed = true;
      return { ok: true, json: async () => ({ version: 1, completed }) };
    }),
  );
  document.body.innerHTML =
    '<main class="shell" id="walkthrough-fixture"></main>';
  root = createRoot(document.getElementById("walkthrough-fixture")!);
  root.render(
    <>
      <h1>Review a working translation</h1>
      <p>Public reading remains available.</p>
      <ReviewWalkthroughLink />
      <TranslationApproval itemId="synthetic-entry" onChange={() => {}} />
    </>,
  );
});
afterEach(() => {
  root.unmount();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("first-review walkthrough presentation", () => {
  it("contains focus, fits the viewport, cancels, completes and replays without submitting a review", async () => {
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
    await page
      .getByRole("button", { name: "Approve this translation" })
      .click();
    await expect.element(page.getByRole("dialog")).toBeVisible();
    const dialog = document.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(dialog.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 6; i++) {
      await userEvent.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    for (let step = 0; step < 3; step++) {
      const bounds = dialog.getBoundingClientRect();
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(innerWidth);
      expect(bounds.height).toBeLessThanOrEqual(innerHeight);
      expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth + 1);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        innerWidth,
      );
      await page.screenshot({
        path: `../../.runtime/visual-qa/walkthrough-${innerWidth}-step-${step + 1}.png`,
      });
      if (step < 2)
        await page.getByRole("button", { name: "Next", exact: true }).click();
    }
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement?.textContent).toBe(
      "Approve this translation",
    );
    await page.getByRole("button", { name: "Review walkthrough" }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Finish walkthrough" }).click();
    await expect.element(page.getByRole("status")).toBeVisible();
    expect(
      vi
        .mocked(fetch)
        .mock.calls.every(([url]) => String(url).endsWith("/walkthrough")),
    ).toBe(true);
    await page.getByRole("button", { name: "Review walkthrough" }).click();
    await expect
      .element(
        page.getByRole("dialog", { name: "Read the text and its evidence" }),
      )
      .toBeVisible();
  });
});
