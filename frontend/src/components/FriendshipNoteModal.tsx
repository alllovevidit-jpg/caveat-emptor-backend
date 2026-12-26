import { useEffect, useRef } from "react";
import { FRIENDSHIP_NOTE } from "../data/friendshipNote";
import { Skydiver } from "../landing/Skydiver";

const FOCUSABLE_SEL =
  'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function FriendshipNoteModal({
  open,
  onClose,
  returnFocusTo,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusTo: HTMLElement | null;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const container = cardRef.current;
    const raf = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && container) {
        const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SEL)).filter(
          (el) => el.offsetParent !== null,
        );
        if (nodes.length === 0) {
          e.preventDefault();
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !container.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
      if (returnFocusTo && returnFocusTo.isConnected) {
        window.requestAnimationFrame(() => returnFocusTo.focus());
      }
    };
  }, [open, onClose, returnFocusTo]);

  if (!open) return null;

  return (
    <div className="fn-backdrop" onClick={onClose}>
      <div
        ref={cardRef}
        className="fn-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fn-title"
        aria-describedby="fn-message"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fn-top-bar">
          <span className="fn-dot" aria-hidden="true" />
          <span className="fn-eyebrow">{FRIENDSHIP_NOTE.eyebrow}</span>
        </div>

        <div className="fn-medallion" aria-hidden="true">
          <Skydiver className="fn-mascot-svg" />
        </div>

        <h2 id="fn-title" className="fn-title">
          {FRIENDSHIP_NOTE.title}
        </h2>

        <span className="fn-rule" aria-hidden="true" />

        <div className="fn-body-wrap">
          <span className="fn-quote-mark" aria-hidden="true">&ldquo;</span>
          <p id="fn-message" className="fn-message">
            {FRIENDSHIP_NOTE.message}
          </p>
        </div>

        <button ref={closeBtnRef} type="button" className="fn-close-btn" onClick={onClose}>
          {FRIENDSHIP_NOTE.closeLabel}
        </button>
      </div>
    </div>
  );
}
