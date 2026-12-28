// The 3D viewport (section 9.3): every part of the current phase or step as a box (or a
// cylinder) with edges, picking that respects the section plane, selection outlines and tints,
// explode, standard views, an orthographic toggle and a view cube. The <Canvas> and the camera
// controls stay mounted across model reloads, so an edit never moves the camera.
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { CameraControls, CameraControlsImpl, Edges, GizmoHelper, GizmoViewcube, Html, Outlines } from "@react-three/drei";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { useWb, type Section } from "../store.ts";
import { reportViewerError } from "../errors.ts";
import { css } from "../theme.ts";
import { useFmt } from "../fmt.ts";
import { Popover } from "../components/Popover.tsx";
import { fmtPartSize } from "../../core/query.ts";
import { extent } from "../../core/geometry.ts";
import type { Box, Cutout, Outline, Resolved, ResolvedPart, View } from "../../core/model/types.ts";
import { layoutDims } from "../../core/drawings/dims.ts";
import { placeBeside } from "../place.ts";
import { faceShape } from "../../core/cutouts.ts";
import { lookAxis, projectBox, worldPoint } from "../../core/drawings/view-mapping.ts";

type Vec3 = [number, number, number];

/** What the keyboard and the tests can ask of the viewport. */
export const viewportApi: {
  standardView?: (n: 1 | 2 | 3 | 4 | 5, animate?: boolean) => void;
  frame?: () => void;
  /** Puts the camera at an eye point looking at a target (model coordinates), with a field of view in degrees. */
  lookAt?: (eye: Vec3, target: Vec3, fov?: number) => void;
  controls?: CameraControls | null;
} = {};

// ---------- colours from the theme ----------

type Palette = Record<"bg" | "wood" | "raw" | "face" | "hardwood" | "pine" | "metal" | "edge" | "wall" | "wallEdge" | "select" | "step" | "fabric" | "grid1" | "grid2" | "ink" | "dim", string>;

function readPalette(): Palette {
  const v = (n: string, fb: string) => css(n) || fb;
  return {
    bg: v("--viewport-bg", "#e9eded"), wood: v("--wood", "#ddb987"), raw: v("--raw-3d", "#c9a674"), face: v("--face", "#e8cc9c"),
    hardwood: v("--hardwood", "#b98a52"), pine: v("--pine", "#ecdcb6"), metal: v("--metal", "#8d979c"), edge: v("--edge", "#5a4220"),
    wall: v("--wallface", "#eff2f2"), wallEdge: v("--ink-faint", "#8a979d"), select: v("--hl-select", "#e2531b"), step: v("--hl-step", "#2f8f6a"),
    fabric: v("--fabric-1", "#8a9ca7"), grid1: v("--rule-strong", "#b9c4c7"), grid2: v("--rule", "#d2dadc"), ink: v("--ink", "#1c2529"),
    dim: v("--dim", "#2b5d8c"),
  };
}

function usePalette(): Palette {
  const theme = useWb((s) => s.theme);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => setTick((t) => t + 1);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(readPalette, [theme, tick]);
}

function partColor(p: ResolvedPart, pal: Palette): string {
  if (p.kind === "hardware") return pal.metal;
  if (p.kind === "context") return p.color ?? (p.role === "contents" ? pal.fabric : p.role === "fixture" ? pal.metal : pal.wall);
  const m = p.materialDef;
  if (!m) return pal.wood;
  if (m.color) return m.color;
  if (m.type === "sheet") {
    if (m.finish !== "none") return pal.wood;
    return p.finishApplied && p.finishApplied !== "none" ? pal.face : pal.raw;
  }
  return m.finish === "none" ? pal.pine : pal.hardwood;
}

// ---------- geometry helpers ----------

const centreOf = (b: Box): Vec3 => [(b.x[0] + b.x[1]) / 2, (b.y[0] + b.y[1]) / 2, (b.z[0] + b.z[1]) / 2];
const sizeOf = (b: Box): Vec3 => [b.x[1] - b.x[0], b.y[1] - b.y[0], b.z[1] - b.z[0]];

/** The plane that keeps `axis < at` (or `axis > at` when flipped); three.js clips the negative side. */
export function sectionPlane(s: Section, plane = new THREE.Plane()): THREE.Plane {
  const n = new THREE.Vector3(s.axis === "x" ? 1 : 0, s.axis === "y" ? 1 : 0, s.axis === "z" ? 1 : 0);
  if (s.flip) plane.set(n, -s.at);
  else plane.set(n.negate(), s.at);
  return plane;
}

type Entry = { part: ResolvedPart; box: Box; ghost: boolean };

/** What the scene shows at the current phase or step, with explode offsets. */
function sceneEntries(r: Resolved, phase: string, step: string | null): { entries: Entry[]; centre: Vec3; extentBox: Box | null } {
  let state;
  try {
    state = r.stateAt(phase, step ?? undefined);
  } catch {
    state = r.stateAt(r.phases[r.phases.length - 1].id);
  }
  const present = new Set(state.parts.map((e) => e.part.id));
  const entries: Entry[] = [];
  for (const e of state.parts) if (e.box) entries.push({ part: e.part, box: e.box, ghost: false });
  if (step) {
    // Parts the step works on that are not installed yet (p1-bench lists the partitions) are ghosts.
    const st = r.steps.find((s) => s.id === step);
    for (const id of st?.parts ?? []) {
      if (present.has(id)) continue;
      const p = r.part(id);
      if (p?.bounds) entries.push({ part: p, box: p.bounds, ghost: true });
    }
  }
  const built = entries.filter((e) => !e.ghost && e.part.kind !== "context").map((e) => e.box);
  const ex = extent(built);
  return { entries, centre: ex ? centreOf(ex) : [0, 0, 0], extentBox: ex };
}

/** Floors are drawn except the lowest, which the grid stands in for (it is drawn at that floor's
 *  level). Landings, stair treads and the storeys above are drawn. */
function drawnFloor(p: { kind: string; role?: string }, b: Box, lowest: number): boolean {
  return p.kind === "context" && p.role === "floor" && b.y[1] > lowest + 1e-6;
}
const lowestFloor = (items: { part: { kind: string; role?: string }; box?: Box }[]): number =>
  Math.min(...items.filter((e) => e.part.kind === "context" && e.part.role === "floor" && e.box).map((e) => (e.box as Box).y[1]));

/** Explode offset of a part: (centre(part) − centre(all built parts)) × k. Context parts do not move. */
export function explodeOffset(e: { part: ResolvedPart; box: Box }, centre: Vec3, k: number): Vec3 {
  if (e.part.kind === "context" || k === 0) return [0, 0, 0];
  const c = centreOf(e.box);
  return [(c[0] - centre[0]) * k, (c[1] - centre[1]) * k, (c[2] - centre[2]) * k];
}

