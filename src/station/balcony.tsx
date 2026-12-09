import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { useHub } from "../hub/client";
import {
  ASHTRAY,
  actSeconds,
  dragView,
  doorTarget,
  HAND,
  handReset,
  handStep,
  onBeat,
  SIP_COST,
  SIP_S,
  SMOKES,
} from "./balconystate";
import { sfx } from "./balconysound";
import { glowDot } from "./coastland";
import { buildBeaker } from "./beaker";
import { buildHand, CIGAR, FIST, GLASS, GRIP, PINCH } from "./fphands";
import { buildSmoke } from "./fpsmoke";
import { firstPersonReady, prepareFirstPerson } from "./fpbake";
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

// ---------------------------------------------------------------- the scanned props

/**
 * Markus's three props as 3D scans (public/station/hf/hand: the Blue Label bottle, the Cohiba and the
 * rocks glass, Hunyuan3D from his photos, textures as JPEG). Each builder below makes its own stand-in at
 * once and swaps in the scan when it has loaded; until then, or if it fails, the stand-in stays. The parts
 * that move (the whiskey's level, the ice, the ember and the ash) stay the builder's own.
 */
const SCANS = { bottle: "/station/hf/hand/bottle.glb", cigar: "/station/hf/hand/cigar.glb", tumbler: "/station/hf/hand/tumbler.glb" };
/** Which end of the cigar's scan (lying along x as made) is the cap with the band, the end held in the mouth. */
const SCAN_CIGAR_CAP_AT_PLUS_X = true;
const scans = new Map<string, Promise<THREE.Group>>();
function loadScan(url: string) {
  let p = scans.get(url);
  if (!p) {
    p = new GLTFLoader().loadAsync(url).then((g) => g.scene);
    scans.set(url, p);
  }
  return p;
}

/**
 * Loads `url`, clones it with its own materials, lets `fit` size and place it, adds it to `parent` and hides
 * the stand-in's `replaced` parts. `order` is the render order in the hand's pass (null outside it).
 */
