// The layout (section 9.1): top bar, error bar, then three panes (3D, drawing, side tabs) that
// drop to two panes under 1100 px and one tabbed pane under 700 px, for a VS Code editor half.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useWb, type PaneTab, type SideTab } from "./store.ts";
import { TopBar, showSide, stepBy } from "./components/TopBar.tsx";
import { ErrorBar } from "./components/ErrorBar.tsx";
import { CompareBar } from "./components/CompareBar.tsx";
import { Splitter } from "./components/Splitter.tsx";
import { HelpCard } from "./components/HelpCard.tsx";
import { CutListPanel } from "./panels/CutListPanel.tsx";
import { SheetsPanel } from "./panels/SheetsPanel.tsx";
import { StepsPanel } from "./panels/StepsPanel.tsx";
import { PartsPanel } from "./panels/PartsPanel.tsx";
import { ChecksPanel } from "./panels/ChecksPanel.tsx";
import { NotesPanel } from "./panels/NotesPanel.tsx";
import { DrawingPanel } from "./panels/DrawingPanel.tsx";
import { Viewport3D, viewportApi } from "./panels/Viewport3D.tsx";

const SIDE_TABS: { id: SideTab; label: string }[] = [
  { id: "cutlist", label: "Cut list" }, { id: "sheets", label: "Sheets" }, { id: "steps", label: "Steps" },
  { id: "parts", label: "Parts" }, { id: "checks", label: "Checks" }, { id: "notes", label: "Notes" },
];

type Mode = 1 | 2 | 3;
const modeFor = (w: number): Mode => (w >= 1100 ? 3 : w >= 700 ? 2 : 1);