/** The explode factor, eased over 300 ms (instantly under prefers-reduced-motion). */
function useAnimated(target: number): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now(), v0 = from.current;
    if (reduce || v0 === target) {
      from.current = target;
      setValue(target);
      return;
    }
    let raf = 0;
    const tick = (t: number) => {
      const u = Math.min(1, (t - start) / 300);
      const e = 1 - Math.pow(1 - u, 3);
      const v = u >= 1 ? target : v0 + (target - v0) * e;
      from.current = v;
      setValue(v);
      if (u < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

// ---------- text in the scene: room-object names and dimension figures ----------

/** Draws CSS2D labels over the canvas on every frame (plain DOM, positioned by three.js). */
function Css2dLayer() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const renderer = useMemo(() => {
    const r = new CSS2DRenderer();
    Object.assign(r.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none", zIndex: "1" });
    return r;
  }, []);
  useEffect(() => {
    const host = gl.domElement.parentElement;
    host?.appendChild(renderer.domElement);
    return () => renderer.domElement.remove();
  }, [gl, renderer]);
  useEffect(() => renderer.setSize(size.width, size.height), [renderer, size]);
  useFrame(({ scene, camera }) => renderer.render(scene, camera));
  return null;
}

function SceneText({ position, text, className, testid }: { position: Vec3; text: string; className: string; testid?: string }) {
  const obj = useMemo(() => {
    const el = document.createElement("div");
    const o = new CSS2DObject(el);
    return o;
  }, []);
  obj.element.className = className;
  obj.element.textContent = text;
  if (testid) obj.element.dataset.label = testid;
  return <primitive object={obj} position={position} />;
}

// ---------- parts ----------

/** A space kept for something not chosen yet: the box's twelve edges, dashed, with no faces. */
function SpaceOutline({ e, offset, color, planes }: { e: Entry; offset: Vec3; color: string; planes: THREE.Plane[] }) {
  const c = centreOf(e.box);
  const size = sizeOf(e.box);
  const lines = useMemo(() => {
    const geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(...size));
    const material = new THREE.LineDashedMaterial({ color, dashSize: 1, gapSize: 0.6, transparent: true, opacity: 0.85, clippingPlanes: planes });
    const l = new THREE.LineSegments(geometry, material);
    l.computeLineDistances();
    l.raycast = noRaycast;
    return l;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size[0], size[1], size[2], color, planes]);
  useEffect(() => () => {
    lines.geometry.dispose();
    (lines.material as THREE.Material).dispose();
  }, [lines]);
  return <primitive object={lines} position={[c[0] + offset[0], c[1] + offset[1], c[2] + offset[2]]} />;
}

const meshes = new Map<string, THREE.Mesh>();
const noRaycast = () => null;

/**
 * One solid from several boxes (a wall in pieces around a doorway), relative to `origin`: the boxes' corners cut
 * space into a grid of cells, and a face is made wherever a filled cell meets an empty one. Coplanar faces
 * share their edges exactly, so the edge lines come out only where the surface turns a corner.
 */
export function unionGeometry(boxes: Box[], origin: Vec3): THREE.BufferGeometry {
  const axes = (["x", "y", "z"] as const).map((a) => [...new Set(boxes.flatMap((b) => [b[a][0], b[a][1]]))].sort((p, q) => p - q));
  const [xs, ys, zs] = axes;
  const filled = (i: number, j: number, k: number) => {
    if (i < 0 || j < 0 || k < 0 || i >= xs.length - 1 || j >= ys.length - 1 || k >= zs.length - 1) return false;
    const c = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, (zs[k] + zs[k + 1]) / 2];
    return boxes.some((b) => b.x[0] < c[0] && c[0] < b.x[1] && b.y[0] < c[1] && c[1] < b.y[1] && b.z[0] < c[2] && c[2] < b.z[1]);
  };
  const pos: number[] = [], nrm: number[] = [];
  const quad = (pts: Vec3[], n: Vec3) => {
    for (const idx of [0, 1, 2, 0, 2, 3]) {
      const p = pts[idx];
      pos.push(p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]);
      nrm.push(...n);
    }
  };
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) for (let k = 0; k < zs.length - 1; k++) {
    if (!filled(i, j, k)) continue;
    const [x0, x1, y0, y1, z0, z1] = [xs[i], xs[i + 1], ys[j], ys[j + 1], zs[k], zs[k + 1]];
    if (!filled(i - 1, j, k)) quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    if (!filled(i + 1, j, k)) quad([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0]);
    if (!filled(i, j - 1, k)) quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
    if (!filled(i, j + 1, k)) quad([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0]);
    if (!filled(i, j, k - 1)) quad([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], [0, 0, -1]);
    if (!filled(i, j, k + 1)) quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}

/** An outline seen from above, raised from y = from to y = to, centred on c like a box's geometry. */
function outlineGeometry(o: Outline, c: Vec3): THREE.BufferGeometry {
  const shape = new THREE.Shape(o.points.map(([x, z]) => new THREE.Vector2(x - c[0], z - c[2])));
  const h = o.to - o.from;
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -h / 2);
  g.rotateX(Math.PI / 2);   // shape x → world x, shape y → world z, extrusion → world y (top at +h/2)
  return g;
}

/**
 * A panel or board with cut-outs: its face outline (notches in it, holes inside) extruded through its thickness,
 * centred on c like a box's geometry.
 */
function cutoutGeometry(box: Box, tAxis: "x" | "y" | "z", cutouts: Cutout[], declared: Box, c: Vec3): THREE.BufferGeometry {
  const sh = faceShape(box, tAxis, cutouts, declared);
  const idx = { x: 0, y: 1, z: 2 } as const;
  const unit = (ax: "x" | "y" | "z") => new THREE.Vector3(...([0, 1, 2].map((k) => (k === idx[ax] ? 1 : 0)) as Vec3));
  const ea = unit(sh.a), eb = unit(sh.b), et = unit(tAxis);
  const sign = new THREE.Vector3().crossVectors(ea, eb).dot(et) >= 0 ? 1 : -1;   // keep the local frame right-handed
  const local = ([pa, pb]: readonly [number, number]) => new THREE.Vector2(pa - c[idx[sh.a]], sign * (pb - c[idx[sh.b]]));
  const shape = new THREE.Shape(sh.outer.map(local));
  for (const h of sh.holes) shape.holes.push(new THREE.Path(h.map(local)));
  const t = box[tAxis][1] - box[tAxis][0];
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -t / 2);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(ea, eb.clone().multiplyScalar(sign), et));
  return g;
}

