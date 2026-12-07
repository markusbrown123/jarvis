import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { useHub } from "../hub/client";
import {
  actSeconds,
  doorTarget,
  HAND,
  handReset,
  handStep,
  onBeat,
  SIP_COST,
  SIP_S,
} from "./balconystate";
import { sfx } from "./balconysound";
import { glowDot } from "./coastland";
import { buildBeaker } from "./beaker";
import { buildHand, CIGAR, GLASS, GRIP, PINCH } from "./fphands";
import { airAt, EARS, HOUSE, SLIDER, TABLE } from "./layout";
import { SKY } from "./sky";
import { useStation } from "./stationStore";

/**
 * The terrace's furniture and the house's glass door. The middle glass bay
 * is a real sliding door on a curved track: it parks inside the bay beside
 * it while you are at the desk or flying, and when you walk it shuts, then
 * slides open as you come near and shuts behind you (layout.ts SLIDER; you
 * can only walk through once it is open). Out on the terrace a bar table
 * holds a Johnnie Walker bottle, a tumbler of whiskey with ice, an ashtray and a pack.
 * On foot, Tab picks what is in hand (the whiskey in the left, the rest in the
 * right), Q uses the left hand's item and E the right's, anywhere (balconystate.ts).
 */

const STEP = Math.PI / HOUSE.bays;
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- the sliding door

const PANE_Y0 = 0.06;
const PANE_H = HOUSE.ceiling - 0.14 - PANE_Y0;

export function SlidingDoor({ glass }: { glass: THREE.Material }) {
  const group = useRef<THREE.Group>(null);
  const face = useMemo(() => new THREE.Vector3(), []);
  const t = useRef(1);
  const rig = useMemo(() => {
    const r = HOUSE.r - 0.1;
    const a0 = HOUSE.door * STEP + 0.004;
    const len = STEP - 0.008;
    const curved = (h: number, y: number) =>
      new THREE.CylinderGeometry(
        r,
        r,
        h,
        20,
        1,
        true,
        a0 + Math.PI / 2,
        len,
      ).translate(0, y, 0);
    const stile = (a: number) => {
      const g = new THREE.BoxGeometry(0.06, PANE_H, 0.05);
      g.rotateY(a - Math.PI / 2);
      return g.translate(
        r * Math.cos(a),
        PANE_Y0 + PANE_H / 2,
        -r * Math.sin(a),
      );
    };
    const frame = new THREE.MeshStandardMaterial({
      color: "#0a0a0c",
      metalness: 0.85,
      roughness: 0.3,
      side: THREE.DoubleSide,
    });
    // Pull handles on both faces beside the leading stile, and a blue LED line down its inside edge.
    const bar = (a: number, dr: number) => {
      const g = new THREE.BoxGeometry(0.022, 0.62, 0.03);
      g.rotateY(a - Math.PI / 2);
      return g.translate((r + dr) * Math.cos(a), 1.15, -(r + dr) * Math.sin(a));
    };
    const hA = a0 + len - 0.05;
    const handles = mergeGeometries([bar(hA, 0.045), bar(hA, -0.045)]);
    const led = (() => {
      const g = new THREE.BoxGeometry(0.012, PANE_H - 0.3, 0.012);
      g.rotateY(a0 + len - Math.PI / 2);
      return g.translate(
        (r - 0.035) * Math.cos(a0 + len),
        PANE_Y0 + PANE_H / 2,
        -(r - 0.035) * Math.sin(a0 + len),
      );
    })();
    // The floor track the door runs on, across its own bay and the one it parks in.
    const track = new THREE.RingGeometry(
      r - 0.05,
      r + 0.05,
      40,
      1,
      a0 - 0.01,
      STEP * 2 - 0.006,
    )
      .rotateX(-Math.PI / 2)
      .translate(0, 0.012, 0);
    return {
      pane: curved(PANE_H, PANE_Y0 + PANE_H / 2),
      rails: [
        curved(0.1, PANE_Y0 + 0.05),
        curved(0.1, PANE_Y0 + PANE_H - 0.05),
      ],
      stiles: [stile(a0), stile(a0 + len)],
      handles,
      led,
      track,
      frame,
      ledMat: new THREE.MeshBasicMaterial({
        color: new THREE.Color("#5fd4ff").multiplyScalar(1.4),
        toneMapped: false,
      }),
      steel: new THREE.MeshStandardMaterial({
        color: "#b9bec6",
        metalness: 1,
        roughness: 0.25,
      }),
      trackMat: new THREE.MeshStandardMaterial({
        color: "#131417",
        metalness: 0.8,
        roughness: 0.4,
      }),
    };
  }, []);
  useEffect(
    () => () => {
      rig.pane.dispose();
      rig.rails.forEach((g) => g.dispose());
      rig.stiles.forEach((g) => g.dispose());
      rig.handles.dispose();
      rig.led.dispose();
      rig.track.dispose();
      rig.frame.dispose();
      rig.ledMat.dispose();
      rig.steel.dispose();
      rig.trackMat.dispose();
    },
    [rig],
  );

  useFrame(({ camera }, dt) => {
    const d = Math.min(dt, 0.05);
    camera.getWorldDirection(face);
    const want = doorTarget(
      useStation.getState().mode === "walk",
      camera.position.x,
      camera.position.z,
      face.x,
      face.z,
      d,
    );
    t.current = useHub.getState().prefs.reducedMotion
      ? want
      : t.current + clamp(want - t.current, -d * 0.55, d * 0.55);
    SLIDER.open = t.current * t.current * (3 - 2 * t.current);
    EARS.air = airAt(camera.position.x, camera.position.y, camera.position.z);
    if (group.current) group.current.rotation.y = SLIDER.open * STEP;
  });

  return (
    <>
      <mesh geometry={rig.track} material={rig.trackMat} />
      <group ref={group} rotation-y={STEP}>
        <mesh geometry={rig.pane} material={glass} renderOrder={6} />
        {rig.rails.map((g, i) => (
          <mesh key={i} geometry={g} material={rig.frame} />
        ))}
        {rig.stiles.map((g, i) => (
          <mesh key={i} geometry={g} material={rig.frame} />
        ))}
        <mesh geometry={rig.handles} material={rig.steel} />
        <mesh geometry={rig.led} material={rig.ledMat} />
      </group>
    </>
  );
}

