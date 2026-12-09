import { useEffect, useId, useRef, useState } from "react";

// Bump together with the server version when the tutorial materially changes.
const VERSION = 1;
const endpoint = "/api/reviewer/walkthrough";
const steps = [
  {
    title: "Read the text and its evidence",
    content:
      "English appears on the left and Arabic on the right on wide screens; on small screens, the paired text stacks. Compare both languages, then inspect provenance, workflow history, editorial decisions, and unresolved findings. Machine checks and tutorial completion do not establish scholarly accuracy.",
  },
  {
    title: "Reading and approval mean different things",
    content:
      "Mark as read saves your private reading progress. Approve this translation records your scholarly judgment about this exact translation and contributes to the public approval count. Read the Arabic, English, and evidence before approving. Approval does not resolve findings, change the text, or grant publication authority. You can withdraw your approval.",
  },
  {
    title: "Correct text or report a passage",
    content:
      "A correction proposes new wording with a rationale and evidence for review through a pull request. It does not directly overwrite the canonical book. To flag a problem without proposing a full correction, select Arabic or English text and choose Report selected text. The report includes the selected passage, context, and your explanation and becomes a GitHub issue for triage.",
  },
];

export function useReviewWalkthrough() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const titleId = useId();

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
      heading.current?.focus();
    } else if (dialog.current?.open) {
      dialog.current.close();
      trigger.current?.focus();
    }
  }, [open]);
  useEffect(() => {
    if (open) heading.current?.focus();
  }, [step, open]);

  function replay() {
    trigger.current = document.activeElement as HTMLElement;
    setStep(0);
    setError("");
    setNotice("");
    setOpen(true);
  }

  async function check(action: () => void) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    trigger.current = document.activeElement as HTMLElement;
    try {
      const response = await fetch(endpoint, { credentials: "same-origin" });
      const body = await response.json();
      if (
        !response.ok ||
        body.version !== VERSION ||
        typeof body.completed !== "boolean"
      )
        throw new Error(
          "Reviewer guidance could not be loaded. Check your session and try again.",
        );
      if (!mounted.current) return;
      if (body.completed) action();
      else {
        setStep(0);
        setOpen(true);
      }
    } catch (caught) {
      if (mounted.current)
        setError(
          caught instanceof Error
            ? caught.message
            : "Reviewer guidance could not be loaded.",
        );
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function complete() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: VERSION }),
      });
      const body = await response.json();
      if (!response.ok || body.version !== VERSION || body.completed !== true)
        throw new Error(
          "Completion could not be saved. Check your session and try again.",
        );
      if (!mounted.current) return;
      setOpen(false);
      setNotice(
        "Walkthrough complete. Choose your review action when you are ready; nothing has been submitted.",
      );
    } catch (caught) {
      if (mounted.current)
        setError(
          caught instanceof Error
            ? caught.message
            : "Completion could not be saved.",
        );
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const panel = (
    <>
      {!open && error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <dialog
        ref={dialog}
        className="review-walkthrough"
        aria-labelledby={titleId}
        onKeyDown={(event) => {
          if (event.key === "Escape") event.stopPropagation();
          if (event.key !== "Tab") return;
          const controls = [
            ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "button:not(:disabled)",
            ),
          ];
          const first = controls[0];
          const last = controls.at(-1);
          if (
            event.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === heading.current)
          ) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        onCancel={(event) => {
          event.preventDefault();
          if (!busy) setOpen(false);
        }}
      >
        <p className="eyebrow">
          Reviewer walkthrough · {step + 1} of {steps.length}
        </p>
        <h2 id={titleId} ref={heading} tabIndex={-1}>
          {steps[step]!.title}
        </h2>
        <p>{steps[step]!.content}</p>
        <p className="protected-note">
          Public reading is always available. You can replay this walkthrough
          from the review controls.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="walkthrough-actions">
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => setOpen(false)}
          >
            Dismiss for now
          </button>
          {step > 0 && (
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => setStep(step - 1)}
            >
              Back
            </button>
          )}
          {step < steps.length - 1 ? (
            <button
              type="button"
              className="button"
              onClick={() => setStep(step + 1)}
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={complete}
            >
              {busy ? "Saving…" : "Finish walkthrough"}
            </button>
          )}
        </div>
      </dialog>
    </>
  );
  return { check, replay, busy, panel };
}

export function ReviewWalkthroughLink() {
  const guide = useReviewWalkthrough();
  return (
    <>
      <button type="button" className="button secondary" onClick={guide.replay}>
        Review walkthrough
      </button>
      {guide.panel}
    </>
  );
}