function PartMesh({ e, offset, pal, planes, selected, inStep, section, union }: {
  e: Entry; offset: Vec3; pal: Palette; planes: THREE.Plane[]; selected: boolean; inStep: boolean; section: THREE.Plane | null;
  union?: Box[]; // the boxes of this part's group, drawn as one solid by this mesh
}) {
  const p = e.part;
  const c = centreOf(e.box);
  const unionKey = union ? JSON.stringify(union) : "";
  const unionGeom = useMemo(() => (union ? unionGeometry(union, c) : null), [unionKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => unionGeom?.dispose(), [unionGeom]);
  const outline = p.kind === "context" ? p.outline : undefined;
  const outlineKey = outline ? JSON.stringify(outline) : "";
  const outlineGeom = useMemo(() => (outline ? outlineGeometry(outline, c) : null), [outlineKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => outlineGeom?.dispose(), [outlineGeom]);
  const cut = (p.kind === "panel" || p.kind === "board") && p.cutouts?.length && p.sizes ? { cutouts: p.cutouts, tAxis: p.sizes.tAxis, declared: p.box } : null;
  const cutKey = cut ? JSON.stringify([cut, e.box]) : "";
  const cutGeom = useMemo(() => (cut ? cutoutGeometry(e.box, cut.tAxis, cut.cutouts, cut.declared, c) : null), [cutKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => cutGeom?.dispose(), [cutGeom]);
  const pos: Vec3 = [c[0] + offset[0], c[1] + offset[1], c[2] + offset[2]];
  const isContext = p.kind === "context";
  const isContents = isContext && p.role === "contents";
  // A fixture (a TV, an AC unit, a lantern) is solid: drawn opaque so it hides, and is hidden by, what is in front of it.
  // See-through parts are drawn without depth, so two of them can cover each other in the wrong order.
  const isFixture = isContext && p.role === "fixture";
  const translucent = e.ghost || (isContext && !isFixture) || (p.kind === "hardware" && !p.cylinder);
  const opacity = e.ghost ? 0.22 : isContents ? 0.28 : isFixture ? 1 : isContext ? (p.id.startsWith("baseboard") ? 0.55 : p.role === "floor" ? 0.85 : 0.1) : p.kind === "hardware" ? 0.45 : 1;
  const color = partColor(p, pal);
  const emissive = selected ? pal.select : inStep ? pal.step : "#000000";
  const emissiveIntensity = selected ? 0.14 : inStep ? 0.32 : 0;
  const pickable = !isContext && !e.ghost;

  const ref = (m: THREE.Mesh | null) => {
    if (m) {
      m.userData.partId = p.id;
      m.userData.ghost = e.ghost;
      meshes.set(p.id, m);
    } else if (meshes.get(p.id)?.userData.partId === p.id) {
      meshes.delete(p.id);
    }
  };

  const onClick = (ev: ThreeEvent<MouseEvent>) => {
    // three.js raycasting ignores clipping planes: skip hits on the removed side, without
    // stopping propagation, so the next part along the ray gets the click.
    if (section && section.distanceToPoint(ev.point) < 0) return;
    ev.stopPropagation();
    if (ev.delta > 4) return; // a drag that orbited the camera, not a click
    useWb.getState().select([p.id], { toggle: ev.nativeEvent.shiftKey, source: "3d" });
  };

  let geometry: ReactNode;
  let rotation: Vec3 = [0, 0, 0];
  if ((p.kind === "hardware" || p.kind === "context") && p.cylinder) {
    const cy = p.cylinder;
    geometry = <cylinderGeometry args={[cy.diameter / 2, cy.diameter / 2, cy.to - cy.from, 28]} />;
    rotation = cy.axis === "x" ? [0, 0, Math.PI / 2] : cy.axis === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0];
  } else if (outlineGeom) {
    geometry = <primitive object={outlineGeom} attach="geometry" />;
  } else if (cutGeom) {
    geometry = <primitive object={cutGeom} attach="geometry" />;
  } else if (unionGeom) {
    geometry = <primitive object={unionGeom} attach="geometry" />;
  } else {
    geometry = <boxGeometry args={sizeOf(e.box)} />;
  }

  return (
    <mesh
      ref={ref} position={pos} rotation={rotation}
      onClick={pickable ? onClick : undefined}
      raycast={pickable ? undefined : noRaycast}
      // floors first, so what stands on them is not hidden behind them; among floors the lower first, so a raised
      // surface (a lawn on the soil) always covers the one beneath it, whatever the camera angle
      renderOrder={translucent ? (isContext && p.role === "floor" ? 1.5 + Math.atan(e.box.y[1] / 12) / Math.PI : 2) : 0}
    >
      {geometry}
      <meshStandardMaterial
        color={color} emissive={emissive} emissiveIntensity={emissiveIntensity}
        roughness={0.85} metalness={p.kind === "hardware" ? 0.35 : 0}
        transparent={translucent} opacity={opacity} depthWrite={!translucent}
        clippingPlanes={planes} clipShadows side={translucent ? THREE.DoubleSide : THREE.FrontSide}
        polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1}
      />
      {(
        <Edges
          threshold={15}
          color={isContext ? pal.wallEdge : selected ? pal.select : pal.edge}
          lineWidth={selected ? 1.6 : 1}
          transparent opacity={isContext ? (p.role === "floor" ? 0.8 : 0.35) : e.ghost ? 0.4 : 0.75}
          clippingPlanes={planes}
        />
      )}
      {selected && <Outlines thickness={2.5} screenspace color={pal.select} transparent opacity={0.45} clippingPlanes={planes} />}
      {selected && (
        // Drawn again on top of everything, so a selected part stays visible behind others (a frame behind lattice).
        <mesh raycast={noRaycast} renderOrder={10}>
          {geometry}
          <meshBasicMaterial color={pal.select} transparent opacity={0.08} depthTest={false} depthWrite={false} clippingPlanes={planes} />
          <Edges threshold={15} color={pal.select} lineWidth={1.4} depthTest={false} transparent opacity={0.95} renderOrder={11} clippingPlanes={planes} />
        </mesh>
      )}
    </mesh>
  );
}

function SceneParts({ pal, plane }: { pal: Palette; plane: THREE.Plane }) {
  const r = useWb((s) => s.resolved);
  const phase = useWb((s) => s.phase);
  const step = useWb((s) => s.step);
  const selected = useWb((s) => s.selected);
  const explode = useWb((s) => s.explode);
  const section = useWb((s) => s.section);
  const showContents = useWb((s) => s.showContents);
  const showSpaces = useWb((s) => s.showSpaces);
  const showRoom = useWb((s) => s.showRoom);
  const showLabels = useWb((s) => s.showLabels);
  const k = useAnimated(explode);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    sectionPlane(section, plane);
    invalidate();
  }, [section, plane, invalidate]);

  const planesOn = useMemo(() => [plane], [plane]);
  const planes = section.enabled ? planesOn : NO_PLANES;
  if (!r) return null;
  const { entries, centre } = sceneEntries(r, phase, step);
  const stepParts = new Set(step ? r.steps.find((s) => s.id === step)?.parts ?? [] : []);
  const sel = new Set(selected);
  // Room walls that would hide the build are left out: the ones a drawing view draws as a veil
  // (the front returns and the header) and anything entirely above the built parts (the ceiling).
  const veiled = new Set(r.views.flatMap((v) => v.veil ?? []));
  const lowest = lowestFloor(entries);
  // Nothing built yet (a project that is only the room so far): leave out only what sits on top of every
  // other wall (the ceiling); a header over a doorway is still drawn.
  const builtBoxes = entries.filter((e) => e.part.kind !== "context").map((e) => e.box);
  const builtTop = builtBoxes.length ? Math.max(...builtBoxes.map((b) => b.y[1])) : null;
  const walls = entries.filter((e) => e.part.kind === "context" && e.part.role === "wall");
  const belowTop = (e: Entry) => builtTop !== null ? e.box.y[0] < builtTop
    : walls.some((w) => w !== e && w.box.y[1] > e.box.y[0] + 1e-6);
  const shown = entries.filter((e) => {
    if (e.part.kind !== "context") return true;
    if (e.part.role === "contents") return showContents;
    if (e.part.role === "space") return showSpaces;                   // a dashed outline hides nothing, so Room leaves it
    if (!showRoom) return false;
    // The grid stands in for the lowest floor. Other floors (landings, stair treads, the
    // storey above or below) are drawn.
    if (e.part.role === "floor") return drawnFloor(e.part, e.box, lowest);
    if (e.part.role === "fixture") return !veiled.has(e.part.id);   // drawn even above the build: an AC at the ceiling
    return !veiled.has(e.part.id) && belowTop(e);
  });
  // Room parts in a group are drawn as one solid by the group's first part; the rest draw nothing.
  const groups = new Map<string, Entry[]>();
  for (const e of shown) if (e.part.kind === "context" && e.part.group && e.part.role !== "space") groups.set(e.part.group, [...(groups.get(e.part.group) ?? []), e]);
  const unionOf = (e: Entry): Box[] | undefined | null => {
    const g = e.part.kind === "context" && e.part.group ? groups.get(e.part.group) : undefined;
    if (!g || g.length < 2) return undefined;
    return g[0] === e ? g.map((m) => m.box) : null;   // null: drawn by the group's first part
  };
  return (
    <group>
      {shown.filter((e) => unionOf(e) !== null).map((e) => (
        e.part.kind === "context" && e.part.role === "space"
          ? <SpaceOutline key={e.part.id} e={e} offset={explodeOffset(e, centre, k)} color={pal.ink} planes={planes} />
          : <PartMesh key={e.part.id} e={e} offset={explodeOffset(e, centre, k)} pal={pal} planes={planes}
          selected={sel.has(e.part.id)} inStep={stepParts.has(e.part.id) && !sel.has(e.part.id)}
          section={section.enabled ? plane : null} union={unionOf(e) ?? undefined} />
      ))}
      {showLabels && shown.filter((e) => labelOf(e.part) !== null && !(e.part.kind === "context" && e.part.role === "space" && filled(e, shown))).map((e) => {
        const c = centreOf(e.box), o = explodeOffset(e, centre, k);
        const y = typeof e.part.label === "string" ? e.box.y[1] : c[1];   // a chosen label sits on top of its part (an area's surface)
        return (
          <SceneText key={`label-${e.part.id}`} position={[c[0] + o[0], y + o[1], c[2] + o[2]]} text={labelOf(e.part) as string} className="vp-label" testid={e.part.id} />
        );
      })}
    </group>
  );
}
const NO_PLANES: THREE.Plane[] = [];
// The room objects the 3D view names: what the build works around, or leaves room for.
const LABELLED = new Set(["fixture", "space", "contents"]);
/** A part's 3D label: its own label text, none when label is false, else its name for a room object. */
function labelOf(p: ResolvedPart): string | null {
  if (p.label === false) return null;
  if (typeof p.label === "string") return p.label;
  return p.kind === "context" && LABELLED.has(p.role) ? p.name : null;
}
/** A space with something standing in it (a console tried in the space for one) leaves the naming to that. */
const filled = (sp: Entry, all: Entry[]) => all.some((e) => e !== sp && e.part.kind === "context" && (e.part.role === "fixture" || e.part.role === "contents")
  && (["x", "y", "z"] as const).every((a) => e.box[a][0] < sp.box[a][1] && sp.box[a][0] < e.box[a][1]));