// ---------------------------------------------------------------- the tumbler

export type Tumbler = {
  group: THREE.Group;
  update: (level: number, shake: number, time: number) => void;
  dispose: () => void;
};

/**
 * A heavy rocks glass (the Blue Label reference's tumbler): walls a few millimetres thick with an inner
 * skin so the thickness shows at the rim and edges, a polished rim, a thick base, whiskey inside and one
 * large clear cube. Origin at the base, 0.1 m tall. `hand` draws it in the hand's pass (after its depth
 * clear), so the fingers wrapped round it sort correctly against the glass.
 */
export function buildTumbler(hand: boolean): Tumbler {
  const flags = hand ? { transparent: true } : {};
  const glassProps = {
    color: "#e8f1f4",
    transparent: true,
    roughness: 0.03,
    metalness: 0,
    envMapIntensity: 2,
    clearcoat: 1,
    depthWrite: false,
    ...flags,
  };
  const shell = new THREE.MeshPhysicalMaterial({ ...glassProps, opacity: 0.22, side: THREE.FrontSide });
  const inside = new THREE.MeshPhysicalMaterial({ ...glassProps, opacity: 0.14, side: THREE.BackSide });
  const thick = new THREE.MeshPhysicalMaterial({ ...glassProps, opacity: 0.38 });
  const whiskey = new THREE.MeshStandardMaterial({
    color: "#c8741a",
    emissive: "#6a2c00",
    emissiveIntensity: 0.5,
    roughness: 0.12,
    transparent: true,
    opacity: 0.86,
    ...flags,
  });
  const ice = new THREE.MeshPhysicalMaterial({
    color: "#f3f9ff",
    transparent: true,
    opacity: 0.5,
    roughness: 0.06,
    clearcoat: 1,
    envMapIntensity: 1.8,
    depthWrite: false,
    ...flags,
  });
  const R = 0.041;
  const r = 0.0365;
  const geos = [
    new THREE.CylinderGeometry(R, R - 0.004, 0.1, 40, 1, true).translate(0, 0.05, 0),
    new THREE.CylinderGeometry(r, r - 0.0035, 0.082, 40, 1, true).translate(0, 0.059, 0),
    new THREE.CylinderGeometry(R - 0.0045, R - 0.004, 0.018, 40).translate(0, 0.009, 0),
    new THREE.TorusGeometry((R + r) / 2, (R - r) / 2, 8, 40).rotateX(Math.PI / 2).translate(0, 0.1, 0),
    new THREE.CylinderGeometry(r - 0.0005, r - 0.0035, 0.062, 40).translate(0, 0.031, 0),
    new RoundedBoxGeometry(0.036, 0.036, 0.036, 3, 0.005),
  ];
  const group = new THREE.Group();
  const liquid = new THREE.Mesh(geos[4], whiskey);
  liquid.position.y = 0.018;
  const cube = new THREE.Mesh(geos[5], ice);
  const back = new THREE.Mesh(geos[1], inside);
  const wall = new THREE.Mesh(geos[0], shell);
  const base = new THREE.Mesh(geos[2], thick);
  const rim = new THREE.Mesh(geos[3], thick);
  // Back wall, base, whiskey, ice, then the near wall and the rim over them.
  const order = [back, base, liquid, cube, wall, rim];
  order.forEach((m, i) => (m.renderOrder = (hand ? 1000 : 1) + i));
  group.add(...order);
  return {
    group,
    update(level, shake, time) {
      liquid.scale.y = Math.max(0.001, level);
      liquid.visible = level > 0.02;
      const top = 0.018 + 0.062 * level;
      cube.visible = level > 0.1;
      cube.rotation.set(0.12 + Math.sin(time * 1.1) * 0.04, 0.6, 0.08);
      cube.position.set(
        0.002 + Math.sin(time * 38) * shake,
        Math.max(0.038, top - 0.012) + Math.sin(time * 1.3) * 0.0012 + Math.abs(Math.sin(time * 31)) * shake * 0.8,
        Math.cos(time * 33) * shake,
      );
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      [shell, inside, thick, whiskey, ice].forEach((m) => m.dispose());
    },
  };
}

// ---------------------------------------------------------------- the Johnnie Walker Blue Label bottle

export type Bottle = { group: THREE.Group; dispose: () => void };

/**
 * A Johnnie Walker Blue Label (the reference sheet's ScreenShot2021): a square, round-cornered bottle of
 * blue-tinted glass with the amber whisky showing through, the slanted royal-blue label edged in gold,
 * a gold band at the neck and a gold-and-black stopper. Origin at the base, 0.29 m tall. The same builder
 * stands on the bar table, sits in the hand and pours. `hand` draws it in the hand's pass.
 */
