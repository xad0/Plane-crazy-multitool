// The 3D pictures. Geometry, sizes and colours follow desktop/src/scene.rs so both apps draw the same things.
// Axes: x right, y up, z towards the viewer. Angles are radians.
import {
  BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshPhongMaterial, Shape, Vector2, Vector3, DoubleSide, BoxGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const TAU = Math.PI * 2;
export type Vec = [number, number, number];
export type Box = [Vec, Vec];

// ── Colours ───────────────────────────────────────────────────────────────────

export type Paint = "tint" | "accent" | "light" | "metal" | "stone" | "wood" | "glass";
const FIXED: Partial<Record<Paint, string>> = { stone: "#96969e", wood: "#c49c62", metal: "#82889e" };
// How strong each paint's white highlight is, as in the desktop renderer.
const SHINE: Record<Paint, number> = { metal: 0.35, light: 0.35, stone: 0.06, wood: 0.06, glass: 0, tint: 0.2, accent: 0.2 };

/** The theme colours a picture takes; the other paints are fixed. */
export type Colours = { tint: string; accent: string; light: string };

export class Palette {
  private materials = new Map<Paint, MeshPhongMaterial>();
  private colours: Colours;
  constructor(colours: Colours) { this.colours = colours; }

  private colourOf(paint: Paint) {
    return FIXED[paint] ?? (paint === "accent" ? this.colours.accent : paint === "light" ? this.colours.light : this.colours.tint);
  }
  material(paint: Paint): MeshPhongMaterial {
    let material = this.materials.get(paint);
    if (!material) {
      material = new MeshPhongMaterial({
        color: new Color(this.colourOf(paint)), shininess: 24, specular: new Color().setScalar(SHINE[paint] * 0.55),
        ...(paint === "glass" ? { transparent: true, opacity: 0.2, depthWrite: false, side: DoubleSide } : {}),
      });
      this.materials.set(paint, material);
    }
    return material;
  }
  update(colours: Colours) {
    this.colours = colours;
    for (const [paint, material] of this.materials) material.color.set(this.colourOf(paint));
  }
  dispose() { for (const material of this.materials.values()) material.dispose(); this.materials.clear(); }
}

// ── Building blocks ───────────────────────────────────────────────────────────

const Z = new Vector3(0, 0, 1);

/** A round bar whose ends can be moved every frame. */
export class Rod {
  readonly mesh: Mesh;
  private readonly radius: number;
  constructor(geometry: BufferGeometry, material: MeshPhongMaterial, radius: number) {
    this.mesh = new Mesh(geometry, material);
    this.radius = radius;
  }
  set(from: Vec, to: Vec) {
    const along = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]), length = along.length();
    this.mesh.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
    if (length > 1e-9) this.mesh.quaternion.setFromUnitVectors(Z, along.divideScalar(length)); else this.mesh.quaternion.identity();
    this.mesh.scale.set(this.radius, this.radius, Math.max(length, 1e-6));
  }
}

export class Kit {
  readonly palette: Palette;
  private cache = new Map<string, BufferGeometry>();
  private rodGeometry: BufferGeometry;
  constructor(palette: Palette) {
    this.palette = palette;
    // Unit radius and length along z, scaled per rod.
    this.rodGeometry = new CylinderGeometry(1, 1, 1, 24, 1).rotateX(Math.PI / 2);
  }

  private geometry(key: string, make: () => BufferGeometry) {
    let geometry = this.cache.get(key);
    if (!geometry) { geometry = make(); this.cache.set(key, geometry); }
    return geometry;
  }

  rod(from: Vec, to: Vec, radius: number, paint: Paint) {
    const rod = new Rod(this.rodGeometry, this.palette.material(paint), radius);
    rod.set(from, to);
    return rod;
  }

