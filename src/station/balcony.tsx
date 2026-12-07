import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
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
import { buildHand, GRIP, PINCH } from "./fphands";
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
 * On foot, E takes the whiskey and sips it, Q lights a cigarette and draws
 * on it, and Tab picks the cart or the bong, anywhere (balconystate.ts).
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

/** A rocks glass with whiskey and two ice cubes. `hand` draws it over everything, like a game's held item. */
export function buildTumbler(hand: boolean): Tumbler {
  const flags = hand ? { depthTest: false, depthWrite: false } : {};
  const shell = new THREE.MeshPhysicalMaterial({
    color: "#e3eef2",
    transparent: true,
    opacity: 0.24,
    roughness: 0.03,
    metalness: 0,
    envMapIntensity: 1.8,
    clearcoat: 1,
    side: THREE.DoubleSide,
    depthWrite: false,
    ...flags,
  });
  const whiskey = new THREE.MeshStandardMaterial({
    color: "#c8741a",
    emissive: "#6a2c00",
    emissiveIntensity: 0.55,
    roughness: 0.15,
    transparent: true,
    opacity: 0.88,
    ...flags,
  });
  const ice = new THREE.MeshPhysicalMaterial({
    color: "#f1f8ff",
    transparent: true,
    opacity: 0.55,
    roughness: 0.08,
    clearcoat: 1,
    envMapIntensity: 1.6,
    ...flags,
  });
  const geos = [
    new THREE.CylinderGeometry(0.04, 0.034, 0.09, 28, 1, true).translate(
      0,
      0.057,
      0,
    ),
    new THREE.CylinderGeometry(0.034, 0.034, 0.014, 28).translate(0, 0.016, 0),
    new THREE.CylinderGeometry(0.0365, 0.0335, 0.062, 28).translate(
      0,
      0.031,
      0,
    ),
    new THREE.BoxGeometry(0.026, 0.026, 0.026),
  ];
  const group = new THREE.Group();
  const liquid = new THREE.Mesh(geos[2], whiskey);
  liquid.position.y = 0.018;
  const cubes = [new THREE.Mesh(geos[3], ice), new THREE.Mesh(geos[3], ice)];
  cubes[0].rotation.set(0.5, 0.4, 0.2);
  cubes[1].rotation.set(0.2, 1.0, 0.6);
  const wall = new THREE.Mesh(geos[0], shell);
  const base = new THREE.Mesh(geos[1], shell);
  liquid.renderOrder = hand ? 1000 : 0;
  cubes.forEach((c) => (c.renderOrder = hand ? 1001 : 0));
  wall.renderOrder = base.renderOrder = hand ? 1002 : 0;
  group.add(liquid, ...cubes, base, wall);
  return {
    group,
    update(level, shake, time) {
      liquid.scale.y = Math.max(0.001, level);
      liquid.visible = level > 0.02;
      const top = 0.018 + 0.062 * level;
      cubes.forEach((c, i) => {
        c.visible = level > 0.12;
        c.position.set(
          (i ? 0.011 : -0.012) + Math.sin(time * 38 + i * 2) * shake,
          top -
            0.014 +
            Math.sin(time * 1.3 + i) * 0.0012 +
            Math.abs(Math.sin(time * 31 + i)) * shake * 0.8,
          (i ? -0.008 : 0.006) + Math.cos(time * 33 + i) * shake,
        );
      });
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      shell.dispose();
      whiskey.dispose();
      ice.dispose();
    },
  };
}

// ---------------------------------------------------------------- the Johnnie Walker bottle

export type Bottle = { group: THREE.Group; dispose: () => void };