// ---------- dimensions: the current drawing view's, placed in the scene ----------

/** The plane a view's dimensions sit on: a section's cut, else the far side of the built parts (the wall, the floor). */
function dimPlane(view: View, r: Resolved, boxes: Box[]): number {
  if (view.kind === "section" && view.cut !== undefined) return view.cut;
  const axis = lookAxis(view.look);
  const built = r.parts.filter((p) => p.kind !== "context" && p.bounds).map((p) => p.bounds as Box);
  const use = built.length ? built : boxes;
  return view.look[0] === "-" ? Math.min(...use.map((b) => b[axis][0])) : Math.max(...use.map((b) => b[axis][1]));
}

/**
 * The size of each selected part, drawn along three of its edges (length, height, depth), whatever the
 * Dimensions setting: selecting a piece is asking what it measures.
 */
function SelectedDims3D({ color }: { color: string }) {
  const r = useWb((s) => s.resolved);
  const phase = useWb((s) => s.phase);
  const step = useWb((s) => s.step);
  const selected = useWb((s) => s.selected);
  const f = useFmt();
  const built = useMemo(() => {
    if (!r || !selected.length) return null;
    const state = r.stateAt(phase, step ?? undefined);
    const boxes = state.parts.filter((e) => e.box && selected.includes(e.part.id)).map((e) => e.box as Box);
    if (!boxes.length) return null;
    const pts: number[] = [];
    const texts: { key: string; text: string; at: Vec3 }[] = [];
    boxes.forEach((b, i) => {
      const [sx, sy, sz] = sizeOf(b);
      const o = Math.max(1, 0.06 * Math.max(sx, sy, sz));        // how far the lines stand off the part
      const t = o * 0.5;                                          // tick length
      const line = (a: Vec3, c: Vec3, tick: Vec3) => {
        pts.push(...a, ...c);
        for (const e of [a, c]) pts.push(e[0] - tick[0], e[1] - tick[1], e[2] - tick[2], e[0] + tick[0], e[1] + tick[1], e[2] + tick[2]);
      };
      // Length along the bottom front edge, below it; height up the right front edge, beside it; depth along the
      // bottom right edge, beside it.
      const yb = b.y[0] - o, xr = b.x[1] + o;
      line([b.x[0], yb, b.z[1]], [b.x[1], yb, b.z[1]], [0, t, 0]);
      line([xr, b.y[0], b.z[1]], [xr, b.y[1], b.z[1]], [t, 0, 0]);
      line([xr, yb, b.z[0]], [xr, yb, b.z[1]], [t, 0, 0]);
      texts.push({ key: `${i}x`, text: f.L(sx), at: [(b.x[0] + b.x[1]) / 2, yb - o, b.z[1]] });
      texts.push({ key: `${i}y`, text: f.L(sy), at: [xr + o, (b.y[0] + b.y[1]) / 2, b.z[1]] });
      texts.push({ key: `${i}z`, text: f.L(sz), at: [xr + o, yb, (b.z[0] + b.z[1]) / 2] });
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }));
    lines.renderOrder = 12;
    lines.raycast = noRaycast;
    return { lines, texts };
  }, [r, phase, step, selected, f.display, color]);
  useEffect(() => () => {
    if (!built) return;
    built.lines.geometry.dispose();
    (built.lines.material as THREE.Material).dispose();
  }, [built]);
  if (!built) return null;
  return (
    <group>
      <primitive object={built.lines} />
      {built.texts.map((t) => <SceneText key={`seldim-${t.key}`} position={t.at} text={t.text} className="vp-dim vp-dim-sel" />)}
    </group>
  );
}