  /** A round disc or drum facing along z, its back at `at`. */
  disc(at: Vec, radius: number, depth: number, paint: Paint) {
    const sides = Math.max(24, Math.min(64, Math.floor(radius * 24)));
    const bevel = Math.min(radius * 0.12, 0.07, depth * 0.3);
    const geometry = this.geometry(`disc|${radius.toFixed(4)}|${depth.toFixed(4)}`, () => {
      const shape = new Shape();
      shape.absarc(0, 0, radius, 0, TAU, false);
      const made = new ExtrudeGeometry(shape, {
        depth: Math.max(1e-4, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: sides,
      });
      made.translate(0, 0, bevel);
      return toCreasedNormals(made, 0.9);
    });
    const mesh = new Mesh(geometry, this.palette.material(paint));
    mesh.position.set(...at);
    return mesh;
  }

  /** A prism from `z0` up by `height`; `outline` is in the x/y plane. */
  prism(outline: Array<[number, number]>, z0: number, height: number, bevel: number, paint: Paint, key: string) {
    const b = Math.max(0, Math.min(bevel, height * 0.3));
    const geometry = this.geometry(`prism|${key}|${z0}|${height}`, () => {
      const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
      const made = new ExtrudeGeometry(shape, { depth: Math.max(1e-4, height - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 });
      made.translate(0, 0, z0 + b);
      return toCreasedNormals(made, 0.7);
    });
    return new Mesh(geometry, this.palette.material(paint));
  }

  /** A box with half sizes `half` around `centre`, edges rounded like the desktop's bevel. */
  block(centre: Vec, half: Vec, paint: Paint) {
    const thin = Math.min(...half);
    const geometry = this.geometry(`block|${half.map(h => h.toFixed(4)).join(",")}`, () => new RoundedBoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2, 2, Math.max(1e-4, thin * 0.3)));
    const mesh = new Mesh(geometry, this.palette.material(paint));
    mesh.position.set(...centre);
    return mesh;
  }

  /** A box that is rescaled every frame, with no rounded edges. */
  bar(paint: Paint) { return new Mesh(this.geometry("bar", () => new BoxGeometry(1, 1, 1)), this.palette.material(paint)); }

  dispose() { for (const geometry of this.cache.values()) geometry.dispose(); this.rodGeometry.dispose(); this.cache.clear(); }
}

// ── The finished picture ─────────────────────────────────────────────────────

export type Built = {
  root: Group;
  /** Boxes that must stay in view, in model space. */
  frame: Box[];
  /** Screen-space bounds [left, bottom, right, top] that ignore the camera angle (the tooth ring). */
  fixed?: [number, number, number, number];
  /** Extra brightness, for pictures seen face on. */
  boost?: number;
  /** Moves the parts to `turn`. */
  update(turn: number): void;
};

export type PictureSpec =
  | { kind: "ring"; teeth: number }
  | { kind: "engine"; layout: 0 | 1 | 2; cylinders: number }
  | { kind: "wheel"; size: number }
  | { kind: "pistons"; count: number; distance: number; value: number }
  | { kind: "train"; first: [number, number]; second?: [number, number] }
  | { kind: "gears"; teeth: [number, number, number] };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ── Gears ─────────────────────────────────────────────────────────────────────

const MOST_TEETH = 96, MODULE = 0.5;
const validTeeth = (n: number) => Number.isFinite(n) && n >= 1 && n <= 400;

type GearPart = { pivot: Group; centre: Vec; teeth: number };

/** A gear at `centre`; its pivot turns the whole gear. Tooth 0 points along the pivot's x axis. */
function gear(kit: Kit, root: Group, centre: Vec, teeth: number, paint: Paint): GearPart {
  const shown = clamp(teeth, 3, MOST_TEETH), radius = (teeth * MODULE) / 2, pitch = TAU / shown;
  const tooth = Math.min(radius * pitch * 0.29, radius * 0.18);
  const outline: Array<[number, number]> = [];
  for (let i = 0; i < shown; i++) {
    // Root, two tips, root. Narrow enough that meshing teeth never overlap.
    for (const [at, height] of [[-0.29, -1], [-0.13, 1], [0.13, 1], [0.29, -1]] as const) {
      const a = (i + at) * pitch, reach = radius + height * tooth;
      outline.push([reach * Math.cos(a), reach * Math.sin(a)]);
    }
  }
  const pivot = new Group();
  pivot.position.set(...centre);
  pivot.add(kit.prism(outline, -0.6, 1.2, tooth * 0.22, paint, `gear${teeth}`));
  // A raised web with holes, a hub, a shaft end and one marked hole.
  pivot.add(kit.disc([0, 0, 0.6], radius * 0.68, 0.22, paint));
  const holes = radius < 2.5 ? 3 : 5;
  for (let i = 0; i < holes; i++) {
    const a = (TAU * i) / holes;
    pivot.add(kit.disc([radius * 0.45 * Math.cos(a), radius * 0.45 * Math.sin(a), 0.8], radius * 0.12, 0.08, i === 0 ? "accent" : "metal"));
  }
  pivot.add(kit.disc([0, 0, 0.8], radius * 0.24, 0.55, "metal"));
  pivot.add(kit.disc([0, 0, 1.35], radius * 0.11, 0.2, "light"));
  root.add(pivot);
  return { pivot, centre, teeth };
}

/** Where the next gear of a chain sits and how it is turned, so the teeth mesh. `angle` points from the first gear to the second. */
export function mate(from: Vec, a: number, turn: number, b: number, angle: number) {
  const aShown = clamp(a, 3, MOST_TEETH), bShown = clamp(b, 3, MOST_TEETH);
  const distance = ((a + b) * MODULE) / 2;
  const centre: Vec = [from[0] + distance * Math.cos(angle), from[1] + distance * Math.sin(angle), from[2]];
  // How far past a tooth the contact point is, as a share of the tooth spacing.
  const passed = ((angle - turn) * aShown) / TAU;
  return { centre, other: angle + Math.PI - (0.5 - passed) * (TAU / bShown) };
}

const gearFrame = (centre: Vec, teeth: number): Box => {
  const reach = ((teeth * MODULE) / 2) * 1.2;
  return [sub(centre, [reach, reach, 0.6]), add(centre, [reach, reach, 1.5])];
};

function buildTrain(kit: Kit, first: [number, number], second?: [number, number]): Built | null {
  if (!validTeeth(first[0]) || !validTeeth(first[1])) return null;
  const root = new Group(), frame: Box[] = [];
  const origin: Vec = [0, 0, 0];
  const centre = mate(origin, first[0], 0, first[1], 0).centre;
  const driver = gear(kit, root, origin, first[0], "tint"), driven = gear(kit, root, centre, first[1], "light");
  frame.push(gearFrame(origin, first[0]), gearFrame(centre, first[1]));
  let lower: { carrier: GearPart; last: GearPart; shaft: Vec; c: number; d: number } | null = null;
  if (second && validTeeth(second[0]) && validTeeth(second[1]) && second[0] > 0 && second[1] > 0) {
    const [c, d] = second, shaft = add(centre, [0, 0, 2.2]);
    const last = mate(shaft, c, 0, d, -Math.PI / 4).centre;
    root.add(kit.rod(centre, shaft, 0.5, "metal").mesh);
    frame.push(gearFrame(shaft, c), gearFrame(last, d));
    lower = { carrier: gear(kit, root, shaft, c, "metal"), last: gear(kit, root, last, d, "tint"), shaft, c, d };
  }
  return {
    root, frame,
    update(turn) {
      driver.pivot.rotation.z = turn;
      const next = mate(origin, first[0], turn, first[1], 0).other;
      driven.pivot.rotation.z = next;
      if (lower) {
        lower.carrier.pivot.rotation.z = next; // turns with the gear behind it
        lower.last.pivot.rotation.z = mate(lower.shaft, lower.c, next, lower.d, -Math.PI / 4).other;
      }
    },
  };
}

function buildGears(kit: Kit, teeth: [number, number, number]): Built | null {
  if (!teeth.every(validTeeth)) return null;
  const root = new Group(), frame: Box[] = [], paints: Paint[] = ["tint", "metal", "light"];
  const centres: Vec[] = [[0, 0, 0]];
  for (let i = 1; i < 3; i++) centres.push(mate(centres[i - 1], teeth[i - 1], 0, teeth[i], 0).centre);
  const parts = teeth.map((count, i) => gear(kit, root, centres[i], count, paints[i]));
  centres.forEach((c, i) => frame.push(gearFrame(c, teeth[i])));
  return {
    root, frame,
    update(turn) {
      let angle = turn;
      parts[0].pivot.rotation.z = angle;
      for (let i = 1; i < 3; i++) { angle = mate(centres[i - 1], teeth[i - 1], angle, teeth[i], 0).other; parts[i].pivot.rotation.z = angle; }
    },
  };
}

// ── Wheel ─────────────────────────────────────────────────────────────────────

function buildWheel(kit: Kit, size: number): Built | null {
  if (!(size >= 2)) return null;
  const root = new Group(), spin = new Group();
  const plates = Math.min(size, 60) * 2, radius = 5, step = TAU / plates, half = radius * Math.tan(step / 2) * 0.94;
  for (let i = 0; i < plates; i++) {
    const a = i * step, paint: Paint = i === 0 ? "accent" : i % 2 === 0 ? "tint" : "light";
    const plate = kit.block([radius * Math.cos(a), radius * Math.sin(a), 0], [0.18, half, 1.4], paint);
    plate.rotation.z = a;
    spin.add(plate);
  }
  const spokes = Math.min(size, 12);
  for (let i = 0; i < spokes; i++) {
    const a = (TAU * i) / spokes;
    spin.add(kit.rod([0, 0, 0], [(radius - 0.2) * Math.cos(a), (radius - 0.2) * Math.sin(a), 0], 0.18, "metal").mesh);
  }
  spin.add(kit.disc([0, 0, -0.7], 1.1, 1.4, "metal"), kit.disc([0, 0, 0.7], 0.55, 0.3, "tint"));
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5;
    spin.add(kit.disc([0.82 * Math.cos(a), 0.82 * Math.sin(a), 0.7], 0.13, 0.14, "light"));
  }
  root.add(spin);
  return { root, frame: [[[-5.6, -5.6, -1.6], [5.6, 5.6, 1.6]]], update(turn) { spin.rotation.z = turn; } };
}

