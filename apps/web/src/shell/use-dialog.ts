import { useEffect, useRef } from 'react';
/** A native modal dialog: focus trap, Escape and focus return come from the browser. */
export function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return { ref, onClose, onClick: (e: { target: EventTarget }) => { if (e.target === ref.current) onClose(); } };
}