function Dims3D({ color }: { color: string }) {
  const r = useWb((s) => s.resolved);
  const phase = useWb((s) => s.phase);
  const step = useWb((s) => s.step);
  const viewId = useWb((s) => s.drawingView);
  const show = useWb((s) => s.showDims);
  const f = useFmt();
  const built = useMemo(() => {
    if (!r || !show) return null;
    const view = r.views.find((x) => x.id === viewId) ?? r.views[0];
    if (!view) return null;
    const state = r.stateAt(phase, step ?? undefined);
    const boxes = new Map(state.parts.filter((e) => e.box).map((e) => [e.part.id, e.box as Box]));
    const all = [...boxes.values()].map((b) => projectBox(b, view.look));
    if (!all.length) return null;
    const content = { u0: Math.min(...all.map((b) => b.u[0])), u1: Math.max(...all.map((b) => b.u[1])), v0: Math.min(...all.map((b) => b.v[0])), v1: Math.max(...all.map((b) => b.v[1])) };
    const s = Math.max(content.u1 - content.u0, content.v1 - content.v0) / 100;
    const c = dimPlane(view, r, [...boxes.values()]);
    const dims = layoutDims(view, (id) => boxes.get(id), content, (n) => f.L(n));
    const pts: number[] = [];
    const seg = (u0: number, v0: number, u1: number, v1: number) => pts.push(...worldPoint(view.look, u0, v0, c), ...worldPoint(view.look, u1, v1, c));
    const tick = 1.4 * s;
    const texts = dims.map((d) => {
      if (d.orient === "h") {
        seg(d.a, d.at, d.b, d.at);
        for (const x of [d.a, d.b]) { seg(x - tick / 2, d.at - tick / 2, x + tick / 2, d.at + tick / 2); seg(x, d.at - tick, x, d.at + tick); }
        return { key: d.index, text: d.text, at: worldPoint(view.look, (d.a + d.b) / 2, d.at + d.textSide * 2.2 * s, c) };
      }
      seg(d.at, d.a, d.at, d.b);
      for (const y of [d.a, d.b]) { seg(d.at - tick / 2, y - tick / 2, d.at + tick / 2, y + tick / 2); seg(d.at - tick, y, d.at + tick, y); }
      return { key: d.index, text: d.text, at: worldPoint(view.look, d.at + d.textSide * 2.2 * s, (d.a + d.b) / 2, c) };
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }));
    lines.renderOrder = 12;
    lines.raycast = noRaycast;
    return { lines, texts };
  }, [r, phase, step, viewId, show, f.display, color]);
  useEffect(() => () => {
    if (!built) return;
    built.lines.geometry.dispose();
    (built.lines.material as THREE.Material).dispose();
  }, [built]);
  if (!built) return null;
  return (
    <group>
      <primitive object={built.lines} />
      {built.texts.map((t) => (
        <SceneText key={`dim-${t.key}`} position={t.at} text={t.text} className="vp-dim" />
      ))}
    </group>
  );
}

// ---------- tooltip ----------

/** A mesh's bounding box on screen, in pixels from the canvas's top left, clamped to the canvas. */
function screenRect(m: THREE.Mesh, camera: THREE.Camera, size: { width: number; height: number }) {
  m.geometry.computeBoundingBox();
  const bb = m.geometry.boundingBox as THREE.Box3;
  m.updateWorldMatrix(true, false);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const v = new THREE.Vector3();
  for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
    v.set(x, y, z).applyMatrix4(m.matrixWorld).project(camera);
    const sx = (v.x + 1) / 2 * size.width, sy = (1 - v.y) / 2 * size.height;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  const cl = (n: number, hi: number) => Math.min(Math.max(n, 0), hi);
  return { x0: cl(x0, size.width), x1: cl(x1, size.width), y0: cl(y0, size.height), y1: cl(y1, size.height) };
}

function Tooltip() {
  const cardRef = useRef<HTMLDivElement>(null);
  const r = useWb((s) => s.resolved);
  const selected = useWb((s) => s.selected);
  const phase = useWb((s) => s.phase);
  const step = useWb((s) => s.step);
  const explode = useWb((s) => s.explode);
  const f = useFmt();
  const [, force] = useState(0);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    // the mesh positions settle after the explode animation; a frame then places the card by its measured size
    const t = setTimeout(() => { force((n) => n + 1); invalidate(); }, 350);
    return () => clearTimeout(t);
  }, [explode, phase, step, selected, invalidate]);
  if (!r || selected.length !== 1) return null;
  const p = r.part(selected[0]);
  const m = meshes.get(selected[0]);
  if (!p || !m || m.userData.ghost) return null;
  const mat = p.kind === "panel" || p.kind === "board" ? p.materialDef?.name ?? p.material : p.kind === "hardware" ? r.hardware[p.item]?.name ?? p.item : p.role;
  const phaseNo = r.phases.findIndex((x) => x.id === p.phase) + 1;
  // Placed beside the part on screen, never over it: to its right if the card fits there, else its left, else
  // below it, else above it, like a menu that opens on whichever side of its button has room.
  const place = (_el: THREE.Object3D, camera: THREE.Camera, size: { width: number; height: number }): [number, number] => {
    const rect = screenRect(m, camera, size);
    const w = cardRef.current?.offsetWidth ?? 220, h = cardRef.current?.offsetHeight ?? 110;
    return placeBeside(rect, { w, h }, size, 12, 8);
  };
  return (
    <Html calculatePosition={place} zIndexRange={[20, 10]} style={{ pointerEvents: "none" }}>
      <div className="tooltip-card" data-testid="tooltip" ref={cardRef}>
        <div className="nm">{p.name}</div>
        {p.where && <div className="wh">{p.where}</div>}
        <div className="sz">{fmtPartSize(r, p, f.display)}</div>
        <div className="mt">{mat}{phaseNo > 0 ? ` · phase ${phaseNo}` : ""}{p.kind !== "context" && p.step ? ` · ${p.step}` : ""}</div>
        {p.src && <div className="src">{p.src.file.split("/").pop()}:{p.src.line}</div>}
      </div>
    </Html>
  );
}