// ── Pistons ───────────────────────────────────────────────────────────────────

export const MOST_PISTONS = 8;
const BODY = 1, HEAD = 0.25;

/** A true slider and crank. All pistons together travel `distance * value`, the crank's diameter. */
export function linkage(count: number, distance: number, value: number, turn: number) {
  const n = clamp(count, 1, MOST_PISTONS), stroke = clamp(distance * value, 0, 24), radius = stroke / 2;
  // Long enough that the chain can never reach the wheel.
  const rod = 2.5 * radius + 1.5, rest = n * (BODY + HEAD), axle = rest + radius + rod;
  const pin: [number, number] = [axle + radius * Math.cos(turn), radius * Math.sin(turn)];
  const wrist = pin[0] - Math.sqrt(Math.max(0, rod * rod - pin[1] * pin[1]));
  return { extension: Math.max(0, wrist - rest) / n, wrist, pin, axle, radius, rod };
}

function buildPistons(kit: Kit, requested: number, distance: number, value: number): Built | null {
  const count = Math.min(Math.floor(requested), MOST_PISTONS);
  if (count < 1 || !(distance >= 0 && value >= 0)) return null;
  const root = new Group(), base = linkage(count, distance, value, 0);
  const wheelRadius = base.radius + 0.3, tall = Math.max(wheelRadius, 0.6);
  const frame: Box[] = [[[0, -tall, -0.9], [base.axle + wheelRadius, tall, 0.5]]];

  type Piston = { body: Mesh; bands: Mesh[]; arm: Mesh; head: Mesh };
  const pistons: Piston[] = [];
  for (let i = 0; i < count; i++) {
    const forward = i % 2 === 0;
    const body = kit.block([0, 0, 0], [BODY / 2, 0.5, 0.5], "stone");
    const bands = [0.12, BODY - 0.12].map(() => kit.block([0, 0, 0], [0.07, 0.53, 0.53], "metal"));
    const arm = kit.bar("metal"), head = kit.block([0, 0, 0], [HEAD / 2, 0.5, 0.5], forward ? "wood" : "accent");
    root.add(body, ...bands, arm, head);
    pistons.push({ body, bands, arm, head });
  }
  // The wheel sits wholly behind the plane the rod moves in.
  const wheelAt: Vec = [base.axle, 0, -0.6], wheelSpin = new Group();
  wheelSpin.position.set(...wheelAt);
  wheelSpin.add(kit.disc([0, 0, 0], wheelRadius, 0.2, "tint"), kit.disc([0, 0, 0.2], wheelRadius * 0.78, 0.06, "metal"));
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5;
    wheelSpin.add(kit.disc([wheelRadius * 0.5 * Math.cos(a), wheelRadius * 0.5 * Math.sin(a), 0.26], wheelRadius * 0.12, 0.07, "tint"));
  }
  root.add(wheelSpin, kit.rod([base.axle, 0, -0.9], [base.axle, 0, -0.2], 0.18, "metal").mesh);
  const crankPin = kit.rod([0, 0, 0], [0, 0, 1], 0.14, "accent"), connecting = kit.rod([0, 0, 0], [1, 0, 0], 0.11, "light");
  const eyes = [0, 1].map(() => [kit.disc([0, 0, 0], 0.22, 0.26, "light"), kit.disc([0, 0, 0], 0.09, 0.08, "metal")] as const);
  root.add(crankPin.mesh, connecting.mesh, ...eyes.flat());

  return {
    root, frame,
    update(turn) {
      const link = linkage(count, distance, value, turn);
      let x = 0;
      pistons.forEach((p, i) => {
        const forward = i % 2 === 0;
        const [body, arm, head] = forward ? [x, x + BODY, x + BODY + link.extension] : [x + HEAD + link.extension, x + HEAD, x];
        p.body.position.set(body + BODY / 2, 0, 0);
        [0.12, BODY - 0.12].forEach((at, k) => p.bands[k].position.set(body + at, 0, 0));
        p.arm.visible = link.extension > 0.005;
        p.arm.position.set(arm + link.extension / 2, 0, 0);
        p.arm.scale.set(Math.max(link.extension, 1e-6), 0.28, 0.28);
        p.head.position.set(head + HEAD / 2, 0, 0);
        x += BODY + HEAD + link.extension;
      });
      wheelSpin.rotation.z = turn;
      const pin: Vec = [link.pin[0], link.pin[1], 0];
      crankPin.set([pin[0], pin[1], -0.3], [pin[0], pin[1], 0.2]);
      connecting.set([link.wrist, 0, 0], pin);
      [[link.wrist, 0, 0], pin].forEach((end, k) => { eyes[k][0].position.set(end[0], end[1], -0.13); eyes[k][1].position.set(end[0], end[1], 0.13); });
    },
  };
}

