import { useEffect, useRef, type ReactNode } from "react";

export function ReaderDialog({
  title,
  onClose,
  drawer,
  children,
}: {
  title: string;
  onClose: () => void;
  drawer?: "left" | "right";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      const target = opener?.isConnected
        ? opener
        : document.querySelector<HTMLElement>(".reader-current");
      target?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`reader-dialog${drawer ? ` reader-drawer reader-drawer-${drawer}` : ""}`}
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key === "Escape") event.stopPropagation();
        if (event.key !== "Tab") return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            "button, input, select, textarea, a[href], summary, [tabindex]",
          ),
        ].filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.matches(":disabled") &&
            element.getClientRects().length > 0,
        );
        const first = controls[0],
          last = controls.at(-1);
        if (!first) {
          event.preventDefault();
          return;
        }
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        close.current();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
          )
            close.current();
        }
      }}
    >
      <header className="reader-dialog-header">
        <h2>{title}</h2>
        <button
          type="button"
          className="reader-icon"
          aria-label={`Close ${title.toLowerCase()}`}
          onClick={onClose}
        >
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function ReaderTabs<T extends string>({
  label,
  values,
  selected,
  onChange,
  prefix,
}: {
  label: string;
  values: readonly T[];
  selected: T;
  onChange: (value: T) => void;
  prefix: string;
}) {
  return (
    <div
      className="reader-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const current = values.indexOf(selected);
        const next =
          event.key === "ArrowRight"
            ? (current + 1) % values.length
            : event.key === "ArrowLeft"
              ? (current + values.length - 1) % values.length
              : event.key === "Home"
                ? 0
                : event.key === "End"
                  ? values.length - 1
                  : -1;
        if (next < 0) return;
        event.preventDefault();
        onChange(values[next]!);
        document.getElementById(`${prefix}-${values[next]}`)?.focus();
      }}
    >
      {values.map((value) => (
        <button
          key={value}
          id={`${prefix}-${value}`}
          type="button"
          role="tab"
          aria-selected={selected === value}
          aria-controls={`${prefix}-panel`}
          tabIndex={selected === value ? 0 : -1}
          onClick={() => onChange(value)}
        >
          {value}
        </button>
      ))}
    </div>
  );
}