// ---------- camera ----------

const DIRS: Record<1 | 2 | 3 | 4 | 5, Vec3> = {
  1: [0, 0, 1], // front: from the room, looking at the back wall
  2: [0, 1, 0], // top
  3: [-1, 0, 0], // left: from the left, looking +x
  4: [1, 0, 0], // right
  5: [0.85, 0.62, 1.25], // isometric, from the front right and above
};

/** A camera view as it was left: where it looked from and at, and the orthographic zoom if it was orthographic. */
type SavedView = { pos: Vec3; target: Vec3; ortho: number | null };

function saveView(cc: CameraControls): SavedView {
  const pos = cc.getPosition(new THREE.Vector3()).toArray() as Vec3;
  const target = cc.getTarget(new THREE.Vector3()).toArray() as Vec3;
  return { pos, target, ortho: (cc.camera as THREE.OrthographicCamera).isOrthographicCamera ? cc.camera.zoom : null };
}

/** Puts a saved view back on whichever camera is current, converting the zoom between perspective and orthographic. */
function restoreView(cc: CameraControls, v: SavedView, height: number, fov: number) {
  const k = 2 * Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const t = new THREE.Vector3(...v.target);
  const dist = Math.max(1e-6, new THREE.Vector3(...v.pos).distanceTo(t));
  const isOrtho = (cc.camera as THREE.OrthographicCamera).isOrthographicCamera;
  if (isOrtho) {
    void cc.setLookAt(...v.pos, ...v.target, false);
    void cc.zoomTo(v.ortho ?? height / (dist * k), false);
  } else {
    // Saved in orthographic: the perspective distance that shows the same.
    const d = v.ortho ? height / (v.ortho * k) : dist;
    const p = new THREE.Vector3(...v.pos).sub(t).normalize().multiplyScalar(d).add(t);
    void cc.setLookAt(p.x, p.y, p.z, ...v.target, false);
  }
}

