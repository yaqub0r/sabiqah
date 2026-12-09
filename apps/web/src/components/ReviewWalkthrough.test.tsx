// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TranslationApproval } from "./TranslationApproval";
import { useReviewWalkthrough } from "./ReviewWalkthrough";

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function fixture() {
  const guide = useReviewWalkthrough();
  return (
    <>
      <button onClick={() => guide.check(() => {})}>Start correction</button>
      <button onClick={guide.replay}>Replay</button>
      {guide.panel}
    </>
  );
}
const Fixture = fixture;
function responses(completed = false) {
  return vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "PUT") completed = true;
    return { ok: true, json: async () => ({ version: 1, completed }) };
  });
}

describe("reviewer walkthrough", () => {
  it("does not fetch or interrupt ordinary reading; dismissal cancels the action and restores focus", async () => {
    const fetchMock = responses();
    vi.stubGlobal("fetch", fetchMock);
    const onChange = vi.fn();
    render(<TranslationApproval itemId="entry-one" onChange={onChange} />);
    expect(fetchMock).not.toHaveBeenCalled();
    const button = screen.getByRole("button", {
      name: "Approve this translation",
    });
    button.focus();
    fireEvent.click(button);
    await screen.findByRole("dialog", {
      name: "Read the text and its evidence",
    });
    fireEvent.click(screen.getByRole("button", { name: "Dismiss for now" }));
    await waitFor(() => expect(document.activeElement).toBe(button));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.every(([, init]) => !init?.method)).toBe(true);
  });
  it("saves versioned completion without submitting the pending approval and permits replay", async () => {
    const fetchMock = responses();
    vi.stubGlobal("fetch", fetchMock);
    render(<Fixture />);
    fireEvent.click(screen.getByRole("button", { name: "Start correction" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(/private reading progress/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Finish walkthrough" }));
    await screen.findByRole("status");
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/reviewer/walkthrough",
      expect.objectContaining({ method: "PUT", body: '{"version":1}' }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Replay" }));
    expect(
      screen.getByRole("dialog", { name: "Read the text and its evidence" }),
    ).toBeTruthy();
    fireEvent(
      screen.getByRole("dialog"),
      new Event("cancel", { cancelable: true }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Start correction" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("keeps an unsaved tutorial open and blocks actions on a session or network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    render(<Fixture />);
    fireEvent.click(screen.getByRole("button", { name: "Start correction" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Offline");
    fireEvent.click(screen.getByRole("button", { name: "Replay" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Finish walkthrough" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});