export function buildBottle(hand: boolean): Bottle {
  const flags = hand ? { transparent: true } : {};
  const glass = new THREE.MeshPhysicalMaterial({
    color: "#2f6fb8",
    transparent: true,
    opacity: 0.42,
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2,
    depthWrite: false,
    ...flags,
  });
  const whisky = new THREE.MeshStandardMaterial({
    color: "#c07a22",
    emissive: "#5a2e00",
    emissiveIntensity: 0.45,
    roughness: 0.15,
    transparent: true,
    opacity: 0.85,
    ...flags,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: "#c9a24a",
    roughness: 0.3,
    metalness: 0.95,
    ...flags,
  });
  const cap = new THREE.MeshStandardMaterial({
    color: "#0c0c0e",
    roughness: 0.4,
    metalness: 0.3,
    ...flags,
  });
  let tex: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 320;
    const g = c.getContext("2d");
    if (g) {
      const grad = g.createLinearGradient(0, 0, 0, 320);
      grad.addColorStop(0, "#1d3f96");
      grad.addColorStop(1, "#142c6e");
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 320);
      g.strokeStyle = "#d4ad55";
      g.lineWidth = 7;
      g.strokeRect(9, 9, 238, 302);
      g.lineWidth = 2;
      g.strokeRect(20, 20, 216, 280);
      g.fillStyle = "#e7c56a";
      g.textAlign = "center";
      g.font = "700 20px Georgia, serif";
      g.fillText("JOHNNIE WALKER", 128, 74);
      g.font = "italic 700 50px Georgia, serif";
      g.fillText("Blue", 128, 146);
      g.fillText("Label", 128, 198);
      g.font = "600 15px Georgia, serif";
      g.fillStyle = "#efe4c4";
      g.fillText("BLENDED SCOTCH WHISKY", 128, 250);
      g.fillText("AGED IN OAK", 128, 274);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
    }
  }
  const label = new THREE.MeshStandardMaterial({
    color: tex ? "#ffffff" : "#1d3f96",
    map: tex,
    roughness: 0.5,
    transparent: true,
    ...flags,
  });
  const geos = [
    new RoundedBoxGeometry(0.074, 0.176, 0.074, 3, 0.011).translate(0, 0.088, 0),
    new THREE.CylinderGeometry(0.0196, 0.0505, 0.034, 4, 1)
      .rotateY(Math.PI / 4)
      .translate(0, 0.193, 0),
    new THREE.CylinderGeometry(0.0145, 0.0165, 0.05, 24).translate(0, 0.235, 0),
    new THREE.CylinderGeometry(0.0175, 0.0175, 0.026, 24).translate(0, 0.276, 0),
    new RoundedBoxGeometry(0.066, 0.142, 0.066, 2, 0.008).translate(0, 0.075, 0),
    new THREE.PlaneGeometry(0.05, 0.0625),
    new THREE.CylinderGeometry(0.0168, 0.0168, 0.012, 24, 1, true).translate(0, 0.222, 0),
    new THREE.CylinderGeometry(0.0179, 0.0179, 0.006, 24).translate(0, 0.262, 0),
  ];
  const group = new THREE.Group();
  const fill = new THREE.Mesh(geos[4], whisky);
  const body = new THREE.Mesh(geos[0], glass);
  const shoulder = new THREE.Mesh(geos[1], glass);
  const neck = new THREE.Mesh(geos[2], glass);
  const stopper = new THREE.Mesh(geos[3], cap);
  const band = new THREE.Mesh(geos[6], gold);
  const collar = new THREE.Mesh(geos[7], gold);
  const tag = new THREE.Mesh(geos[5], label);
  tag.position.set(0, 0.082, 0.0378);
  tag.rotation.z = 0.42;
  const tagBack = tag.clone();
  tagBack.position.z = -0.0378;
  tagBack.rotation.y = Math.PI;
  const meshes = [fill, tag, tagBack, band, collar, stopper, body, shoulder, neck];
  if (hand) meshes.forEach((m, i) => (m.renderOrder = 1000 + i));
  group.add(...meshes);
  return {
    group,
    dispose() {
      geos.forEach((g) => g.dispose());
      [glass, whisky, cap, gold, label].forEach((m) => m.dispose());
      tex?.dispose();
    },
  };
}

// ---------------------------------------------------------------- the bar table

export function BarTable() {
  const rig = useMemo(() => {
    const tumbler = buildTumbler(false);
    const bottle = buildBottle(false);
    const steel = new THREE.MeshStandardMaterial({
      color: "#16181c",
      metalness: 0.85,
      roughness: 0.32,
    });
    const glassM = new THREE.MeshPhysicalMaterial({
      color: "#dfe8ec",
      transparent: true,
      opacity: 0.3,
      roughness: 0.04,
      clearcoat: 1,
      envMapIntensity: 1.8,
      depthWrite: false,
    });
    const paper = new THREE.MeshStandardMaterial({
      color: "#e8e4dc",
      roughness: 0.7,
    });
    const geos = {
      top: new THREE.CylinderGeometry(0.42, 0.42, 0.03, 40),
      stem: new THREE.CylinderGeometry(0.028, 0.028, 0.72, 16),
      foot: new THREE.CylinderGeometry(0.24, 0.26, 0.03, 32),
      tray: new THREE.CylinderGeometry(0.07, 0.06, 0.02, 24),
      pack: new THREE.BoxGeometry(0.058, 0.014, 0.092),
    };
    return { tumbler, bottle, steel, glassM, paper, geos };
  }, []);
  const stand = useRef<THREE.Group>(null);
  const bottleRef = useRef<THREE.Group>(null);
  useEffect(
    () => () => {
      rig.tumbler.dispose();
      rig.bottle.dispose();
      Object.values(rig.geos).forEach((g) => g.dispose());
      [rig.steel, rig.glassM, rig.paper].forEach((m) => m.dispose());
    },
    [rig],
  );
  useFrame(({ clock }) => {
    // The glass leaves the table in your hand and comes back when you put it down.
    if (stand.current) stand.current.visible = !HAND.glass;
    if (bottleRef.current)
      bottleRef.current.visible =
        HAND.act !== "pour" && HAND.equipped !== "bottle";
    rig.tumbler.update(HAND.level, 0, clock.elapsedTime);
  });
  return (
    <group position={[TABLE.x, 0, TABLE.z]}>
      <mesh
        geometry={rig.geos.foot}
        material={rig.steel}
        position-y={0.015}
        castShadow
      />
      <mesh
        geometry={rig.geos.stem}
        material={rig.steel}
        position-y={0.39}
        castShadow
      />
      <mesh
        geometry={rig.geos.top}
        material={rig.steel}
        position-y={0.735}
        castShadow
        receiveShadow
      />
      <group ref={bottleRef} position={[-0.14, 0.75, -0.08]} rotation-y={0.6}>
        <primitive object={rig.bottle.group} />
      </group>
      <group ref={stand} position={[0.14, 0.75, 0.1]}>
        <primitive object={rig.tumbler.group} />
      </group>
      <mesh
        geometry={rig.geos.tray}
        material={rig.glassM}
        position={[0.2, 0.76, -0.16]}
        renderOrder={2}
      />
      <mesh
        geometry={rig.geos.pack}
        material={rig.paper}
        position={[-0.2, 0.757, 0.18]}
        rotation-y={0.5}
      />
    </group>
  );
}