// ── Engine ────────────────────────────────────────────────────────────────────

export const MOST_CYLINDERS = 16;

function buildEngine(kit: Kit, layout: 0 | 1 | 2, requested: number): Built | null {
  const cylinders = Math.min(Math.floor(requested), MOST_CYLINDERS);
  if (cylinders < 1) return null;
  const paired = layout !== 0, positions = paired ? Math.ceil(cylinders / 2) : cylinders;
  // Bank angle from straight up, towards the viewer.
  const banks = layout === 0 ? [0] : layout === 1 ? [Math.PI / 4, -Math.PI / 4] : [Math.PI / 2, -Math.PI / 2];
  const throwLength = 0.7, link = 2.2, spacing = 1.7, length = positions * spacing;
  const xOf = (position: number) => (position + 0.5) * spacing - length / 2;
  const reach = throwLength + link + 1;
  const [lowY, highY, wide] = layout === 0 ? [-1.2, reach, 1.2] : layout === 1 ? [-1.2, reach * 0.8, reach * 0.8] : [-1.2, 1.2, reach];
  const root = new Group();
  const frame: Box[] = [[[-length / 2 - 0.8, lowY, -wide], [length / 2 + 0.8, highY, wide]]];

  type Throw = { x: number; webs: Rod[]; pin: Rod; banks: Array<{ axis: Vec; beside: number; rod: Rod; piston: Rod; rings: Rod[]; bigEnd: Rod }> };
  const throws: Throw[] = [];
  for (let position = 0; position < positions; position++) {
    const x = xOf(position);
    const webs = [-0.35, 0.35].map(side => kit.rod([x + side, 0, 0], [x + side, 0, 0], 0.2, "metal"));
    const pin = kit.rod([x - 0.4, 0, 0], [x + 0.4, 0, 0], 0.18, "accent");
    root.add(...webs.map(w => w.mesh), pin.mesh, kit.rod([x - spacing / 2, 0, 0], [x - 0.35, 0, 0], 0.24, "metal").mesh, kit.rod([x + 0.35, 0, 0], [x + spacing / 2, 0, 0], 0.24, "metal").mesh);
    const perBank: Throw["banks"] = [];
    banks.forEach((bank, side) => {
      const number = paired ? position * 2 + side : position;
      if (number >= cylinders) return;
      const axis: Vec = [0, Math.cos(bank), Math.sin(bank)];
      const beside = !paired ? 0 : side === 0 ? -0.13 : 0.13;
      const entry = {
        axis, beside,
        rod: kit.rod([0, 0, 0], [1, 0, 0], 0.11, "light"),
        piston: kit.rod([0, 0, 0], [1, 0, 0], 0.58, number === 0 ? "accent" : "tint"),
        rings: [0, 1].map(() => kit.rod([0, 0, 0], [1, 0, 0], 0.61, "metal")),
        bigEnd: kit.rod([0, 0, 0], [1, 0, 0], 0.26, "light"),
      };
      const onAxis = (distance: number): Vec => add([x, 0, 0], mul(axis, distance));
      root.add(entry.rod.mesh, entry.piston.mesh, ...entry.rings.map(r => r.mesh), entry.bigEnd.mesh,
        kit.rod(onAxis(link - throwLength - 0.35), onAxis(link + throwLength + 0.55), 0.68, "glass").mesh);
      perBank.push(entry);
    });
    throws.push({ x, webs, pin, banks: perBank });
  }

  return {
    root, frame,
    update(turn) {
      throws.forEach((t, position) => {
        const angle = turn + (TAU * position) / positions;
        // Crank pin in the y/z plane, measured from straight up.
        const pin: Vec = [t.x, throwLength * Math.cos(angle), throwLength * Math.sin(angle)];
        [-0.35, 0.35].forEach((side, k) => t.webs[k].set([t.x + side, 0, 0], [t.x + side, pin[1], pin[2]]));
        t.pin.set([t.x - 0.4, pin[1], pin[2]], [t.x + 0.4, pin[1], pin[2]]);
        for (const b of t.banks) {
          // Slider and crank: the wrist stays on the cylinder axis.
          const flat: Vec = [0, pin[1], pin[2]], along = dot(flat, b.axis), off = sub(flat, mul(b.axis, along));
          const wrist = along + Math.sqrt(Math.max(0, link * link - dot(off, off)));
          const onAxis = (distance: number): Vec => add([t.x, 0, 0], mul(b.axis, distance));
          b.rod.set(add(pin, [b.beside, 0, 0]), add(onAxis(wrist), [b.beside, 0, 0]));
          b.piston.set(onAxis(wrist - 0.25), onAxis(wrist + 0.4));
          [0.12, 0.26].forEach((ring, k) => b.rings[k].set(onAxis(wrist + ring), onAxis(wrist + ring + 0.06)));
          b.bigEnd.set(add(pin, [b.beside - 0.1, 0, 0]), add(pin, [b.beside + 0.1, 0, 0]));
        }
      });
    },
  };
}

