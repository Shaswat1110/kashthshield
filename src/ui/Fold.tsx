import { useState, type ReactNode } from "react";
import { usePhone } from "./phone";

/** On a phone this is one line that opens with a tap. On a computer the content is simply there. */
export default function Fold({ title, startOpen = false, children }: { title: string; startOpen?: boolean; children: ReactNode }) {
  const phone = usePhone();
  const [open, setOpen] = useState(startOpen);
  if (!phone) return children;
  return (
    <details className="fold" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  );
}
