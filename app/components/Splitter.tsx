// A vertical splitter between two panes. While dragged it reports where its own left and right edges
// should now be (the pointer less where in the splitter it was grabbed), so it moves with the pointer
// rather than jumping to put an edge under it; the workspace turns that into a column size and remembers it.
import { useRef, useState } from "react";

export function Splitter({ className, onMove, onDone }: { className: string; onMove: (left: number, right: number) => void; onDone: () => void }) {
  const [dragging, setDragging] = useState(false);
  const active = useRef(false);
  const grab = useRef({ offset: 0, width: 0 });   // where in the splitter the pointer took hold, and its width
  return (
    <div
      className={`splitter ${className}${dragging ? " dragging" : ""}`}
      role="separator"
      aria-orientation="vertical"
      onPointerDown={(e) => {
        active.current = true;
        const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
        grab.current = { offset: e.clientX - b.left, width: b.width };
        setDragging(true);
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        if (!active.current) return;
        const left = e.clientX - grab.current.offset;
        onMove(left, left + grab.current.width);
      }}
      onPointerUp={(e) => {
        if (!active.current) return;
        active.current = false;
        setDragging(false);
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
        onDone();
      }}
    />
  );
}