function CameraRig({ boxRef }: { boxRef: React.MutableRefObject<Box | null> }) {
  const controls = useRef<CameraControls>(null);
  const set = useThree((s) => s.set);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const mode = useWb((s) => s.camera.mode);
  const persp = useMemo(() => {
    const c = new THREE.PerspectiveCamera(35, 1, 0.5, 5000);
    c.position.set(150, 120, 220);
    return c;
  }, []);
  const ortho = useMemo(() => {
    const c = new THREE.OrthographicCamera(-1, 1, 1, -1, -5000, 10000);
    c.position.set(150, 120, 220);
    return c;
  }, []);
  // The project the camera is showing, and the last view of each project seen in this page, so switching
  // projects frames the new one (or returns to where it was left) rather than keeping the old one's camera.
  const shown = useRef<string | null>(null);
  const views = useRef(new Map<string, SavedView>());
  const dom = useThree((s) => s.gl.domElement);

  // ⌘-drag (or Ctrl-drag) pans, like a right-drag, and so does a drag with the space bar held. A capturing
  // listener on the canvas runs before camera-controls' own pointerdown handler, so the left button's action
  // is set per drag. The space bar is taken only while the pointer is over the 3D view, and never from a text
  // field, so it still scrolls the side panels and types spaces; it does not press a focused button.
  useEffect(() => {
    const { ACTION } = CameraControlsImpl;
    let space = false, over = false;
    const text = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    };
    const cursor = () => { dom.style.cursor = space && over ? "grab" : ""; };
    const onDown = (e: PointerEvent) => {
      const cc = controls.current;
      if (cc) cc.mouseButtons.left = e.metaKey || e.ctrlKey || space ? ACTION.TRUCK : ACTION.ROTATE;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || text(e.target) || (!over && !space)) return;
      e.preventDefault();
      space = e.type === "keydown";
      cursor();
    };
    const enter = () => { over = true; cursor(); };
    const leave = () => { over = false; cursor(); };
    const blur = () => { space = false; cursor(); };
    dom.addEventListener("pointerdown", onDown, { capture: true });
    dom.addEventListener("pointerenter", enter);
    dom.addEventListener("pointerleave", leave);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", blur);
    return () => {
      dom.removeEventListener("pointerdown", onDown, { capture: true });
      dom.removeEventListener("pointerenter", enter);
      dom.removeEventListener("pointerleave", leave);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", blur);
    };
  }, [dom]);

  // Switch between perspective and orthographic, keeping the view: same target, same
  // direction, and an orthographic zoom that shows what the perspective camera showed.
  useEffect(() => {
    const cc = controls.current;
    if (!cc) return;
    const target = cc.getTarget(new THREE.Vector3());
    const pos = cc.getPosition(new THREE.Vector3());
    const dist = pos.distanceTo(target);
    const halfFov = THREE.MathUtils.degToRad(persp.fov / 2);
    // camera-controls keeps its own zoom and writes it to the camera on every update, so the
    // zoom goes through zoomTo rather than onto the camera.
    if (mode === "orthographic" && cc.camera !== ortho) {
      const zoom = size.height / (2 * dist * Math.tan(halfFov));
      ortho.position.copy(pos);
      ortho.up.copy(persp.up);
      ortho.zoom = zoom;
      ortho.updateProjectionMatrix();
      cc.camera = ortho;
      set({ camera: ortho });
      void cc.zoomTo(zoom, false);
    } else if (mode === "perspective" && cc.camera !== persp) {
      const d = size.height / (2 * ortho.zoom * Math.tan(halfFov));
      const dir = pos.clone().sub(target).normalize();
      persp.position.copy(target).addScaledVector(dir, d);
      persp.zoom = 1;
      persp.updateProjectionMatrix();
      cc.camera = persp;
      set({ camera: persp });
      void cc.zoomTo(1, false);
      void cc.setLookAt(persp.position.x, persp.position.y, persp.position.z, target.x, target.y, target.z, false);
    }
    void cc.setLookAt(...(cc.camera.position.toArray() as Vec3), target.x, target.y, target.z, false);
    invalidate();
  }, [mode, ortho, persp, set, size.height, invalidate]);

  // r3f sizes only the camera it created, so both of ours are sized here, on every resize.
  useLayoutEffect(() => {
    persp.aspect = size.width / Math.max(1, size.height);
    persp.updateProjectionMatrix();
    ortho.left = -size.width / 2;
    ortho.right = size.width / 2;
    ortho.top = size.height / 2;
    ortho.bottom = -size.height / 2;
    ortho.updateProjectionMatrix();
    (persp as unknown as { manual: boolean }).manual = true;
    (ortho as unknown as { manual: boolean }).manual = true;
    invalidate();
  }, [size.width, size.height, persp, ortho, invalidate]);

  useLayoutEffect(() => {
    set({ camera: mode === "orthographic" ? ortho : persp });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const standardView = (n: 1 | 2 | 3 | 4 | 5, animate = true) => {
    const cc = controls.current, b = boxRef.current;
    if (!cc || !b) return;
    const c = centreOf(b);
    const d = DIRS[n];
    const len = Math.hypot(...d);
    const R = 300;
    void cc.setLookAt(c[0] + (d[0] / len) * R, c[1] + (d[1] / len) * R, c[2] + (d[2] / len) * R, c[0], c[1], c[2], false);
    const b3 = new THREE.Box3(new THREE.Vector3(b.x[0], b.y[0], b.z[0]), new THREE.Vector3(b.x[1], b.y[1], b.z[1]));
    const pad = Math.max(...sizeOf(b)) * 0.06;
    if (n === 5) {
      const sphere = b3.getBoundingSphere(new THREE.Sphere());
      sphere.radius *= 1.06;
      void cc.fitToSphere(sphere, animate);
    }
    else void cc.fitToBox(b3, animate, { paddingLeft: pad, paddingRight: pad, paddingTop: pad, paddingBottom: pad });
    invalidate();
  };

  const frame = () => {
    const cc = controls.current;
    if (!cc) return;
    const sel = useWb.getState().selected.map((id) => meshes.get(id)).filter((m): m is THREE.Mesh => !!m);
    const box = new THREE.Box3();
    if (sel.length) for (const m of sel) box.expandByObject(m);
    else {
      const b = boxRef.current;
      if (!b) return;
      box.set(new THREE.Vector3(b.x[0], b.y[0], b.z[0]), new THREE.Vector3(b.x[1], b.y[1], b.z[1]));
    }
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    sphere.radius = Math.max(sphere.radius * 1.15, 4);
    void cc.fitToSphere(sphere, true);
    invalidate();
  };

  useEffect(() => {
    viewportApi.standardView = standardView;
    viewportApi.frame = frame;
    viewportApi.lookAt = (eye, target, fov) => {
      const cc = controls.current;
      if (!cc) return;
      if (fov) { persp.fov = fov; persp.updateProjectionMatrix(); }
      void cc.setLookAt(eye[0], eye[1], eye[2], target[0], target[1], target[2], false);
      invalidate();
    };
    viewportApi.controls = controls.current;
    if (import.meta.env.DEV && window.__wb) window.__wb.controls = controls.current;
  });

  // A project's first model frames the isometric view; later models of the same project never move the
  // camera. Switching projects keeps the old project's view and restores the new one's, if it was seen before.
  const r = useWb((s) => s.resolved);
  useEffect(() => {
    const cc = controls.current, b = boxRef.current;
    if (!r || !b || !cc || shown.current === r.project.id) return;
    // Room to zoom out past the framed view of a large project (a backyard), however big it is.
    const radius = Math.hypot(...sizeOf(b)) / 2;
    cc.maxDistance = Math.max(2000, radius * 8);
    persp.far = Math.max(5000, cc.maxDistance + radius * 4);
    persp.updateProjectionMatrix();
    if (shown.current) views.current.set(shown.current, saveView(cc));
    shown.current = r.project.id;
    const saved = views.current.get(r.project.id);
    if (saved) restoreView(cc, saved, size.height, persp.fov);
    else standardView(5, false);
    invalidate();
  });

  return (
    <CameraControls
      ref={controls}
      makeDefault
      camera={persp}
      smoothTime={0.18}
      draggingSmoothTime={0.08}
      dollyToCursor
      dollySpeed={3.25}
      minDistance={2}
    />
  );
}

// ---------- the canvas ----------

function Scene() {
  const pal = usePalette();
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(-1, 0, 0), 40), []);
  const r = useWb((s) => s.resolved);
  const phase = useWb((s) => s.phase);
  const showRoom = useWb((s) => s.showRoom);
  const boxRef = useRef<Box | null>(null);
  const groundRef = useRef(0);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);

  // The extent used for standard views: built parts in the final phase, so views do not jump between phases.
  if (r) {
    const last = r.phases[r.phases.length - 1]?.id;
    const parts = last ? r.stateAt(last).parts : [];
    const lowest = lowestFloor(parts);
    // With the room shown, floors above or below the build (landings, stairs) are framed too.
    const framed = parts.filter((e) => e.box && (e.part.kind !== "context" || (showRoom && drawnFloor(e.part, e.box, lowest))));
    // Nothing built yet: frame the room instead.
    const room = framed.length ? framed : parts.filter((e) => e.box && e.part.kind === "context" && (e.part.role === "wall" || e.part.role === "floor"));
    const ex = last ? extent(room.map((e) => e.box as Box)) : null;
    boxRef.current = ex;
    groundRef.current = Number.isFinite(lowest) ? lowest : 0;
  }
  useEffect(() => {
    scene.background = new THREE.Color(pal.bg);
    invalidate();
  }, [pal, scene, invalidate]);

  // Test hooks (dev builds only): meshes by id, the camera, the section and part centres on screen.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = (window.__wb ??= {});
    w.meshes = meshes;
    w.section = { plane, get state() { return useWb.getState().section; } };
    Object.defineProperty(w, "camera", { configurable: true, get: () => camera });
    w.gl = gl;
    w.scene = scene;
    w.invalidate = invalidate;
    // Every part along the ray through a screen point, nearest first, ignoring the section:
    // what three.js's raycaster reports on its own (the trap that picking must filter).
    w.rayHits = (clientX: number, clientY: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, camera);
      const pickable = [...meshes.values()].filter((m) => m.userData.partId && !m.userData.ghost && r?.part(m.userData.partId)?.kind !== "context");
      return rc.intersectObjects(pickable, false).map((h) => ({ id: h.object.userData.partId as string, z: h.point.z, kept: plane.distanceToPoint(h.point) >= 0 }));
    };
    w.project = (id: string) => {
      const m = meshes.get(id);
      if (!m) return null;
      m.updateWorldMatrix(true, false);
      const v = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld).project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
    };
  }, [camera, gl, scene, plane, invalidate, size, r]);

  void phase;
  const ex = boxRef.current;
  const gridSize = ex ? Math.ceil(Math.max(ex.x[1] - ex.x[0], ex.z[1] - ex.z[0]) * 1.6 / 12) * 12 : 120;
  const gridCentre: Vec3 = ex ? [(ex.x[0] + ex.x[1]) / 2, 0, (ex.z[0] + ex.z[1]) / 2] : [0, 0, 0];

  return (
    <>
      <hemisphereLight args={["#ffffff", "#b9b2a5", 1.6]} />
      <directionalLight position={[60, 140, 120]} intensity={1.5} />
      <directionalLight position={[-120, 60, -40]} intensity={0.45} />
      <SceneParts pal={pal} plane={plane} />
      {showRoom && <gridHelper key={`${pal.grid1}${gridSize}`} args={[gridSize, gridSize / 6, pal.grid1, pal.grid2]} position={[gridCentre[0], groundRef.current + 0.01, gridCentre[2]]} raycast={noRaycast} />}
      <Tooltip />
      <Dims3D color={pal.dim} />
      <SelectedDims3D color={pal.dim} />
      <Css2dLayer />
      <CameraRig boxRef={boxRef} />
      <GizmoHelper alignment="bottom-right" margin={[62, 62]}>
        <GizmoViewcube
          color={pal.wall} textColor={pal.ink} strokeColor={pal.wallEdge} hoverColor={pal.wood} opacity={0.95}
          faces={["Right", "Left", "Top", "Bottom", "Front", "Back"]}
        />
      </GizmoHelper>
    </>
  );
}

