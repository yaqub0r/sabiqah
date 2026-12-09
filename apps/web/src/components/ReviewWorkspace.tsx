import type { BookEntry, ReviewProposal } from "@sabiqah/release-model";
import { ReviewEditor } from "@sabiqah/editor";
import { useState } from "react";
import {
  ReviewWalkthroughLink,
  useReviewWalkthrough,
} from "./ReviewWalkthrough";

export function ReviewWorkspace({
  bookSlug,
  releaseId,
  entry,
}: {
  bookSlug: string;
  releaseId: string;
  entry: BookEntry;
}) {
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const guide = useReviewWalkthrough();

  function saveProposal(proposal: ReviewProposal) {
    window.localStorage.setItem(
      "sabiqah.pendingProposal",
      JSON.stringify(proposal),
    );
    setReady(true);
  }

  return (
    <>
      <ReviewWalkthroughLink />
      {guide.panel}
      {!editing && (
        <p>
          <button
            type="button"
            className="button"
            disabled={guide.busy}
            onClick={() => guide.check(() => setEditing(true))}
          >
            Start a correction
          </button>
        </p>
      )}
      {editing && (
        <ReviewEditor
          bookSlug={bookSlug}
          baseReleaseId={releaseId}
          entry={entry}
          onProposal={saveProposal}
        />
      )}
      {ready && (
        <p className="proposal-ready">
          The proposal is saved in this browser.{" "}
          <a className="button" href="/admin/cms/">
            Open the pull-request workflow
          </a>
        </p>
      )}
    </>
  );
}
