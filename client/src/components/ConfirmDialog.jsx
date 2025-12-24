import { useEffect } from "react";

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmText,
  cancelText,
  tone,
  onConfirm,
  onCancel
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handler = (e) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="confirm-backdrop" onClick={onCancel}>
      <div className={`confirm-dialog ${tone || "warning"}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="confirm-actions">
          <button className="ghost" type="button" onClick={onCancel}>{cancelText}</button>
          <button className="primary" type="button" onClick={onConfirm} autoFocus>{confirmText}</button>
        </div>
      </div>
    </div>
  );
}