// ---------- toolbar ----------

function Toolbar() {
  const mode = useWb((s) => s.camera.mode);
  const explode = useWb((s) => s.explode);
  const section = useWb((s) => s.section);
  const showRoom = useWb((s) => s.showRoom);
  const showLabels = useWb((s) => s.showLabels);
  const showDims = useWb((s) => s.showDims);
  const showContents = useWb((s) => s.showContents);
  const showSpaces = useWb((s) => s.showSpaces);
  const r = useWb((s) => s.resolved);
  const set = useWb((s) => s.set);
  const f = useFmt();
  const ex = r ? extent(r.parts.filter((p) => p.kind !== "context" && p.bounds).map((p) => p.bounds as Box)) : null;
  const range = ex ? ex[section.axis] : ([0, 100] as const);
  return (
    <div className="vp-tools" data-testid="vp-tools">
      <select className="ctl vp-select" aria-label="Camera" title="Perspective or orthographic  (O toggles)" data-testid="camera-mode" value={mode}
        onChange={(e) => set({ camera: { mode: e.target.value as "perspective" | "orthographic" } })}>
        <option value="perspective">Perspective</option>
        <option value="orthographic">Orthographic</option>
      </select>
      <div className="seg" role="group" aria-label="Show">
        <button type="button" aria-pressed={showRoom} title="Walls, floor and grid" onClick={() => set({ showRoom: !showRoom })}>Room</button>
        <button type="button" aria-pressed={showContents} title="Clothes, bins and other contents" onClick={() => set({ showContents: !showContents })}>Contents</button>
        <button type="button" aria-pressed={showSpaces} title="Dashed outlines of space kept for things not bought or built yet" data-testid="spaces-3d" onClick={() => set({ showSpaces: !showSpaces })}>Spaces</button>
        <button type="button" aria-pressed={showLabels} title="Name the TV, air conditioner and other room objects" onClick={() => set({ showLabels: !showLabels })}>Labels</button>
        <button type="button" aria-pressed={showDims} title="The current drawing's dimensions, placed in 3D" data-testid="dims-3d" onClick={() => set({ showDims: !showDims })}>Dimensions</button>
      </div>
      {/* Standard views, explode and the section live behind one button; it says what is on while closed. */}
      <Popover label="More" testid="vp-more" align="left" title="Standard views, explode and section"
        badge={(explode > 0 || section.enabled) && <span className="more-badge">{[section.enabled ? `cut ${section.axis}` : "", explode > 0 ? "exploded" : ""].filter(Boolean).join(" · ")}</span>}>
        {() => <>
          <div className="more-row">
            <span className="tb-label">View</span>
            {/* A menu of camera moves, not a setting: it always shows "pick" and runs the one picked. */}
            <select className="ctl" aria-label="View" title="Standard views  (1–5, F frames)" data-testid="standard-view" value=""
              onChange={(e) => {
                const v = e.target.value;
                if (v === "fit") viewportApi.frame?.();
                else if (v) viewportApi.standardView?.(Number(v) as 1 | 2 | 3 | 4 | 5);
                e.target.blur();
              }}>
              <option value="" disabled>pick…</option>
              {(["Front", "Top", "Left", "Right", "Iso"] as const).map((t, i) => <option key={t} value={String(i + 1)}>{t}  ({i + 1})</option>)}
              <option value="fit">Fit  (F)</option>
            </select>
          </div>
          <div className="more-row">
            <span className="tb-label" title="Explode  (E)">Explode</span>
            <input type="range" min={0} max={1.5} step={0.05} value={explode} aria-label="Explode" data-testid="explode"
              onChange={(e) => set({ explode: Number(e.target.value) })} />
          </div>
          <div className="more-row">
            <span className="tb-label">Section</span>
            <select className="ctl" aria-label="Section" title="Cut the model to see inside  (S toggles)" data-testid="section-axis"
              value={section.enabled ? section.axis : "off"}
              onChange={(e) => {
                const a = e.target.value;
                if (a === "off") { set({ section: { ...section, enabled: false } }); return; }
                const ax = a as "x" | "y" | "z";
                const rg = ex ? ex[ax] : ([0, 100] as const);
                const at = section.axis === ax ? section.at : Math.round(((rg[0] + rg[1]) / 2) * 16) / 16;
                set({ section: { ...section, axis: ax, at, enabled: true }, sectionSync: false });
              }}>
              <option value="off">No cut</option>
              <option value="x" title="A cut across x, the width">Cut x · width</option>
              <option value="y" title="A cut across y, the height">Cut y · height</option>
              <option value="z" title="A cut across z, front to back">Cut z · depth</option>
            </select>
          </div>
          {section.enabled && (
            <div className="more-row">
              <input type="range" min={range[0]} max={range[1]} step={1 / 16} value={section.at} aria-label="Section position"
                onChange={(e) => set({ section: { ...section, at: Number(e.target.value) }, sectionSync: false })} />
              <span className="num" style={{ fontSize: "0.72rem", minWidth: "3.6em" }}>{f.L(section.at)}</span>
              <button type="button" className="btn" title="Keep the other side" onClick={() => set({ section: { ...section, flip: !section.flip } })}>{section.flip ? "keep >" : "keep <"}</button>
            </div>
          )}
        </>}
      </Popover>
    </div>
  );
}

export function Viewport3D() {
  return (
    <div className="viewport" data-testid="viewport">
      <Canvas
        gl={{ localClippingEnabled: true, preserveDrawingBuffer: true, antialias: true }}
        frameloop="demand"
        dpr={[1, 2]}
        onCreated={({ gl }) => {
          // A lost context leaves the 3D view blank; three.js asks for it back, and the agent hears of it.
          // Unmounting the canvas also loses the context, on purpose and after it has left the page.
          gl.domElement.addEventListener("webglcontextlost", () => {
            if (!gl.domElement.isConnected) return;
            reportViewerError("webgl", "the 3D view lost its WebGL context (the GPU process restarted, or too many 3D views are open); reload if it stays blank");
          });
        }}
        onPointerMissed={(e) => {
          if (e.type === "click" && !e.shiftKey) useWb.getState().clearSelection();
        }}
      >
        <Scene />
      </Canvas>
      <Toolbar />
      <div className="vp-hint">drag to orbit · ⌘-drag, space-drag or right-drag to pan · scroll to zoom · 1–5 views · F frame</div>
    </div>
  );
}