// ---------------------------------------------------------------- in hand

export type Cig = {
  group: THREE.Group;
  tilt: THREE.Group;
  update: (len: number, glow: number) => void;
  tip: THREE.Object3D;
  dispose: () => void;
};

/**
 * A cigarette (white paper, a cork filter) or, with `kind` 'cigar', the Cohiba-style cigar of the reference
 * sheet: twice as thick, longer, a brown leaf wrapper with a gold-and-red band near the cap. Origin at the
 * end held in the mouth; the ember is at the other end and moves down as it burns.
 */
export function buildCigarette(kind: "cigarette" | "cigar" = "cigarette"): Cig {
  const cigar = kind === "cigar";
  // Transparent so they draw in the pass after the hand's depth clear (fphands.ts): they sort against the fingers, never the room.
  const flags = { transparent: true };
  const paper = new THREE.MeshStandardMaterial({
    color: cigar ? "#6e4426" : "#f1ede4",
    roughness: cigar ? 0.82 : 0.7,
    ...flags,
  });
  const filter = new THREE.MeshStandardMaterial({
    color: cigar ? "#c9a24a" : "#c58b4a",
    roughness: cigar ? 0.35 : 0.8,
    metalness: cigar ? 0.6 : 0,
    ...flags,
  });
  const ash = new THREE.MeshStandardMaterial({
    color: "#6c6c70",
    roughness: 1,
    ...flags,
  });
  const ember = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#ff5a1c").multiplyScalar(2.2),
    toneMapped: false,
    ...flags,
  });
  const glow = new THREE.SpriteMaterial({
    map: glowDot(),
    color: "#ff7a30",
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    depthWrite: false,
    ...flags,
  });
  const R = cigar ? 0.0095 : 0.0042;
  const geos = [
    new THREE.CylinderGeometry(R, R, 1, cigar ? 18 : 10).translate(0, 0.5, 0),
    cigar
      ? // The band, just above the rounded cap at the mouth end.
        new THREE.CylinderGeometry(R + 0.0006, R + 0.0006, 0.014, 18, 1, true).translate(0, 0.016, 0)
      : new THREE.CylinderGeometry(0.0044, 0.0044, 0.028, 10).translate(0, -0.014, 0),
    new THREE.CylinderGeometry(R + 0.0001, R + 0.0001, cigar ? 0.008 : 0.005, cigar ? 18 : 10),
    new THREE.SphereGeometry(R, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
  ];
  /** Unburnt length at len 1, and the shortest it gets. */
  const LONG = cigar ? 0.118 : 0.052;
  const SHORT = cigar ? 0.03 : 0.012;
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  const tube = new THREE.Mesh(geos[0], paper);
  const tail = new THREE.Mesh(geos[1], filter);
  const cherry = new THREE.Mesh(geos[2], ember);
  const cinder = new THREE.Mesh(geos[2], ash);
  const sprite = new THREE.Sprite(glow);
  const cap = new THREE.Mesh(geos[3], paper);
  cap.visible = cigar;
  [tube, tail, cherry, cinder, cap].forEach((o) => (o.renderOrder = 1003));
  sprite.renderOrder = 1004;
  tilt.add(tube, tail, cinder, cherry, sprite, cap);
  group.add(tilt);
  return {
    group,
    tilt,
    tip: cherry,
    update(len, g) {
      const l = SHORT + LONG * len;
      tube.scale.y = l;
      cinder.position.y = l + (cigar ? 0.004 : 0.0025);
      cherry.position.y = l + (cigar ? 0.0115 : 0.0075);
      sprite.position.y = l + (cigar ? 0.012 : 0.008);
      ember.color.set("#ff5a1c").multiplyScalar(1 + g * 1.6);
      sprite.scale.setScalar((cigar ? 0.022 : 0.014) + 0.03 * g);
      glow.opacity = clamp(0.35 + g * 0.65, 0, 1);
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      [paper, filter, ash, ember, glow].forEach((m) => m.dispose());
    },
  };
}

export type Gadgets = {
  cart: THREE.Group;
  bong: THREE.Group;
  lighter: THREE.Group;
  /** The bong's bowl, in its own frame: where the lighter's flame goes. */
  bowl: THREE.Vector3;
  update: (glow: number, bubbles: number, flame: number, time: number) => void;
  dispose: () => void;
};

/**
 * The slim cartridge vape (the reference's thin silver pen: a battery with a clear oil tank and a black
 * mouthpiece, a soft LED at the base), the beaker (beaker.ts, the same model that stands on its side
 * table) and the lighter. Held, they draw after the hand's depth clear and sort against the fingers.
 * The cart's origin is its base; its mouthpiece is at y 0.132.
 */
