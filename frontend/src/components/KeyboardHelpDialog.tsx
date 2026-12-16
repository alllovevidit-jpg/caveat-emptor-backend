import { useRef } from "react";
import { useDialogFocus } from "../hooks/useMotion";

export function KeyboardHelpDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(dialogRef, true);

  const shortcuts: Array<[string, string]> = [
    ["/ or Ctrl/⌘ + K", "Open global command palette (stocks & workspaces)"],
    ["1 / 2 / 3", "Switch Screener between Cards, Table, and Heatmap views"],
    ["↑ / ↓ & Enter", "Navigate and open table rows or search results"],
    ["← / →", "Step to previous or next stock when drawer is open"],
    ["S", "Toggle watchlist star on focused table row or open drawer"],
    ["Esc", "Close active drawer, dialog, or clear search focus"],
    ["?", "Open this keyboard shortcuts guide"],
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="modal modal-help"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kbd-help-title"
      >
        <div className="modal-head">
          <div>
            <h2 id="kbd-help-title">Keyboard shortcuts</h2>
            <div className="muted small">Navigate Caveat Emptor without a mouse.</div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close keyboard shortcuts">
            ✕
          </button>
        </div>
        <ul className="kbd-list">
          {shortcuts.map(([key, desc]) => (
            <li key={key}>
              <kbd>{key}</kbd>
              <span>{desc}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