// ── The gear tool's tooth ring ───────────────────────────────────────────────

/** One short round peg per tooth, tooth 0 on top and marked, counting clockwise. The scale does not change while it is turned. */
function buildRing(kit: Kit, teeth: number): Built | null {
  if (!(teeth >= 3 && teeth <= 200)) return null;
  const root = new Group(), count = Math.floor(teeth);
  const size = Math.min(((Math.PI * 380) / count) * 0.4, 22);
  for (let i = 0; i < count; i++) {
    const at = Math.PI / 2 - (TAU * i) / count;
    root.add(kit.disc([380 * Math.cos(at), 380 * Math.sin(at), -size * 1.5], size, size * 3, i === 0 ? "accent" : "light"));
  }
  // Not turned by the camera, so the picture keeps its size.
  return { root, frame: [], fixed: [-440, -440, 440, 440], boost: 1.2, update() {} };
}

export function buildPicture(kit: Kit, spec: PictureSpec): Built | null {
  switch (spec.kind) {
    case "ring": return buildRing(kit, spec.teeth);
    case "engine": return buildEngine(kit, spec.layout, spec.cylinders);
    case "wheel": return buildWheel(kit, spec.size);
    case "pistons": return buildPistons(kit, spec.count, spec.distance, spec.value);
    case "train": return buildTrain(kit, spec.first, spec.second);
    case "gears": return buildGears(kit, spec.teeth);
  }
}
