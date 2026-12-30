import { useEffect, useRef, useState } from "react";
import { Icon } from "./bits";

export interface Toast { text: string; undo?: () => void }

/** A short message that pops up, waits, and drops away again. */
export default function ToastNote({ toast, onGone }: { toast: Toast; onGone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => {
    const timer = setTimeout(() => (leaving ? gone.current() : setLeaving(true)), leaving ? 220 : 5000);
    return () => clearTimeout(timer);
  }, [leaving]);
  return (
    <div className={leaving ? "toast leaving" : "toast"} role="status">
      <span className="toast-icon"><Icon name="check" size={16} /></span>
      <span>{toast.text}</span>
      {toast.undo && <button type="button" disabled={leaving} onClick={() => { toast.undo?.(); setLeaving(true); }}><Icon name="undo" />Undo</button>}
    </div>
  );
}