function readSizes(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem("wb-panes") ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

// Columns can be collapsed to a thin strip: all three in the three-column layout; in the two-column one, the 3D view
// or the tabbed pane beside it ("tabs").
type PaneId = "3d" | "draw" | "side" | "tabs";
type Collapsed = Record<PaneId, boolean>;
const STRIP = "30px";
const PANE_LABEL: Record<PaneId, string> = { "3d": "3D view", draw: "Drawings", side: "Side panel", tabs: "Drawings and panels" };

function readCollapsed(): Collapsed {
  try {
    return { "3d": false, draw: false, side: false, tabs: false, ...(JSON.parse(localStorage.getItem("wb-collapsed") ?? "{}") as Partial<Collapsed>) };
  } catch {
    return { "3d": false, draw: false, side: false, tabs: false };
  }
}

/** Grid columns for the current mode and collapsed panes; undefined keeps the stylesheet's. */
function columnsFor(mode: Mode, c: Collapsed): string | undefined {
  if (mode === 3) {
    if (!c["3d"] && !c.draw && !c.side) return undefined;
    const flex: PaneId = !c.draw ? "draw" : !c["3d"] ? "3d" : "side";      // the open pane that takes up the slack
    const col = (id: PaneId, w: string) => (c[id] ? STRIP : id === flex ? "minmax(0, 1fr)" : w);
    // A splitter shows wherever it has an open pane on each side of it. With the drawings collapsed, the 3D view
    // and the side panel are split by the second one, beside the drawings' strip.
    const s1 = c["3d"] || c.draw ? "0px" : "6px", s2 = c.side || (c.draw && c["3d"]) ? "0px" : "6px";
    return `${col("3d", "var(--w3d, 38%)")} ${s1} ${col("draw", "minmax(0, 1fr)")} ${s2} ${col("side", "var(--wside, 30%)")}`;
  }
  if (mode === 2 && c.tabs) return `minmax(0, 1fr) 0px ${STRIP}`;
  if (mode === 2 && c["3d"]) return `${STRIP} 0px minmax(0, 1fr)`;
  return undefined;
}

/** Two diagonal arrows: pointing in to collapse a column, pointing out to expand it (the same for every column). */
function ArrowsIcon({ out }: { out: boolean }) {
  return (
    <svg className="pane-icon" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {out
        ? <><polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" /></>
        : <><polyline points="4 14 10 14 10 20" /><polyline points="20 10 14 10 14 4" /><line x1="14" y1="10" x2="21" y2="3" /><line x1="3" y1="21" x2="10" y2="14" /></>}
    </svg>
  );
}

/** The collapse button in an open pane, and the strip that stands in for it when collapsed: its name running
 *  down the strip, the expand icon under it. */
function PaneToggle({ id, collapsed, can, toggle }: { id: PaneId; collapsed: boolean; can: boolean; toggle: (id: PaneId) => void }) {
  if (!can) return null;
  return collapsed ? (
    <button type="button" className="pane-strip" onClick={() => toggle(id)} title={`Show the ${PANE_LABEL[id].toLowerCase()}`} aria-label={`Show the ${PANE_LABEL[id].toLowerCase()}`}>
      <span className="strip-label">{PANE_LABEL[id]}</span>
      <ArrowsIcon out />
    </button>
  ) : (
    <button type="button" className="pane-collapse" onClick={() => toggle(id)} title={`Collapse the ${PANE_LABEL[id].toLowerCase()}`} aria-label={`Collapse the ${PANE_LABEL[id].toLowerCase()}`}>
      <ArrowsIcon out={false} />
    </button>
  );
}

function SidePanel({ tab }: { tab: SideTab }): ReactNode {
  switch (tab) {
    case "cutlist": return <CutListPanel />;
    case "sheets": return <SheetsPanel />;
    case "steps": return <StepsPanel />;
    case "parts": return <PartsPanel />;
    case "checks": return <ChecksPanel />;
    case "notes": return <NotesPanel />;
  }
}

function TabButton({ id, label, active, onClick, count, bad }: { id: string; label: string; active: boolean; onClick: () => void; count?: number; bad?: boolean }) {
  return (
    <button type="button" role="tab" className="tab" aria-selected={active} data-tab={id} onClick={onClick}>
      {label}{count !== undefined && count > 0 && <span className={`count${bad ? " bad" : ""}`}>{count}</span>}
    </button>
  );
}

function useIssueCount(): { n: number; bad: boolean } {
  const r = useWb((s) => s.resolved);
  const err = useWb((s) => s.error);
  if (!r) return { n: err ? 1 : 0, bad: !!err };
  const e = r.issues.filter((i) => i.severity === "error").length + (err ? 1 : 0);
  const w = r.issues.filter((i) => i.severity === "warning").length;
  return { n: e + w, bad: e > 0 };
}

function Workspace() {
  const ref = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>(() => modeFor(window.innerWidth));
  const [sizes, setSizes] = useState<Record<string, number>>(readSizes);
  const [collapsedAll, setCollapsed] = useState<Collapsed>(readCollapsed);
  const sideTab = useWb((s) => s.sideTab);
  const paneTab = useWb((s) => s.paneTab);
  const issues = useIssueCount();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setMode(modeFor(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const save = useCallback(() => {
    try {
      localStorage.setItem("wb-panes", JSON.stringify(sizes));
    } catch {
      // storage blocked: sizes last for this page only
    }
  }, [sizes]);
  const fraction = (clientX: number) => {
    const b = (ref.current as HTMLDivElement).getBoundingClientRect();
    return Math.min(0.8, Math.max(0.12, (clientX - b.left) / b.width));
  };

  // What the tab strip shows in the narrower layouts, and which pane is visible.
  const stripTabs: { id: PaneTab; label: string }[] =
    mode === 3 ? [] : [...(mode === 1 ? [{ id: "3d" as PaneTab, label: "3D" }] : []), { id: "drawing", label: "Drawing" }, ...SIDE_TABS];
  let active: PaneTab = paneTab;
  if (mode === 2 && active === "3d") active = "drawing";
  // A drawings column collapsed in the wide layout stays out of the way here too: the tabbed pane opens on the side tab.
  if (mode === 2 && active === "drawing" && collapsedAll.draw) active = sideTab;
  const show3d = mode !== 1 || active === "3d";
  const showDraw = mode === 3 || active === "drawing";
  const showSidePane = mode === 3 || (active !== "3d" && active !== "drawing");
  const sideShown: SideTab = mode === 3 ? sideTab : (active !== "3d" && active !== "drawing" ? active : sideTab);

  // Which panes can collapse in this mode, and which are collapsed (at least one stays open).
  const can = (id: PaneId) => (mode === 3 ? id !== "tabs" : mode === 2 && (id === "3d" || id === "tabs"));
  // The rightmost column keeps its state across layouts: the side panel collapsed in three columns is the tabbed
  // pane collapsed in two, and the other way round. With the 3D view collapsed too, the tabbed pane stays open.
  const collapsed: Collapsed = {
    "3d": can("3d") && collapsedAll["3d"], draw: can("draw") && collapsedAll.draw, side: can("side") && collapsedAll.side,
    tabs: can("tabs") && collapsedAll.side && !collapsedAll["3d"],
  };
  const toggle = (pane: PaneId) => setCollapsed((c) => {
    const id: PaneId = pane === "tabs" ? "side" : pane;
    const next = { ...c, [id]: !c[id] };
    if (mode === 3 && next["3d"] && next.draw && next.side) return c;
    if (mode === 2 && next["3d"] && next.side) return c;
    try {
      localStorage.setItem("wb-collapsed", JSON.stringify(next));
    } catch {
      // storage blocked: the layout lasts for this page only
    }
    return next;
  });
  const columns = columnsFor(mode, collapsed);

  const style = {
    ...(columns ? { gridTemplateColumns: columns } : {}),
    "--w3d": `${(sizes.w3d ?? 0.36) * 100}%`,
    "--wside": `${(sizes.wside ?? 0.3) * 100}%`,
    "--w3d2": `${(sizes.w3d2 ?? 0.46) * 100}%`,
  } as React.CSSProperties;

  return (
    <div ref={ref} className={`workspace mode-${mode}${collapsed.tabs ? " tabs-collapsed" : ""}`} style={style} data-mode={mode} data-testid="workspace">
      {mode === 2 && !collapsed.tabs && <PaneToggle id="tabs" collapsed={false} can toggle={toggle} />}
      <div className="tabstrip tabs" role="tablist">
        {stripTabs.map((t) => (
          <TabButton key={t.id} id={t.id} label={t.label} active={t.id === active}
            count={t.id === "checks" ? issues.n : undefined} bad={issues.bad}
            onClick={() => {
              if (t.id === "drawing" && collapsedAll.draw) toggle("draw");   // asking for the drawings opens their column again
              useWb.setState(t.id === "3d" || t.id === "drawing" ? { paneTab: t.id } : { paneTab: t.id, sideTab: t.id });
            }} />
        ))}
      </div>
      <section className="pane pane-3d" data-off={!show3d} data-collapsed={collapsed["3d"]} aria-label="3D view">
        <PaneToggle id="3d" collapsed={collapsed["3d"]} can={can("3d")} toggle={toggle} />
        <Viewport3D />
      </section>
      <Splitter className="split-1"
        onMove={(x) => setSizes((s) => (mode === 3 ? { ...s, w3d: Math.min(fraction(x), 0.98 - (s.wside ?? 0.3) - 0.15) } : { ...s, w3d2: fraction(x) }))}
        onDone={save} />
      <section className="pane pane-draw" data-off={!showDraw} data-collapsed={collapsed.draw || collapsed.tabs} aria-label="Drawings">
        <PaneToggle id="draw" collapsed={collapsed.draw} can={can("draw")} toggle={toggle} />
        {collapsed.tabs && <PaneToggle id="tabs" collapsed can toggle={toggle} />}
        <DrawingPanel />
      </section>
      <Splitter className="split-2"
        onMove={(x) => setSizes((s) => ({ ...s, wside: Math.min(Math.max(0.15, 1 - fraction(x)), collapsed.draw ? 0.8 : 0.98 - (s.w3d ?? 0.36) - 0.15) }))}
        onDone={save} />
      <section className="pane pane-side" data-off={!showSidePane} data-collapsed={collapsed.side || collapsed.tabs} aria-label="Side panel">
        <PaneToggle id="side" collapsed={collapsed.side} can={can("side")} toggle={toggle} />
        {collapsed.tabs && <PaneToggle id="tabs" collapsed can toggle={toggle} />}
        {mode === 3 && (
          <div className="pane-head">
            <div className="tabs" role="tablist">
              {SIDE_TABS.map((t) => (
                <TabButton key={t.id} id={t.id} label={t.label} active={t.id === sideTab}
                  count={t.id === "checks" ? issues.n : undefined} bad={issues.bad}
                  onClick={() => showSide(t.id)} />
              ))}
            </div>
          </div>
        )}
        <div className="pane-body" data-side={sideShown}>
          <SidePanel tab={sideShown} />
        </div>
      </section>
    </div>
  );
}

const typing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
};

function useKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const s = useWb.getState();
      const k = e.key;
      if (k >= "1" && k <= "5") viewportApi.standardView?.(Number(k) as 1 | 2 | 3 | 4 | 5);
      else if (k === "o" || k === "O") s.set({ camera: { mode: s.camera.mode === "perspective" ? "orthographic" : "perspective" } });
      else if (k === "f" || k === "F") viewportApi.frame?.();
      else if (k === "e" || k === "E") s.set({ explode: s.explode > 0 ? 0 : 1 });
      else if (k === "s" || k === "S") s.set({ section: { ...s.section, enabled: !s.section.enabled } });
      else if (k === "[") stepBy(-1);
      else if (k === "]") stepBy(1);
      else if (k === "Escape") {
        if (s.help) s.set({ help: false });
        else if (s.selected.length) s.clearSelection();
        else if (s.step) s.setStep(null);   // a second Esc lets go of the step too
      } else if (k === "?") s.set({ help: !s.help });
      else return;
      e.preventDefault();
    };
    // Shift-click adds to the selection; stop it from also selecting text in tables and drawings.
    const onDown = (e: MouseEvent) => {
      if (e.shiftKey && (e.target as Element | null)?.closest?.("[data-part]")) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, []);
}

// The browser tab names the project, so several open viewers can be told apart.
function useDocumentTitle() {
  const title = useWb((s) => s.resolved?.project.title);
  useEffect(() => {
    document.title = title ? `DIY-bench: ${title}` : "DIY-bench";
  }, [title]);
}

export function App() {
  useKeys();
  useDocumentTitle();
  const help = useWb((s) => s.help);
  return (
    <div className="app">
      <TopBar />
      <ErrorBar />
      <CompareBar />
      <Workspace />
      {help && <HelpCard />}
    </div>
  );
}
