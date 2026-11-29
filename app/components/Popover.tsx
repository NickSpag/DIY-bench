// A button that opens a small panel under it; a click outside the panel or Esc closes it.
import { useEffect, useRef, useState, type ReactNode } from "react";

export function Popover({ label, title, testid, badge, align = "right", children }: {
  label: ReactNode; title: string; testid?: string; badge?: ReactNode; align?: "left" | "right";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className="more" ref={ref}>
      <button type="button" className="btn" aria-expanded={open} aria-haspopup="true" data-testid={testid} title={title} onClick={() => setOpen(!open)}>
        {label}{badge}
      </button>
      {open && <div className={`more-pop ${align}`} role="dialog" aria-label={typeof label === "string" ? label : title}>{children(() => setOpen(false))}</div>}
    </div>
  );
}