function wearScan(
  url: string,
  parent: THREE.Object3D,
  replaced: THREE.Object3D[],
  order: number | null,
  fit: (model: THREE.Object3D, size: THREE.Vector3, box: THREE.Box3) => void,
  material?: (m: THREE.MeshStandardMaterial) => void,
) {
  let gone = false;
  const mats: THREE.Material[] = [];
  loadScan(url)
    .then((src) => {
      if (gone) return;
      const model = src.clone(true);
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = (mesh.material as THREE.MeshStandardMaterial).clone();
        // In the hand's pass (after its depth clear) everything is drawn as transparent, so it sorts against the fingers.
        if (order !== null) m.transparent = true;
        material?.(m);
        mesh.material = m;
        mats.push(m);
        if (order !== null) mesh.renderOrder = order;
      });
      const box = new THREE.Box3().setFromObject(model);
      fit(model, box.getSize(new THREE.Vector3()), box);
      parent.add(model);
      replaced.forEach((o) => (o.visible = false));
    })
    .catch(() => {});
  return () => {
    gone = true;
    mats.forEach((m) => m.dispose());
  };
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
  // The scanned glass in place of the drawn walls, base and rim: tinted, and see-through so the whiskey and ice show.
  const dropScan = wearScan(
    SCANS.tumbler,
    group,
    [back, wall, base, rim],
    hand ? 1004 : 5,
    (m, size, box) => {
      const k = 0.1 / size.y;
      m.scale.setScalar(k);
      m.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
    },
    (m) => {
      m.transparent = true;
      m.opacity = 0.42;
      m.depthWrite = false;
      m.roughness = 0.08;
      m.envMapIntensity = 2;
    },
  );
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
      dropScan();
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
  // The scanned bottle in place of the whole drawn one, at the same 0.29 m, standing on the same base.
  const dropScan = wearScan(SCANS.bottle, group, meshes, hand ? 1004 : null, (m, size, box) => {
    const k = 0.29 / size.y;
    m.scale.setScalar(k);
    m.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  });
  return {
    group,
    dispose() {
      dropScan();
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
      // The ashtray: a heavy round block of glass with a shallow dish, and what collects in it.
      tray: new THREE.CylinderGeometry(0.085, 0.08, 0.034, 40),
      dish: new THREE.CylinderGeometry(0.06, 0.055, 0.004, 32),
      fleck: new THREE.DodecahedronGeometry(0.0045, 0),
      cig: new THREE.CylinderGeometry(0.0042, 0.0042, 0.03, 8),
      cigar: new THREE.CylinderGeometry(0.0095, 0.0095, 0.045, 12),
      pack: new THREE.BoxGeometry(0.058, 0.014, 0.092),
    };
    const ashM = new THREE.MeshStandardMaterial({ color: "#8d8a84", roughness: 1 });
    const dishM = new THREE.MeshStandardMaterial({ color: "#2a2b2e", roughness: 0.35, metalness: 0.2 });
    const leafM = new THREE.MeshStandardMaterial({ color: "#5a3a22", roughness: 0.8 });
    // Up to 24 flecks and 6 stubs, laid out once at random spots in the dish; ASHTRAY says how many show.
    const tray = new THREE.Group();
    const dish = new THREE.Mesh(geos.dish, dishM);
    dish.position.y = 0.033;
    tray.add(new THREE.Mesh(geos.tray, glassM), dish);
    tray.children[0].position.y = 0.017;
    tray.children[0].renderOrder = 2;
    const flecks: THREE.Mesh[] = [];
    for (let i = 0; i < 24; i++) {
      const f = new THREE.Mesh(geos.fleck, ashM);
      const a = i * 2.39996, r = 0.012 + 0.04 * Math.sqrt((i + 0.5) / 24);
      f.position.set(Math.cos(a) * r, 0.036, Math.sin(a) * r);
      f.rotation.set(i * 1.3, i * 0.7, i * 2.1);
      f.scale.setScalar(0.6 + ((i * 37) % 10) / 12);
      f.visible = false;
      tray.add(f);
      flecks.push(f);
    }
    const stubs = Array.from({ length: 6 }, (_, i) => {
      const g = new THREE.Group();
      const a = i * 1.05 + 0.4;
      g.position.set(Math.cos(a) * 0.03, 0.04, Math.sin(a) * 0.03);
      g.rotation.set(Math.PI / 2, 0, a + Math.PI / 2);
      g.visible = false;
      tray.add(g);
      return g;
    });
    return { tumbler, bottle, steel, glassM, paper, geos, ashM, dishM, leafM, tray, flecks, stubs, shown: "" };
  }, []);
  const stand = useRef<THREE.Group>(null);
  const bottleRef = useRef<THREE.Group>(null);
  useEffect(
    () => () => {
      rig.tumbler.dispose();
      rig.bottle.dispose();
      Object.values(rig.geos).forEach((g) => g.dispose());
      [rig.steel, rig.glassM, rig.paper, rig.ashM, rig.dishM, rig.leafM].forEach((m) => m.dispose());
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
    // What has been tapped and put out in the ashtray.
    const key = `${ASHTRAY.flecks}:${ASHTRAY.stubs.join(",")}`;
    if (key !== rig.shown) {
      rig.shown = key;
      rig.flecks.forEach((f, i) => (f.visible = i < ASHTRAY.flecks));
      rig.stubs.forEach((g, i) => {
        const kind = ASHTRAY.stubs[i];
        g.visible = !!kind;
        g.clear();
        if (kind) g.add(new THREE.Mesh(kind === "cigar" ? rig.geos.cigar : rig.geos.cig, kind === "cigar" ? rig.leafM : rig.paper));
      });
    }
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
      <primitive object={rig.tray} position={[0.2, 0.75, -0.16]} />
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
  /**
   * `ash` 0..1: the grey column on the burning end (HAND.ash), grown until it falls. `lit`: false (the
   * default) is a fresh one, a plain tip with no ember, char, glow or ash; true once the lighter has caught it.
   */
  update: (len: number, glow: number, ash?: number, lit?: boolean) => void;
  tip: THREE.Object3D;
  /** The ash column, for the piece that drops off (HandProps copies its world transform). */
  ash: THREE.Mesh;
  dispose: () => void;
};

/**
 * A unit-length ash column (y 0..1) for a smoke of radius R: a touch narrower than the leaf, ragged at the
 * edge, with darker bands where each draw burnt (vertex colours). Scaled along y to its length.
 */
function ashGeometry(R: number, cigar: boolean) {
  const seg = cigar ? 18 : 10;
  const rows = 10;
  const g = new THREE.CylinderGeometry(R * 0.96, R * 0.9, 1, seg, rows).translate(0, 0.5, 0);
  const pos = g.getAttribute("position");
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const ragged = 1 + 0.06 * Math.sin(a * 5 + y * 23) + 0.04 * Math.sin(a * 11 - y * 41);
    if (Math.hypot(pos.getX(i), pos.getZ(i)) > 1e-6) {
      pos.setX(i, pos.getX(i) * ragged);
      pos.setZ(i, pos.getZ(i) * ragged);
    }
    const band = 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(y * 31 + Math.sin(a * 3)));
    // Darker at the end where it is oldest and at the burn line.
    const shade = band * (y < 0.08 ? 0.55 : y > 0.94 ? 0.7 : 1);
    col.set([shade, shade, shade * 0.97], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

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
  // The ash column: pale grey, banded darker where each draw burnt, a little ragged and narrower than the leaf.
  const columnM = new THREE.MeshStandardMaterial({
    color: "#e4e1d8",
    roughness: 1,
    vertexColors: true,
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
    ashGeometry(R, cigar),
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
  const column = new THREE.Mesh(geos[4], columnM);
  cap.visible = cigar;
  [tube, tail, cherry, cinder, cap, column].forEach((o) => (o.renderOrder = 1003));
  sprite.renderOrder = 1004;
  tilt.add(tube, tail, cinder, cherry, sprite, cap, column);
  /** The ember band's height, and the longest the ash grows before it drops. */
  const EMBER = cigar ? 0.006 : 0.004;
  const ASH_MAX = cigar ? 0.03 : 0.014;
  group.add(tilt);
  // The cigar's scan in place of the drawn leaf, cap and band: stood up along y with its band end (the cap)
  // at the mouth, slimmed to the drawn cigar's 19 mm and full length, and burnt down by a clipping plane at
  // the burn line (update), so the ember and the ash, still the builder's own, sit on its end.
  const burn = new THREE.Plane();
  const CAP_AT_PLUS_X = SCAN_CIGAR_CAP_AT_PLUS_X;
  const dropScan = cigar
    ? wearScan(
        SCANS.cigar,
        tilt,
        [tube, tail, cap],
        1003,
        (m, size) => {
          m.scale.set((SHORT + LONG) / size.x, (2 * R) / size.y, (2 * R) / size.z);
          m.rotation.z = CAP_AT_PLUS_X ? -Math.PI / 2 : Math.PI / 2;
          m.updateMatrixWorld(true);
          const b = new THREE.Box3().setFromObject(m);
          m.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
        },
        (mat) => {
          mat.clippingPlanes = [burn];
        },
      )
    : () => {};
  const yAxis = new THREE.Vector3();
  const burnAt = new THREE.Vector3();
  return {
    group,
    tilt,
    tip: cherry,
    ash: column,
    update(len, g, a = 0, isLit = false) {
      const l = SHORT + LONG * len;
      tube.scale.y = l;
      if (cigar) {
        tilt.updateWorldMatrix(true, false);
        yAxis.setFromMatrixColumn(tilt.matrixWorld, 1).normalize().negate();
        burn.setFromNormalAndCoplanarPoint(yAxis, tilt.localToWorld(burnAt.set(0, l, 0)));
      }
      // The burn line: a thin charred ring, the ember band glowing at the leaf's end, the ash column beyond it.
      cinder.visible = cherry.visible = sprite.visible = isLit;
      cinder.scale.y = 0.5;
      cinder.position.y = l + (cigar ? 0.002 : 0.00125);
      cherry.scale.y = EMBER / (cigar ? 0.008 : 0.005);
      cherry.position.y = l + EMBER / 2 + (cigar ? 0.002 : 0.001);
      const ashLen = isLit ? ASH_MAX * clamp(a, 0, 1) : 0;
      column.visible = ashLen > 0.0006;
      column.position.y = l + EMBER * 0.7;
      column.scale.y = Math.max(0.0006, ashLen + EMBER * 0.3);
      // Under ash the ember shows as a ring and a soft glow; bare, its whole face glows.
      const tipY = l + EMBER + ashLen;
      sprite.position.y = column.visible ? l + EMBER * 0.8 : tipY;
      ember.color.set("#ff5a1c").multiplyScalar(1 + g * 1.6);
      sprite.scale.setScalar(((cigar ? 0.022 : 0.014) + 0.03 * g) * (column.visible ? 0.75 : 1));
      glow.opacity = clamp(0.35 + g * 0.65, 0, 1);
    },
    dispose() {
      dropScan();
      geos.forEach((g) => g.dispose());
      [paper, filter, ash, columnM, ember, glow].forEach((m) => m.dispose());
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

  // In hand the bowl faces away from you, so the herb, the flame and the bowl are in view past the neck.
  const beaker = buildBeaker(true, Math.PI / 2);

  const lighter = new THREE.Group();
  const shell = new THREE.Mesh(geos[6], black);
  const hood = new THREE.Mesh(geos[7], steel);
  const flame = new THREE.Sprite(flameM);
  // A brighter, whiter core low in the flame, where it leaves the nozzle.
  const coreM = flameM.clone();
  coreM.color.set("#fff4d6");
  const core = new THREE.Sprite(coreM);
  shell.renderOrder = hood.renderOrder = 1003;
  flame.renderOrder = 1010;
  core.renderOrder = 1011;
  flame.position.y = 0.1;
  core.position.y = 0.092;
  lighter.add(shell, hood, flame, core);
  return {
    cart,
    bong: beaker.group,
    lighter,
    bowl: beaker.bowl,
    update(glow, bub, fl, time) {
      tip.color.set("#7ac8ff").multiplyScalar(0.5 + glow * 2.4);
      lamp.scale.setScalar(1 + glow * 0.4);
      beaker.update(bub, time, glow);
      lighter.visible = fl > 0.01;
      flame.scale
        .set(
          0.022 + 0.006 * Math.sin(time * 41),
          0.044 + 0.012 * Math.sin(time * 33 + 1),
          1,
        )
        .multiplyScalar(Math.min(1, fl * 3));
      core.scale.set(0.009, 0.018 + 0.004 * Math.sin(time * 47), 1).multiplyScalar(Math.min(1, fl * 3));
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      [steel, black, tip, tank, oil, flameM, coreM].forEach((m) => m.dispose());
      beaker.dispose();
    },
  };
}

type Held = "glass" | "cig" | "cigar" | "cart" | "bong" | "bottle" | "lighter";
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
    // A fist round the battery like round a glass, the thumb up, the mouthpiece standing clear above it.
    at: [0, 0.045, 0],
    thumb: [0, 1, 0],
    palm: [-1, 0, 0],
    grip: [0, 0.05, 0.018],
    turn: [0.2, 0.7, 0],
  },
  lighter: {
    // The left hand, a fist round the lighter's body, the thumb up by the hood.
    at: [0, -0.015, 0],
    thumb: [0, -1, 0],
    palm: [1, 0, 0],
    grip: [0, 0.055, 0.018],
    turn: [0.2, -0.7, 0],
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

/** A fist round something thin (the cart's battery), the thumb wrapped over the fingers. */
const ROD = { curl: [0.95, 1.0, 1.05, 1.1] as [number, number, number, number], thumb: 0.75, spread: 0.01 };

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

// The hands' skin and the smoke's atlas are baked off the main thread from the moment the station loads (fpbake.ts).
if (typeof window !== "undefined") void prepareFirstPerson();

/** Is `o` drawn: it and everything above it up to `root` visible? */
function shownIn(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p && p !== root; p = p.parent) if (!p.visible) return false;
  return true;
}

/** What is in your hands, once the hands are baked: walk mode that opens before then has them a moment later, never a stall. */
export function HandProps() {
  const [ready, setReady] = useState(firstPersonReady);
  useEffect(() => {
    if (ready) return;
    let on = true;
    void prepareFirstPerson().then(() => on && setReady(true));
    return () => {
      on = false;
    };
  }, [ready]);
  return ready ? <HeldHands /> : null;
}

/** What is in your hands, drawn over the view, and the smoke it makes in the room. */
function HeldHands() {
  const gl = useThree((s) => s.gl);
  // The cigar's scan burns down by a clipping plane (buildCigarette).
  useEffect(() => {
    gl.localClippingEnabled = true;
  }, [gl]);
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
    const smoke = buildSmoke();
    // Ash that drops off: in the world (not the hand's pass), a column piece and a few flakes that fall,
    // tumble and settle on the floor, then fade.
    const fall = new THREE.Group();
    const fallM = new THREE.MeshStandardMaterial({
      color: "#e4e1d8",
      roughness: 1,
      vertexColors: true,
      transparent: true,
    });
    const flakeGeo = new THREE.TetrahedronGeometry(1, 0);
    flakeGeo.setAttribute(
      "color",
      new THREE.BufferAttribute(
        new Float32Array(flakeGeo.getAttribute("position").count * 3).fill(0.8),
        3,
      ),
    );
    const bits = Array.from({ length: 14 }, () => {
      const mesh = new THREE.Mesh(flakeGeo, fallM);
      mesh.visible = false;
      mesh.castShadow = false;
      fall.add(mesh);
      return {
        mesh,
        vel: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        age: 9,
        floor: 0,
        s0: 1,
      };
    });
    const chunks = [cig, cigar].map((c) => {
      const mesh = new THREE.Mesh(c.ash.geometry, fallM);
      mesh.visible = false;
      fall.add(mesh);
      return { mesh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), age: 9, floor: 0, s0: 1 };
    });
    // Each hand and each thing held, in its own frame: the nearest of them to the eye is where the smoke drawn
    // after the hands begins (fpsmoke.ts). A hand, a 12 cm ball round its wrist; a held thing, its measured box's corners.
    const corners = (obj: THREE.Object3D) => {
      obj.updateWorldMatrix(true, true);
      const b = new THREE.Box3().setFromObject(obj).applyMatrix4(obj.matrixWorld.clone().invert());
      return [0, 1, 2, 3, 4, 5, 6, 7].map((k) => new THREE.Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z));
    };
    const fronts = [
      { obj: left.group, pts: [new THREE.Vector3()], r: 0.12 },
      { obj: right.group, pts: [new THREE.Vector3()], r: 0.12 },
      ...[tumbler.group, cig.group, cigar.group, gear.cart, gear.bong, bottle.group].map((obj) => ({ obj, pts: corners(obj), r: 0 })),
    ];
    return {
      fronts,
      fall,
      fallM,
      flakeGeo,
      bits,
      chunks,
      dropped: { v: 0 },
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
      smoke,
      tmp: new THREE.Vector3(),
      tip: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      lastTip: new THREE.Vector3(),
      hadTip: false,
      mouth: new THREE.Vector3(),
      glowAt: new THREE.Vector3(),
      glowCol: new THREE.Color(),
      /** The ember's brightness, easing towards what the draw asks of it. */
      ember: 0.25,
      /** The hands' own motion against the view: lag behind a turn, a step's bob, a breath. */
      sway: { yaw: 0, pitch: 0, vy: 0, vp: 0, lastYaw: 0, lastPitch: 0, started: false, phase: 0, speed: 0, lastX: 0, lastZ: 0 },
      swayM: new THREE.Matrix4(),
      swayQ: new THREE.Quaternion(),
      swayE: new THREE.Euler(),
      swayV: new THREE.Vector3(),
      one: new THREE.Vector3(1, 1, 1),
      look: new THREE.Euler(0, 0, 0, "YXZ"),
    };
  }, []);
  useEffect(() => onBeat(sfx), []);
  useEffect(
    () =>
      onBeat((b, v) => {
        if (b === "ashfall") parts.dropped.v = v ?? 1;
      }),
    [parts],
  );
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
      parts.smoke.dispose();
      parts.fallM.dispose();
      parts.flakeGeo.dispose();
    },
    [parts],
  );

  useFrame(({ camera, clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const time = clock.elapsedTime;
    const still = useHub.getState().prefs.reducedMotion;
    handStep(dt, camera.position.x, camera.position.z);
    const g = rig.current;
    if (!g) return;
    camera.updateMatrixWorld();
    // The hands are not bolted to the view: they lag a little behind a turn and catch up (a spring, not a
    // float), bob with each step and rise and fall with a slow breath. Small: a few centimetres at most.
    {
      const w = parts.sway;
      const look = parts.look.setFromQuaternion(camera.quaternion, "YXZ");
      if (!w.started) {
        Object.assign(w, { started: true, lastYaw: look.y, lastPitch: look.x, lastX: camera.position.x, lastZ: camera.position.z });
      }
      const dYaw = Math.atan2(Math.sin(look.y - w.lastYaw), Math.cos(look.y - w.lastYaw));
      const dPitch = look.x - w.lastPitch;
      w.lastYaw = look.y;
      w.lastPitch = look.x;
      // The turn drags the hands back by an angle that springs home (stiff and well damped).
      const K = 160;
      const D = 2 * Math.sqrt(K) * 0.9;
      w.vy += (-K * w.yaw - D * w.vy) * dt;
      w.vp += (-K * w.pitch - D * w.vp) * dt;
      w.yaw = clamp(w.yaw + w.vy * dt - dYaw * 0.32, -0.06, 0.06);
      w.pitch = clamp(w.pitch + w.vp * dt - dPitch * 0.32, -0.05, 0.05);
      const moved = Math.hypot(camera.position.x - w.lastX, camera.position.z - w.lastZ);
      w.lastX = camera.position.x;
      w.lastZ = camera.position.z;
      // Teleports (the dev hook, a seat) are not steps.
      const speed = dt > 0 && moved < 0.5 ? moved / dt : 0;
      w.speed += (Math.min(speed, 5) - w.speed) * Math.min(1, dt * 6);
      const s = clamp(w.speed / 2.6, 0, 1.4);
      w.phase += dt * (4 + 3.5 * s) * (s > 0.05 ? 1 : 0);
      const breath = Math.sin(time * 1.55);
      parts.swayV.set(
        Math.sin(w.phase) * 0.0045 * s,
        -Math.abs(Math.cos(w.phase)) * 0.005 * s + breath * 0.0011 - 0.004 * s,
        0,
      );
      parts.swayE.set(w.pitch + breath * 0.0025 + Math.sin(w.phase * 2) * 0.004 * s, w.yaw, w.yaw * 0.5 + Math.sin(w.phase) * 0.006 * s);
      parts.swayM.compose(parts.swayV, parts.swayQ.setFromEuler(parts.swayE), parts.one);
      // Reduced motion: the hands hold still in the view (walk.tsx drops the step's bob too).
      if (still) parts.swayM.identity();
    }
    g.matrix.multiplyMatrices(camera.matrixWorld, parts.swayM);
    g.matrixWorldNeedsUpdate = true;

    const {
      tumbler: glass,
      cig: cigarette,
      cigar,
      gear,
      hold,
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
    // A draw is held as long as the button is (balconystate.ts): where it is, not how far through a fixed time.
    const dv = dragView();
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
    // The ember breathes a little at rest and swells over a short moment when drawn on, then dies back slower.
    const emberWant = 0.25 + 0.08 * Math.sin(time * 3.1) + 0.06 * Math.sin(time * 7.3 + 1) + dv.pull * (0.85 + 0.12 * Math.sin(time * 11));
    parts.ember += (emberWant - parts.ember) * (1 - Math.exp(-dt * (emberWant > parts.ember ? 7 : 2.6)));
    let glow = parts.ember;
    let tipPos = null as THREE.Vector3 | null;
    let tipAt = null as THREE.Vector3 | null;
    // Lighting it brings it half way up; a draw brings it to the lips.
    const light = smooth(0, 0.2, lp) * (1 - smooth(0.7, 0.92, lp)) * 0.55;
    const lift = dragging ? dv.lift : light;
    const pull = dv.pull;
    const cig = smoke === "cigar" ? cigar : cigarette;
    cigarette.group.visible = smoke !== "cigar";
    cigar.group.visible = smoke === "cigar";
    if (hold.cig.visible) {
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
      cig.update(HAND.len, glow, HAND.ash, HAND.lit);
      // The ash just dropped (handStep fired 'ashfall' and zeroed HAND.ash): the piece breaks off where it was.
      if (parts.dropped.v > 0) {
        const floor = camera.position.y - 1.65;
        const chunk = parts.chunks[smoke === "cigar" ? 1 : 0];
        // Its length as it was, before the update above shrank the column to nothing.
        const ashLen = (smoke === "cigar" ? 0.03 : 0.014) * Math.min(1, parts.dropped.v);
        cig.ash.updateMatrixWorld(true);
        cig.ash.matrixWorld.decompose(chunk.mesh.position, chunk.mesh.quaternion, chunk.mesh.scale);
        chunk.mesh.scale.y = Math.max(0.002, ashLen);
        chunk.s0 = chunk.mesh.scale.x;
        chunk.vel.set((Math.random() - 0.5) * 0.15, -0.05, (Math.random() - 0.5) * 0.15);
        chunk.spin.set(Math.random() * 3 - 1.5, Math.random() * 2 - 1, 2 + Math.random() * 3);
        chunk.age = 0;
        chunk.floor = floor;
        chunk.mesh.visible = true;
        let n = 0;
        for (const b of parts.bits) {
          if (n >= 5 || b.age < 2.5) continue;
          n++;
          b.mesh.position.copy(chunk.mesh.position);
          b.mesh.quaternion.random();
          b.s0 = (smoke === "cigar" ? 0.0035 : 0.002) * (0.5 + Math.random());
          b.mesh.scale.setScalar(b.s0);
          b.vel.set((Math.random() - 0.5) * 0.3, Math.random() * 0.1, (Math.random() - 0.5) * 0.3);
          b.spin.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4);
          b.age = 0;
          b.floor = floor;
          b.mesh.visible = true;
        }
        parts.dropped.v = 0;
      }
      // The burning end, lit or not (the lighter is held under it while it catches); only a lit one smokes.
      tipAt = cig.tip.getWorldPosition(tip);
      if (HAND.lit) tipPos = tipAt;
    }

    if (!hold.cig.visible) parts.dropped.v = 0;
    // Falling ash: the column drops, flakes flutter (more drag), both settle on the floor and fade.
    for (const b of [...parts.chunks, ...parts.bits]) {
      if (!b.mesh.visible) continue;
      b.age += dt;
      const flake = b.mesh.geometry === parts.flakeGeo;
      const onFloor = b.mesh.position.y <= b.floor + 0.002;
      if (!onFloor) {
        b.vel.y -= 9.8 * dt;
        b.vel.multiplyScalar(Math.exp(-(flake ? 6 : 1.2) * dt));
        if (flake) b.vel.x += Math.sin(time * 9 + b.spin.x) * 0.4 * dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        b.mesh.rotation.x += b.spin.x * dt;
        b.mesh.rotation.y += b.spin.y * dt;
        b.mesh.rotation.z += b.spin.z * dt;
        if (b.mesh.position.y < b.floor) {
          b.mesh.position.y = b.floor + 0.002;
          // The column breaks as it lands: lies on its side.
          if (!flake) b.mesh.rotation.set(Math.PI / 2, b.mesh.rotation.y, 0);
        }
      }
      // On the floor it crumbles away to nothing (no pop), a few seconds after it lands.
      const fade = 1 - smooth(5, 7, b.age);
      b.mesh.visible = fade > 0.01;
      if (!flake) b.mesh.scale.x = b.mesh.scale.z = b.s0 * fade;
      else b.mesh.scale.setScalar(b.s0 * fade);
    }

    // The cart stands upright in the fist like a drink, mouthpiece up; a draw brings it up under the lips,
    // tipped a little towards you, and you suck on it like a straw. The bong stands in the hand and tips to
    // the lips, its water bubbling on a pull.
    hold.cart.visible = free && smoke === "vape";
    hold.bong.visible = free && smoke === "bong";
    if (hold.cart.visible || hold.bong.visible) {
      hold.cart.position.set(
        0.16 - 0.13 * lift,
        -0.26 + 0.08 * lift,
        -0.38 + 0.07 * lift,
      );
      hold.cart.rotation.set(0.1 + 0.55 * lift, 0, -0.12 * (1 - lift));
      // The real 0.45 m beaker: low in the view at rest; lit and drawn on, it is held up and out in front, the
      // whole of it in view (bowl turned away and to the left, clear of the hand, the herb glowing, the water bubbling and the
      // chamber filling white), its mouthpiece tipped towards you; it comes back down as the smoke is breathed out.
      const show = lighting
        ? smooth(0, 0.12, lp) * (1 - smooth(0.88, 1, lp))
        : dragging
          ? dv.lift
          : 0;
      hold.bong.position.set(
        0.2 - 0.1 * show,
        -0.47 + 0.11 * show,
        -0.62 - 0.1 * show,
      );
      hold.bong.rotation.set(-0.04 + 0.2 * show, 0.5 + 0.15 * show, 0);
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
    if (flame > 0 && hold.cig.visible && tipAt) {
      // Held upright under the burning end, its flame just touching the tip.
      hold.cig.add(lit);
      lit.rotation.set(0, 0, 0);
      hold.cig.updateMatrixWorld(true);
      hold.cig.worldToLocal(lit.position.copy(tipAt));
      lit.position.y -= 0.096;
    } else if (flame > 0 && hold.bong.visible) {
      hold.bong.add(lit);
      lit.rotation.set(0, 0, 0);
      // Under the bowl, a little outside it, the flame licking up into the herb.
      tmp.set(gear.bowl.x, 0, gear.bowl.z).normalize().multiplyScalar(0.014);
      lit.position.copy(gear.bowl).add(tmp).add(tmp.set(0, -0.1, 0));
    }
    gear.update(
      HAND.lit ? 0.3 + pull : 0,
      dragging ? dv.fill : 0,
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
            ? { key: "cart", at: hold.cart, pose: ROD }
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
    // With the left hand free, it holds the lighter while it burns.
    if (!HAND.glass && flame > 0 && lit.parent) {
      if (wrapL.parent !== lit) lit.add(wrapL);
      mount(wrapL, MOUNT.lighter);
      left.pose(FIST);
      wrapL.visible = true;
    } else if (wrapL.parent !== hold.glass) hold.glass.add(wrapL);

    // The ember (or the lighter's flame) lights the fingers near it, warm, brighter on a draw.
    if (flame > 0 && lit.parent) {
      lit.localToWorld(parts.glowAt.set(0, 0.1, 0)).applyMatrix4(camera.matrixWorldInverse);
      parts.glowCol.setRGB(1.0, 0.62, 0.26).multiplyScalar(1.6 * flame);
    } else if (tipPos) {
      parts.glowAt.copy(tipPos).applyMatrix4(camera.matrixWorldInverse);
      parts.glowCol.setRGB(1.0, 0.3, 0.06).multiplyScalar(0.08 + 1.1 * clamp((glow - 0.25) / 0.9, 0, 1));
    }
    const glowing = (flame > 0 && !!lit.parent) || !!tipPos;
    right.glow(glowing ? parts.glowAt : null, parts.glowCol);
    left.glow(glowing ? parts.glowAt : null, parts.glowCol);

    // Smoke: a thin wisp off the ember (less of it while it is drawn on: the draw takes it in), and the breath
    // out after each pull, starting as the hand comes away from the lips, as big as the draw was long.
    const fx = parts.smoke;
    if (tipPos && !still) {
      if (!parts.hadTip) parts.lastTip.copy(tipPos);
      fx.wisp(parts.lastTip, tipPos, 34 * (1 - 0.65 * dv.pull), dt);
      parts.lastTip.copy(tipPos);
    }
    parts.hadTip = !!tipPos;
    if (dragging && dv.out > 0 && HAND.phase === "down" && !still && smoke === "bong" && HAND.drawn < SMOKES.bong.cap) {
      // The bong's breath is a slow plume: out of the mouth, forward and up with the head tipped back, thinning over seconds.
      parts.mouth.set(0, -0.065, -0.11).applyMatrix4(camera.matrixWorld);
      camera.getWorldDirection(dir);
      tmp.setFromMatrixColumn(camera.matrixWorld, 1);
      dir.addScaledVector(tmp, 0.3).normalize();
      fx.plume(parts.mouth, dir, 34 * dv.out, dt);
    } else if (dragging && dv.out > 0 && HAND.phase === "down" && !still) {
      const env = dv.out * smooth(0, 0.12, HAND.t);
      const thick = (smoke === "bong" ? 1 : smoke === "vape" ? 0.7 : smoke === "cigar" ? 0.45 : 0.25) * (0.5 + 0.5 * dv.amount);
      // From the mouth, forward and a little down, then it slows and rises.
      parts.mouth.set(0, -0.065, -0.11).applyMatrix4(camera.matrixWorld);
      camera.getWorldDirection(dir);
      tmp.setFromMatrixColumn(camera.matrixWorld, 1);
      dir.addScaledVector(tmp, -0.18).normalize();
      // A bong (or a big vape pull) breathes out a cloud, not a puff: more of it, as well as thicker.
      fx.breath(parts.mouth, dir, 75 * env * (1 + 2 * Math.max(0, thick - 0.5)), dt, thick);
    }
    // Pale by day, dark at night.
    const night = clamp((SKY.uExposure.value - 1.5) / 4, 0, 1);
    const lum = 0.7 - 0.4 * night;
    let front = Infinity;
    for (const f of parts.fronts) {
      if (!shownIn(f.obj, g)) continue;
      for (const pt of f.pts) {
        tmp.copy(pt).applyMatrix4(f.obj.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        front = Math.min(front, -tmp.z - f.r);
      }
    }
    fx.step(dt, time, camera, airAt(camera.position.x, camera.position.y, camera.position.z), lum, front === Infinity ? 0 : Math.max(0, front), still);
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
      <primitive object={parts.fall} />
      <primitive object={parts.smoke.far} />
      <primitive object={parts.smoke.near} />
    </>
  );
}