/** A square-shouldered Johnnie Walker Black Label: dark glass, whisky inside, the slanted black label with gold, a black cap. Origin at the base, 0.284 m tall. `hand` draws it over everything. */
export function buildBottle(hand: boolean): Bottle {
  const flags = hand ? { depthTest: false, depthWrite: false, transparent: true } : {};
  const glass = new THREE.MeshPhysicalMaterial({
    color: "#3a2108",
    transparent: true,
    opacity: 0.55,
    roughness: 0.05,
    clearcoat: 1,
    envMapIntensity: 1.6,
    depthWrite: false,
    ...flags,
  });
  const whisky = new THREE.MeshStandardMaterial({
    color: "#b3641a",
    emissive: "#5a2600",
    emissiveIntensity: 0.5,
    roughness: 0.2,
    transparent: true,
    opacity: 0.9,
    ...flags,
  });
  const cap = new THREE.MeshStandardMaterial({
    color: "#0c0c0e",
    roughness: 0.45,
    metalness: 0.4,
    ...flags,
  });
  let tex: THREE.CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");
    if (g) {
      g.fillStyle = "#0b0b0d";
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = "#c9a24a";
      g.lineWidth = 6;
      g.strokeRect(10, 10, 236, 236);
      g.fillStyle = "#d8b25a";
      g.textAlign = "center";
      g.font = "italic 700 40px Georgia, serif";
      g.fillText("Johnnie", 128, 100);
      g.fillText("Walker", 128, 146);
      g.fillStyle = "#f2ead8";
      g.font = "700 22px Georgia, serif";
      g.fillText("BLACK LABEL", 128, 196);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
    }
  }
  const label = new THREE.MeshStandardMaterial({
    color: tex ? "#ffffff" : "#0b0b0d",
    map: tex,
    roughness: 0.55,
    transparent: true,
    ...flags,
  });
  const geos = [
    new THREE.BoxGeometry(0.074, 0.17, 0.074).translate(0, 0.085, 0),
    new THREE.CylinderGeometry(0.0196, 0.0525, 0.034, 4, 1)
      .rotateY(Math.PI / 4)
      .translate(0, 0.187, 0),
    new THREE.CylinderGeometry(0.0145, 0.0165, 0.05, 20).translate(0, 0.229, 0),
    new THREE.CylinderGeometry(0.0172, 0.0172, 0.03, 20).translate(0, 0.269, 0),
    new THREE.BoxGeometry(0.068, 0.138, 0.068).translate(0, 0.07, 0),
    new THREE.PlaneGeometry(0.048, 0.064),
  ];
  const group = new THREE.Group();
  const fill = new THREE.Mesh(geos[4], whisky);
  const body = new THREE.Mesh(geos[0], glass);
  const shoulder = new THREE.Mesh(geos[1], glass);
  const neck = new THREE.Mesh(geos[2], glass);
  const stopper = new THREE.Mesh(geos[3], cap);
  const tag = new THREE.Mesh(geos[5], label);
  tag.position.set(0, 0.075, 0.0375);
  tag.rotation.z = 0.5;
  const tagBack = tag.clone();
  tagBack.position.z = -0.0375;
  tagBack.rotation.y = Math.PI;
  const meshes = [fill, body, shoulder, neck, stopper, tag, tagBack];
  if (hand) meshes.forEach((m, i) => (m.renderOrder = 1000 + i));
  group.add(...meshes);
  return {
    group,
    dispose() {
      geos.forEach((g) => g.dispose());
      [glass, whisky, cap, label].forEach((m) => m.dispose());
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

export function buildCigarette(): Cig {
  // Transparent so they draw in the pass after the room's own transparent surfaces (fphands clears depth there) and nothing paints over them.
  const flags = { depthTest: false, depthWrite: false, transparent: true };
  const paper = new THREE.MeshStandardMaterial({
    color: "#f1ede4",
    roughness: 0.7,
    ...flags,
  });
  const filter = new THREE.MeshStandardMaterial({
    color: "#c58b4a",
    roughness: 0.8,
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
    ...flags,
  });
  const geos = [
    new THREE.CylinderGeometry(0.0042, 0.0042, 1, 10).translate(0, 0.5, 0),
    new THREE.CylinderGeometry(0.0044, 0.0044, 0.028, 10).translate(
      0,
      -0.014,
      0,
    ),
    new THREE.CylinderGeometry(0.0043, 0.0043, 0.005, 10),
  ];
  const group = new THREE.Group();
  const tilt = new THREE.Group();
  const tube = new THREE.Mesh(geos[0], paper);
  const tail = new THREE.Mesh(geos[1], filter);
  const cherry = new THREE.Mesh(geos[2], ember);
  const cinder = new THREE.Mesh(geos[2], ash);
  const sprite = new THREE.Sprite(glow);
  [tube, tail, cherry, cinder].forEach((o) => (o.renderOrder = 1003));
  sprite.renderOrder = 1004;
  tilt.add(tube, tail, cinder, cherry, sprite);
  group.add(tilt);
  return {
    group,
    tilt,
    tip: cherry,
    update(len, g) {
      const l = 0.012 + 0.052 * len;
      tube.scale.y = l;
      cinder.position.y = l + 0.0025;
      cherry.position.y = l + 0.0075;
      sprite.position.y = l + 0.008;
      ember.color.set("#ff5a1c").multiplyScalar(1 + g * 1.6);
      sprite.scale.setScalar(0.014 + 0.03 * g);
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
  update: (glow: number, bubbles: number, flame: number, time: number) => void;
  dispose: () => void;
};

/** A vape cart (a short pen with a lit tip), a beaker bong with water that bubbles on a pull, and the lighter that lights things, drawn over the view like the cigarette. */
export function buildGadgets(): Gadgets {
  // Transparent so they draw in the pass after the room's own transparent surfaces (fphands clears depth there) and nothing paints over them.
  const flags = { depthTest: false, depthWrite: false, transparent: true };
  const steel = new THREE.MeshStandardMaterial({
    color: "#2a2d33",
    metalness: 0.9,
    roughness: 0.3,
    ...flags,
  });
  const tip = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#7affc8").multiplyScalar(1.8),
    toneMapped: false,
    ...flags,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: "#d6eef2",
    opacity: 0.5,
    roughness: 0.04,
    clearcoat: 1,
    side: THREE.DoubleSide,
    ...flags,
  });
  const water = new THREE.MeshStandardMaterial({
    color: "#5aa6c4",
    opacity: 0.55,
    roughness: 0.1,
    ...flags,
  });
  const geos = [
    new THREE.CylinderGeometry(0.0075, 0.0075, 0.06, 14).translate(0, 0.03, 0),
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.014, 12).translate(
      0,
      0.067,
      0,
    ),
    new THREE.CylinderGeometry(0.0034, 0.0034, 0.004, 10).translate(
      0,
      0.0015,
      0,
    ),
    new THREE.CylinderGeometry(0.02, 0.034, 0.11, 24, 1, true).translate(
      0,
      0.055,
      0,
    ),
    new THREE.CylinderGeometry(0.018, 0.031, 0.04, 24).translate(0, 0.022, 0),
    new THREE.CylinderGeometry(0.012, 0.016, 0.1, 18, 1, true).translate(
      0,
      0.16,
      0,
    ),
    new THREE.CylinderGeometry(0.0035, 0.0035, 0.06, 10).translate(0, 0.03, 0),
    new THREE.CylinderGeometry(0.011, 0.006, 0.016, 14).translate(0, 0.008, 0),
    new THREE.SphereGeometry(0.004, 8, 6),
    new THREE.BoxGeometry(0.014, 0.034, 0.008).translate(0, 0.017, 0),
  ];
  const bubbleM = new THREE.MeshBasicMaterial({
    color: "#d8f2ff",
    opacity: 0.7,
    ...flags,
  });
  const flameM = new THREE.SpriteMaterial({
    map: glowDot(),
    color: "#ffb347",
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    ...flags,
  });
  const cart = new THREE.Group();
  const lamp = new THREE.Mesh(geos[2], tip);
  lamp.position.y = 0.075;
  const parts = [
    new THREE.Mesh(geos[0], steel),
    new THREE.Mesh(geos[1], steel),
    lamp,
  ];
  parts.forEach((o) => (o.renderOrder = 1003));
  cart.add(...parts);
  const bong = new THREE.Group();
  const stem = new THREE.Mesh(geos[6], glass);
  stem.position.set(0.026, 0.055, 0);
  stem.rotation.z = -0.5;
  const bowl = new THREE.Mesh(geos[7], steel);
  bowl.position.set(0.05, 0.088, 0);
  const body = [
    new THREE.Mesh(geos[3], glass),
    new THREE.Mesh(geos[4], water),
    new THREE.Mesh(geos[5], glass),
    stem,
    bowl,
  ];
  body.forEach((o) => (o.renderOrder = 1003));
  const bubbles = [0, 1, 2, 3].map((i) => {
    const m = new THREE.Mesh(geos[8], bubbleM);
    m.renderOrder = 1004;
    m.userData.i = i;
    return m;
  });
  bong.add(...body, ...bubbles);
  const lighter = new THREE.Group();
  const shell = new THREE.Mesh(geos[9], steel);
  const flame = new THREE.Sprite(flameM);
  shell.renderOrder = 1003;
  flame.renderOrder = 1005;
  flame.position.y = 0.04;
  lighter.add(shell, flame);
  return {
    cart,
    bong,
    lighter,
    update(glow, bub, fl, time) {
      tip.color.set("#7affc8").multiplyScalar(0.6 + glow * 2.2);
      lamp.scale.setScalar(1 + glow * 0.8);
      bubbles.forEach((b) => {
        const u = (bub * 3.2 + b.userData.i * 0.27) % 1;
        b.visible = bub > 0.01 && bub < 0.99;
        b.position.set(
          Math.sin(time * 9 + b.userData.i * 2) * 0.007,
          0.012 + u * 0.06,
          Math.cos(time * 7 + b.userData.i) * 0.006,
        );
        b.scale.setScalar(0.6 + 0.8 * ((b.userData.i * 0.37) % 1));
      });
      lighter.visible = fl > 0.01;
      flame.scale
        .set(
          0.018 + 0.006 * Math.sin(time * 41),
          0.03 + 0.01 * Math.sin(time * 33 + 1),
          1,
        )
        .multiplyScalar(Math.min(1, fl * 3));
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      [steel, tip, glass, water, bubbleM, flameM].forEach((m) => m.dispose());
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

type Held = "glass" | "cig" | "cart" | "bong" | "bottle";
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
    at: [0, 0.045, 0],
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
    at: [0, 0.16, 0],
    thumb: [0, 1, 0],
    palm: [-1, 0, 0],
    grip: [0, 0.055, 0.03],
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
    hold.cig.add(cig.group);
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
      cig,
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
      left.pose(GRIP);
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
      hold.bong.position.set(
        0.19 - 0.15 * lift,
        -0.26 + 0.12 * lift,
        -0.5 + 0.1 * lift,
      );
      hold.bong.rotation.set(-0.12 + 0.75 * lift, 0.25 * (1 - lift), 0);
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
      lit.position.set(0.04, 0.012 + 0.052 * HAND.len + 0.0075, 0.004);
    } else if (flame > 0 && hold.bong.visible) {
      hold.bong.add(lit);
      lit.rotation.set(0, 0, 0);
      lit.position.set(0.05, 0.062, 0.012);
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
      const bx = tx + Math.sin(th) * 0.284;
      const by = ty - Math.cos(th) * 0.284;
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
          ? { key: "cig", at: cig.tilt, pose: PINCH }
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