export function buildGadgets(): Gadgets {
  const flags = { transparent: true };
  const steel = new THREE.MeshPhysicalMaterial({
    color: "#b9bec6",
    metalness: 1,
    roughness: 0.22,
    clearcoat: 0.4,
    envMapIntensity: 1.4,
    ...flags,
  });
  const black = new THREE.MeshStandardMaterial({
    color: "#121316",
    roughness: 0.35,
    metalness: 0.2,
    ...flags,
  });
  const tip = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#7ac8ff").multiplyScalar(1.6),
    toneMapped: false,
    ...flags,
  });
  const tank = new THREE.MeshPhysicalMaterial({
    color: "#f2f7f8",
    opacity: 0.32,
    roughness: 0.03,
    clearcoat: 1,
    envMapIntensity: 2,
    depthWrite: false,
    ...flags,
  });
  const oil = new THREE.MeshStandardMaterial({
    color: "#c9861c",
    emissive: "#5a3200",
    emissiveIntensity: 0.35,
    roughness: 0.1,
    opacity: 0.9,
    ...flags,
  });
  const flameM = new THREE.SpriteMaterial({
    map: glowDot(),
    color: "#ffb347",
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    depthWrite: false,
    ...flags,
  });
  const geos = [
    // battery, ring, LED, tank, oil, mouthpiece, lighter body, lighter hood
    new THREE.CylinderGeometry(0.0046, 0.0046, 0.088, 20).translate(0, 0.044, 0),
    new THREE.CylinderGeometry(0.0049, 0.0049, 0.004, 20).translate(0, 0.09, 0),
    new THREE.CylinderGeometry(0.0034, 0.0034, 0.0015, 14).translate(0, 0.0004, 0),
    new THREE.CylinderGeometry(0.0047, 0.0047, 0.03, 20, 1, true).translate(0, 0.107, 0),
    new THREE.CylinderGeometry(0.0038, 0.0038, 0.022, 16).translate(0, 0.103, 0),
    new THREE.CylinderGeometry(0.0028, 0.0045, 0.012, 16).translate(0, 0.128, 0),
    new THREE.BoxGeometry(0.014, 0.034, 0.008).translate(0, 0.017, 0),
    new THREE.BoxGeometry(0.0135, 0.006, 0.0075).translate(0, 0.037, 0),
  ];
  const cart = new THREE.Group();
  const lamp = new THREE.Mesh(geos[2], tip);
  const tankMesh = new THREE.Mesh(geos[3], tank);
  const parts = [
    new THREE.Mesh(geos[0], steel),
    new THREE.Mesh(geos[1], black),
    lamp,
    new THREE.Mesh(geos[4], oil),
    new THREE.Mesh(geos[5], black),
  ];
  parts.forEach((o) => (o.renderOrder = 1003));
  tankMesh.renderOrder = 1004;
  cart.add(...parts, tankMesh);

  const beaker = buildBeaker(true);

  const lighter = new THREE.Group();
  const shell = new THREE.Mesh(geos[6], black);
  const hood = new THREE.Mesh(geos[7], steel);
  const flame = new THREE.Sprite(flameM);
  shell.renderOrder = hood.renderOrder = 1003;
  flame.renderOrder = 1010;
  flame.position.y = 0.05;
  lighter.add(shell, hood, flame);
  return {
    cart,
    bong: beaker.group,
    lighter,
    bowl: beaker.bowl,
    update(glow, bub, fl, time) {
      tip.color.set("#7ac8ff").multiplyScalar(0.5 + glow * 2.4);
      lamp.scale.setScalar(1 + glow * 0.4);
      beaker.update(bub, time);
      lighter.visible = fl > 0.01;
      flame.scale
        .set(
          0.016 + 0.005 * Math.sin(time * 41),
          0.028 + 0.009 * Math.sin(time * 33 + 1),
          1,
        )
        .multiplyScalar(Math.min(1, fl * 3));
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      [steel, black, tip, tank, oil, flameM].forEach((m) => m.dispose());
      beaker.dispose();
    },
  };
}

const POOL = 96;
const smokeVert = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  uniform float uScale;
  varying float vA;
  void main() {
    vA = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / max(0.05, -mv.z);
  }
`;
const smokeFrag = /* glsl */ `
  uniform vec3 uColor;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    gl_FragColor = vec4(uColor, smoothstep(1.0, 0.0, d) * vA);
  }
