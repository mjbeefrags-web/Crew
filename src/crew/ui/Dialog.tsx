import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { coverPage } from "../../lib/graphicsBudget";
import { useDialogFocus } from "../../lib/useDialogFocus";

/**
 * Modal surface used by the cart drawer, menu sheet, size guide and the
 * product world. Focus is trapped, Escape closes, the page behind is inert,
 * and focus returns to the opener.
 */
export function Dialog({
  open,
  onClose,
  label,
  variant,
  children,
  closeLabel = "Close",
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  variant: "drawer" | "sheet" | "modal" | "full";
  children: ReactNode;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useDialogFocus(open, onClose, ref);
  // Nothing under a full-screen surface needs drawing.
  const covering = open && variant === "full";
  useEffect(() => (covering ? coverPage() : undefined), [covering]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className={`dlg dlg--${variant}`} ref={ref}>
      <button
        type="button"
        className="dlg-scrim"
        aria-label={closeLabel}
        // Pointer-only: the labelled Close button inside the panel is the
        // accessible way out, so the scrim stays out of the a11y tree.
        aria-hidden="true"
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        className="dlg-panel"
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        <button type="button" className="dlg-close" onClick={onClose}>
          {closeLabel}
        </button>
        {children}
      </div>
    </div>,
    document.getElementById("root") ?? document.body,
  );
}