`;

type Held = "glass" | "cig" | "cigar" | "cart" | "bong" | "bottle";
type Mount = {
  /** Where the hand takes hold, in the held item's own frame (y up its length). */
  at: [number, number, number];
  /** Which way the thumb points, and which way the palm faces, in the item's frame. */
  thumb: [number, number, number];
  palm: [number, number, number];
  /** The spot on the hand (its own frame) that takes hold, and an extra turn (x, y, z radians) that swings the forearm. */
  grip: [number, number, number];
  turn: [number, number, number];
};
/** Where each hand takes hold of what it holds (tuned by eye in a test render; a plain object so it can be nudged). */
const MOUNT: Record<Held, Mount> = {
  glass: {
    // Round the lower half of the glass: the thumb, folded across, stays under the rim.
    at: [0, 0.036, 0],
    thumb: [0, -1, 0],
    palm: [1, 0, 0],
    grip: [0, 0.055, 0.05],
    turn: [0.2, -0.7, 0],
  },
  bottle: {
    // Round the bottle's waist from its right side, like the bong: the forearm comes up from the bottom right of the view, not across it.
    at: [0, 0.16, 0],
    thumb: [0, 1, 0],
    palm: [-1, 0, 0],
    grip: [0, 0.055, 0.045],
    turn: [0.2, 0.7, 0],
  },
  cigar: {
    // Thicker: held further out between the first two fingers, the thumb under it.
    at: [0, 0.03, 0],
    thumb: [0, -1, 0],
    palm: [-1, 0, -0.35],
    grip: [0.022, 0.108, 0.07],
    turn: [0, 0, 0],
  },
  cig: {
    at: [0, 0.02, 0],
    thumb: [0, -1, 0],
    palm: [-1, 0, -0.35],
    grip: [0.02, 0.105, 0.063],
    turn: [0, 0, 0],
  },
  cart: {
    at: [0, 0.02, 0],
    thumb: [0, -1, 0],
    palm: [-1, 0, -0.35],
    grip: [0.02, 0.105, 0.063],
    turn: [0, 0, 0],
  },
  bong: {
    // Round the neck just under the label band, the fingers wrapping the glass.
    at: [0, 0.24, 0],
    thumb: [0, 1, 0],
    palm: [-1, 0, 0],
    grip: [0, 0.05, 0.04],
    turn: [0.2, 0.7, 0],
  },
};

const mq = new THREE.Quaternion();
const mt = new THREE.Quaternion();
const mv = new THREE.Vector3();
const mx = new THREE.Vector3();
const my = new THREE.Vector3();
const mz = new THREE.Vector3();
const mm = new THREE.Matrix4();
/** Sets a hand's wrapper (the hand sits inside it) so its palm takes hold at `m`. `side` mirrors the thumb for the left hand. */
function mount(wrap: THREE.Object3D, m: Mount) {
  mx.set(...m.thumb).normalize();
  mz.set(...m.palm).normalize();
  mz.addScaledVector(mx, -mz.dot(mx)).normalize();
  my.crossVectors(mz, mx);
  mm.makeBasis(mx, my, mz);
  mq.setFromRotationMatrix(mm);
  mt.setFromEuler(new THREE.Euler(...m.turn));
  mq.premultiply(mt);
  wrap.quaternion.copy(mq);
  mv.set(...m.grip).applyQuaternion(mq);
  wrap.position.set(m.at[0] - mv.x, m.at[1] - mv.y, m.at[2] - mv.z);
}

/** What is in your hands, drawn over the view, and the smoke it makes in the room. */
export function HandProps() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const rig = useRef<THREE.Group>(null);
  const parts = useMemo(() => {
    const tumbler = buildTumbler(true);
    const cig = buildCigarette();
    const cigar = buildCigarette("cigar");
    const gear = buildGadgets();
    const bottle = buildBottle(true);
    const left = buildHand("left");
    const right = buildHand("right");
    const wrapL = new THREE.Group();
    const wrapR = new THREE.Group();
    wrapL.add(left.group);
    wrapR.add(right.group);
    const hold = {
      glass: new THREE.Group(),
      cig: new THREE.Group(),
      cart: new THREE.Group(),
      bong: new THREE.Group(),
      bottle: new THREE.Group(),
    };
    hold.glass.add(tumbler.group, wrapL);
    hold.cig.add(cig.group, cigar.group);
    hold.cart.add(gear.cart);
    hold.bong.add(gear.bong);
    hold.bottle.add(bottle.group);
    const streamGeo = new THREE.CylinderGeometry(
      0.0022,
      0.0019,
      1,
      8,
    ).translate(0, -0.5, 0);
    const streamMat = new THREE.MeshBasicMaterial({
      color: "#d98a2b",
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
    });
    const stream = new THREE.Mesh(streamGeo, streamMat);
    stream.renderOrder = 1006;
    stream.frustumCulled = false;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.BufferAttribute(
        new Float32Array(POOL * 3).fill(1e4),
        3,
      ).setUsage(THREE.DynamicDrawUsage),
    );
    geo.setAttribute(
      "aAlpha",
      new THREE.BufferAttribute(new Float32Array(POOL), 1).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    geo.setAttribute(
      "aSize",
      new THREE.BufferAttribute(new Float32Array(POOL), 1).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    const mat = new THREE.ShaderMaterial({
      vertexShader: smokeVert,
      fragmentShader: smokeFrag,
      uniforms: {
        uScale: { value: 800 },
        uColor: { value: new THREE.Color("#9aa2b0") },
      },
      transparent: true,
      depthWrite: false,
    });
    const p = {
      vel: new Float32Array(POOL * 3),
      age: new Float32Array(POOL).fill(9),
      life: new Float32Array(POOL).fill(1),
      a0: new Float32Array(POOL),
      s0: new Float32Array(POOL),
      next: 0,
    };
    return {
      tumbler,
      cig,
      cigar,
      gear,
      bottle,
      left,
      right,
      wrapL,
      wrapR,
      hold,
      stream,
      streamGeo,
      streamMat,
      geo,
      mat,
      p,
      tmp: new THREE.Vector3(),
      tip: new THREE.Vector3(),
      dir: new THREE.Vector3(),
    };
  }, []);
  useEffect(() => onBeat(sfx), []);
  useEffect(
    () => () => {
      handReset();
      parts.tumbler.dispose();
      parts.cig.dispose();
      parts.cigar.dispose();
      parts.gear.dispose();
      parts.bottle.dispose();
      parts.left.dispose();
      parts.right.dispose();
      parts.streamGeo.dispose();
      parts.streamMat.dispose();
      parts.geo.dispose();
      parts.mat.dispose();
    },
    [parts],
  );

  useFrame(({ camera, clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const time = clock.elapsedTime;
    handStep(dt, camera.position.x, camera.position.z);
    const g = rig.current;
    if (!g) return;
    camera.updateMatrixWorld();
    g.matrix.copy(camera.matrixWorld);
    g.matrixWorldNeedsUpdate = true;

    const {
      tumbler: glass,
      cig: cigarette,
      cigar,
      gear,
      hold,
      p,
      tmp,
      tip,
      dir,
      left,
      right,
      wrapL,
      wrapR,
      stream,
      bottle,
    } = parts;
    const sipping = HAND.act === "sip";
    const dragging = HAND.act === "drag";
    const pouring = HAND.act === "pour";
    const lighting = HAND.act === "light";
    const sp = sipping ? HAND.t / SIP_S : 0;
    const dp = dragging ? HAND.t / actSeconds("drag", HAND.smoke) : 0;
    const lp = lighting ? HAND.t / actSeconds("light", HAND.smoke) : 0;
    const pp = pouring ? HAND.t / actSeconds("pour", HAND.smoke) : 0;

    // The glass is in the left hand: lifted to the mouth, tipped, and the level goes down as it is drunk.
    hold.glass.visible = HAND.glass;
    if (HAND.glass) {
      const lift = smooth(0, 0.26, sp) - smooth(0.68, 1, sp);
      const tip = smooth(0.2, 0.42, sp) * (1 - smooth(0.6, 0.76, sp));
      hold.glass.position.set(
        -0.2 + 0.13 * lift,
        -0.2 + 0.1 * lift,
        -0.42 + 0.08 * lift,
      );
      hold.glass.rotation.set(
        0.1 + 1.1 * tip,
        -0.2 * (1 - lift),
        0.08 * (1 - lift),
      );
      glass.update(
        HAND.level - SIP_COST * smooth(0.3, 0.62, sp),
        tip * 0.006,
        time,
      );
      mount(wrapL, MOUNT.glass);
      left.pose(GLASS);
    }

    // The right hand holds the smoke, or the bottle while it pours.
    const smoke = HAND.smoke;
    const free = !pouring;
    // The cigarette: raised to the lips, a long pull that brightens the ember, lowered while the smoke comes out.
    hold.cig.visible =
      free && (smoke === "cigarette" || smoke === "cigar") && !HAND.released;
    let glow = 0.25 + 0.08 * Math.sin(time * 3.1);
    let tipPos = null as THREE.Vector3 | null;
    // Lighting it brings it half way up; a draw brings it to the lips.
    const light = smooth(0, 0.2, lp) * (1 - smooth(0.7, 0.92, lp)) * 0.55;
    const lift = dragging ? smooth(0, 0.15, dp) - smooth(0.55, 0.7, dp) : light;
    const pull = smooth(0.17, 0.25, dp) * (1 - smooth(0.38, 0.45, dp));
    const cig = smoke === "cigar" ? cigar : cigarette;
    cigarette.group.visible = smoke !== "cigar";
    cigar.group.visible = smoke === "cigar";
    if (hold.cig.visible) {
      glow += pull * 0.9;
      hold.cig.position.set(
        0.17 - 0.13 * lift,
        -0.17 + 0.11 * lift,
        -0.38 + 0.08 * lift,
      );
      cig.group.rotation.set(0, 0.35 * (1 - lift), 0);
      cig.tilt.rotation.set(
        -Math.PI / 2 + 0.35 + 0.55 * lift,
        0,
        0.1 * (1 - lift),
      );
      cig.update(HAND.len - 0.15 * smooth(0.2, 0.4, dp), glow);
      tipPos = cig.tip.getWorldPosition(tip);
    }

    // The cart is held like the cigarette; the bong stands in the hand and tips to the lips, its water bubbling on a pull.
    hold.cart.visible = free && smoke === "vape";
    hold.bong.visible = free && smoke === "bong";
    if (hold.cart.visible || hold.bong.visible) {
      hold.cart.position.set(
        0.17 - 0.13 * lift,
        -0.17 + 0.11 * lift,
        -0.38 + 0.08 * lift,
      );
      hold.cart.rotation.set(
        -Math.PI / 2 + 0.35 + 0.55 * lift,
        0.35 * (1 - lift),
        0.1 * (1 - lift),
      );
      // The real 0.45 m beaker: low in the view at rest, its mouthpiece brought up to the lips and tipped towards you for a pull.
      hold.bong.position.set(
        0.2 - 0.15 * lift,
        -0.47 - 0.01 * lift,
        -0.62 + 0.16 * lift,
      );
      hold.bong.rotation.set(-0.04 + 0.42 * lift, 0.5 * (1 - lift), 0);
    }
    // The lighter, at the tip while it is being lit.
    const flameAt =
      smoke === "cigar"
        ? [0.4, 0.66]
        : smoke === "cigarette"
          ? [0.18, 0.55]
          : smoke === "bong"
            ? [0.08, 0.34]
            : [1, 1];
    const flame =
      lighting && lp > flameAt[0] && lp < flameAt[1]
        ? smooth(flameAt[0], flameAt[0] + 0.05, lp) *
          (1 - smooth(flameAt[1] - 0.06, flameAt[1], lp))
        : 0;
    const lit = gear.lighter;
    if (flame > 0 && hold.cig.visible) {
      cig.tilt.add(lit);
      lit.rotation.set(0, 0, Math.PI / 2);
      lit.position.set(smoke === "cigar" ? 0.05 : 0.04, cig.tip.position.y, 0.004);
    } else if (flame > 0 && hold.bong.visible) {
      hold.bong.add(lit);
      lit.rotation.set(0, 0, 0);
      lit.position.copy(gear.bowl).add(tmp.set(0.012, -0.05, 0.012));
    }
    gear.update(
      HAND.lit ? 0.3 + pull : 0,
      dragging ? (dp - 0.17) / 0.28 : 0,
      flame,
      time,
    );

    // The bottle, equipped, stands in the right hand; for a pour it comes up from below: neck over the glass, tilted, a thread of whisky down into it.
    const bottleOut = HAND.equipped === "bottle";
    hold.bottle.visible = pouring || bottleOut;
    stream.visible = false;
    if (!pouring && bottleOut) {
      hold.bottle.position.set(0.25, -0.3, -0.46);
      hold.bottle.rotation.set(0, -0.3, 0);
    }
    if (pouring) {
      const up = smooth(0, 0.2, pp) - smooth(0.86, 1, pp);
      const tilt = smooth(0.2, 0.38, pp) * (1 - smooth(0.76, 0.86, pp));
      const th = 2.0 * tilt;
      const tx = -0.2;
      const ty = -0.07;
      const tz = -0.42;
      const bx = tx + Math.sin(th) * 0.289;
      const by = ty - Math.cos(th) * 0.289;
      const x0 = bottleOut ? 0.25 : 0.3;
      const y0 = bottleOut ? -0.3 : -0.5;
      const z0 = bottleOut ? -0.46 : -0.4;
      hold.bottle.position.set(
        x0 + (bx - x0) * up,
        y0 + (by - y0) * up,
        z0 + (tz - z0) * up,
      );
      hold.bottle.rotation.set(0, -0.3 * (1 - up), th);
      const running = tilt > 0.92 && pp > 0.22 && pp < 0.8;
      if (running) {
        const top = -0.2 + 0.018 + 0.062 * HAND.level;
        stream.visible = true;
        stream.position.set(tx, ty, tz);
        stream.scale.y = Math.max(0.01, ty - top);
      }
    }

    // The right hand follows what it holds.
    const holder: { key: Held; at: THREE.Object3D; pose: typeof GRIP } | null =
      pouring || bottleOut
        ? { key: "bottle", at: bottle.group, pose: GRIP }
        : hold.cig.visible
          ? { key: smoke === "cigar" ? "cigar" : "cig", at: cig.tilt, pose: smoke === "cigar" ? CIGAR : PINCH }
          : hold.cart.visible
            ? { key: "cart", at: hold.cart, pose: PINCH }
            : hold.bong.visible
              ? { key: "bong", at: hold.bong, pose: GRIP }
              : null;
    wrapR.visible = holder !== null;
    if (holder) {
      if (wrapR.parent !== holder.at) holder.at.add(wrapR);
      mount(wrapR, MOUNT[holder.key]);
      right.pose(holder.pose);
    }
    wrapL.visible = HAND.glass;

    // Smoke: a thin thread off the ember, and a slow breath out after each pull.
    const emit = (
      at: THREE.Vector3,
      vx: number,
      vy: number,
      vz: number,
      life: number,
      a0: number,
      s0: number,
    ) => {
      const i = p.next;
      p.next = (p.next + 1) % POOL;
      const pos = parts.geo.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(i, at.x, at.y, at.z);
      p.vel[i * 3] = vx;
      p.vel[i * 3 + 1] = vy;
      p.vel[i * 3 + 2] = vz;
      p.age[i] = 0;
      p.life[i] = life;
      p.a0[i] = a0;
      p.s0[i] = s0;
    };
    const breathing = dragging && dp > 0.42 && dp < 0.9;
    if (tipPos && Math.random() < dt * 7)
      emit(
        tipPos,
        0.02 + Math.random() * 0.03,
        0.1,
        (Math.random() - 0.5) * 0.03,
        3 + Math.random() * 1.5,
        0.22,
        0.012,
      );
    if (breathing) {
      const n = (1 - (dp - 0.42) / 0.48) * 55 * dt;
      const k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
      camera.getWorldDirection(dir);
      for (let j = 0; j < k; j++) {
        tmp
          .set((Math.random() - 0.5) * 0.02, -0.11, -0.2)
          .applyMatrix4(camera.matrixWorld);
        emit(
          tmp,
          dir.x * 0.35 + (Math.random() - 0.5) * 0.12,
          0.07 + Math.random() * 0.05,
          dir.z * 0.35 + (Math.random() - 0.5) * 0.12,
          3.5 + Math.random() * 2,
          0.34,
          0.035,
        );
      }
    }
    const pos = parts.geo.attributes.position as THREE.BufferAttribute;
    const alpha = parts.geo.attributes.aAlpha as THREE.BufferAttribute;
    const sz = parts.geo.attributes.aSize as THREE.BufferAttribute;
    for (let i = 0; i < POOL; i++) {
      if (p.age[i] >= p.life[i]) {
        alpha.setX(i, 0);
        continue;
      }
      p.age[i] += dt;
      const u = p.age[i] / p.life[i];
      const drag = Math.exp(-0.9 * dt);
      p.vel[i * 3] = p.vel[i * 3] * drag + 0.05 * dt;
      p.vel[i * 3 + 1] = p.vel[i * 3 + 1] * drag + 0.03 * dt;
      p.vel[i * 3 + 2] *= drag;
      pos.setXYZ(
        i,
        pos.getX(i) + p.vel[i * 3] * dt,
        pos.getY(i) + p.vel[i * 3 + 1] * dt,
        pos.getZ(i) + p.vel[i * 3 + 2] * dt,
      );
      alpha.setX(i, p.a0[i] * smooth(0, 0.08, u) * (1 - u) * (1 - u));
      sz.setX(i, p.s0[i] * (1 + 4 * u));
    }
    pos.needsUpdate = alpha.needsUpdate = sz.needsUpdate = true;
    // Pale by day, dark at night.
    const night = clamp((SKY.uExposure.value - 1.5) / 4, 0, 1);
    const lum = 0.78 - 0.42 * night;
    parts.mat.uniforms.uColor.value.setRGB(lum * 0.96, lum, lum * 1.08);
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 60;
    parts.mat.uniforms.uScale.value =
      (size.height * gl.getPixelRatio()) /
      (2 * Math.tan((fov * Math.PI) / 360));
  });

  return (
    <>
      <group ref={rig} matrixAutoUpdate={false}>
        <primitive object={parts.hold.glass} />
        <primitive object={parts.hold.cig} />
        <primitive object={parts.hold.cart} />
        <primitive object={parts.hold.bong} />
        <primitive object={parts.hold.bottle} />
        <primitive object={parts.stream} />
      </group>
      <points
        geometry={parts.geo}
        material={parts.mat}
        frustumCulled={false}
        renderOrder={5}
      />
    </>
  );
}
