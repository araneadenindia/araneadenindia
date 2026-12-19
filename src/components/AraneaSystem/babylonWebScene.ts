import { Engine } from '@babylonjs/core/Engines/engine';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateGreasedLine } from '@babylonjs/core/Meshes/Builders/greasedLineBuilder';
import { GreasedLineMeshMaterialType } from '@babylonjs/core/Materials/GreasedLine/greasedLineMaterialInterfaces';
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';

export interface BabylonWebController {
  setTargetProgress: (progress: number, immediate?: boolean) => void;
  setActive: (active: boolean) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

interface LegRig {
  side: -1 | 1;
  index: number; // 0..3 front -> rear
  coxaPivot: TransformNode;
  patellaPivot: TransformNode;
  tarsusPivot: TransformNode;
  baseCoxaYaw: number;
  baseCoxaPitch: number;
  basePatellaPitch: number;
  baseTarsusPitch: number;
  gaitPhaseOffset: number;
}

/**
 * Generates an inline procedural HDR-inspired studio reflection cubemap
 * so obsidian spider chitin catches realistic cool silver + crimson rim speculars
 * without external network asset fetches.
 */
function createStudioEnvironmentTexture(scene: Scene): RawCubeTexture {
  const size = 16;
  const faces: Uint8Array[] = [];

  // Face order in Babylon RawCubeTexture: +X, -X, +Y, -Y, +Z, -Z
  for (let face = 0; face < 6; face++) {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / (size - 1)) * 2 - 1;
        const v = (y / (size - 1)) * 2 - 1;
        const idx = (y * size + x) * 4;

        let r = 10;
        let g = 11;
        let b = 15;

        // Top studio softbox (+Y -> face 2)
        if (face === 2) {
          const dist = Math.hypot(u, v);
          const softbox = Math.max(0, 1 - dist * 0.85);
          r += Math.round(softbox * 185);
          g += Math.round(softbox * 195);
          b += Math.round(softbox * 225);
        }

        // Right crimson studio rim light (+X -> face 0)
        if (face === 0) {
          const dist = Math.hypot(u * 0.8, v - 0.15);
          const rim = Math.max(0, 1 - dist * 0.9);
          r += Math.round(rim * 225);
          g += Math.round(rim * 22);
          b += Math.round(rim * 48);
        }

        // Left cool fill panel (-X -> face 1)
        if (face === 1) {
          const dist = Math.hypot(u, v + 0.1);
          const fill = Math.max(0, 1 - dist * 0.95);
          r += Math.round(fill * 90);
          g += Math.round(fill * 110);
          b += Math.round(fill * 150);
        }

        // Front subtle horizon sheen (+Z -> face 4)
        if (face === 4) {
          const band = Math.max(0, 1 - Math.abs(v - 0.35) * 2.2);
          r += Math.round(band * 70);
          g += Math.round(band * 75);
          b += Math.round(band * 95);
        }

        data[idx] = Math.min(255, r);
        data[idx + 1] = Math.min(255, g);
        data[idx + 2] = Math.min(255, b);
        data[idx + 3] = 255;
      }
    }
    faces.push(data);
  }

  return new RawCubeTexture(
    scene,
    faces,
    size,
    Constants.TEXTUREFORMAT_RGBA,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
    false,
    false
  );
}

/** Smooth hermite interpolation helper */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createBabylonWebScene(
  canvas: HTMLCanvasElement,
  initialWidth: number,
  initialHeight: number,
  reducedMotion: boolean
): BabylonWebController | null {
  let engine: Engine;
  try {
    engine = new Engine(canvas, initialWidth > 768, {
      alpha: true,
      antialias: initialWidth > 768,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
      stencil: true,
      premultipliedAlpha: false,
    });
  } catch {
    return null;
  }

  engine.setHardwareScalingLevel(1);
  engine.setSize(initialWidth, initialHeight);

  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  scene.autoClear = true;

  const envTex = createStudioEnvironmentTexture(scene);
  scene.environmentTexture = envTex;
  scene.environmentIntensity = 1.25;

  // Camera
  const camera = new FreeCamera('ecoCam', new Vector3(0, 0.35, -8.2), scene);
  camera.setTarget(new Vector3(0, 0.05, 0));
  camera.fov = 0.72;
  camera.minZ = 0.1;
  camera.maxZ = 60;

  // Studio Lights
  const hemiLight = new HemisphericLight('hemi', new Vector3(-0.3, 1, -0.4), scene);
  hemiLight.diffuse = new Color3(0.75, 0.8, 0.92);
  hemiLight.groundColor = new Color3(0.05, 0.04, 0.06);
  hemiLight.intensity = 0.55;

  const keyLight = new DirectionalLight('key', new Vector3(0.55, -0.7, 0.45), scene);
  keyLight.diffuse = new Color3(0.95, 0.97, 1.0);
  keyLight.specular = new Color3(1.0, 1.0, 1.0);
  keyLight.intensity = 3.1;

  const crimsonRim = new PointLight('crimsonRim', new Vector3(2.8, 2.2, -1.6), scene);
  crimsonRim.diffuse = new Color3(0.96, 0.14, 0.28);
  crimsonRim.specular = new Color3(1.0, 0.26, 0.36);
  crimsonRim.intensity = 22;
  crimsonRim.range = 20;

  const fillLight = new PointLight('fill', new Vector3(-2.8, 1.4, -4.5), scene);
  fillLight.diffuse = new Color3(0.45, 0.52, 0.68);
  fillLight.specular = new Color3(0.85, 0.9, 1.0);
  fillLight.intensity = 14;
  fillLight.range = 22;

  // Bloom / Glow layer for selective crimson silk & spider crest highlights
  const glowLayer = new GlowLayer('araneaGlow', scene, {
    mainTextureFixedSize: initialWidth <= 768 ? 256 : 512,
    blurKernelSize: initialWidth <= 768 ? 24 : 36,
  });
  glowLayer.intensity = 0.68;

  // ── MASTER WEB GROUP (Positioned & angled cleanly in 3D right/upper focal zone) ──
  const webRoot = new TransformNode('webRoot', scene);
  const positionWebForViewport = (w: number) => {
    if (w <= 768) {
      webRoot.position.set(0.65, 1.25, 0.6);
      webRoot.scaling.setAll(0.76);
    } else if (w <= 1120) {
      webRoot.position.set(1.85, 0.85, 0.2);
      webRoot.scaling.setAll(0.92);
    } else {
      webRoot.position.set(2.45, 0.85, 0);
      webRoot.scaling.setAll(1.04);
    }
  };
  positionWebForViewport(initialWidth);
  webRoot.rotation.set(-0.46, 0.38, -0.14);

  // ── 1. BUILD ORGANIC 3D CATENARY WEB WITH BABYLON GREASEDLINE ──
  const spokeCount = 16;
  const ringCount = 11;
  const maxRadius = 6.2;

  const spokeAngles = Array.from({ length: spokeCount }, (_, i) => {
    const base = (i / spokeCount) * Math.PI * 2;
    return base + Math.sin(i * 2.3) * 0.04;
  });

  const getSpokePoint = (spokeIdx: number, t: number): Vector3 => {
    const angle = spokeAngles[((spokeIdx % spokeCount) + spokeCount) % spokeCount];
    const len = maxRadius * (0.91 + Math.cos(spokeIdx * 1.9) * 0.09);
    const r = t * len;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    // Authentic 3D parabolic web funnel tension depth
    const z = Math.pow(t, 1.45) * 0.68 + Math.sin(spokeIdx * 1.4) * 0.05 * t;
    return new Vector3(x, y, z);
  };

  // A. Radial Spokes
  const crimsonSpokeIndices = new Set([1, 4, 7, 10, 13]);
  const spokeLines: Array<{ mesh: ReturnType<typeof CreateGreasedLine>; isCrimson: boolean; order: number }> = [];

  for (let i = 0; i < spokeCount; i++) {
    const isCrimson = crimsonSpokeIndices.has(i);
    const pts: Vector3[] = [];
    const segs = 12;
    for (let s = 0; s <= segs; s++) {
      pts.push(getSpokePoint(i, s / segs));
    }

    const spokeMesh = CreateGreasedLine(
      `spoke_${i}`,
      { points: pts },
      {
        materialType: GreasedLineMeshMaterialType.MATERIAL_TYPE_SIMPLE,
        color: isCrimson ? new Color3(0.92, 0.11, 0.23) : new Color3(0.56, 0.6, 0.68),
        width: isCrimson ? 0.022 : 0.013,
        sizeAttenuation: false,
        visibility: 0,
      },
      scene
    );
    spokeMesh.parent = webRoot;
    if (spokeMesh.material) {
      spokeMesh.material.alpha = isCrimson ? 0.85 : 0.44;
      if (!isCrimson) glowLayer.addExcludedMesh(spokeMesh);
    }
    spokeLines.push({ mesh: spokeMesh, isCrimson, order: i / spokeCount });
  }

  // B. Concentric Spiral Rings (Continuous outward spiral segments with catenary sag)
  interface SpiralRingEntry {
    mesh: ReturnType<typeof CreateGreasedLine>;
    ringIndex: number;
    isCrimson: boolean;
    points: Vector3[];
  }
  const spiralRings: SpiralRingEntry[] = [];
  const dewNodes: Array<{ mesh: ReturnType<typeof CreateSphere>; ringIndex: number }> = [];

  const nodeMat = new PBRMaterial('dewMat', scene);
  nodeMat.albedoColor = new Color3(0.95, 0.14, 0.28);
  nodeMat.emissiveColor = new Color3(0.89, 0.09, 0.22);
  nodeMat.metallic = 0.2;
  nodeMat.roughness = 0.1;

  for (let r = 0; r < ringCount; r++) {
    const ratio = (r + 1) / ringCount;
    const tBase = 0.09 + Math.pow(ratio, 1.24) * 0.86;
    const isCrimsonRing = r === 2 || r === 5 || r === 8 || r === 10;

    const ringPts: Vector3[] = [];
    const subSegs = 5;

    for (let i = 0; i < spokeCount; i++) {
      const t1 = tBase + (i / spokeCount) * (0.045 / ringCount);
      const t2 = tBase + ((i + 1) / spokeCount) * (0.045 / ringCount);
      const p1 = getSpokePoint(i, t1);
      const p2 = getSpokePoint(i + 1, t2);
      const mid = p1.add(p2).scale(0.5);
      // Natural catenary inward tension sag toward web hub
      mid.scaleInPlace(0.925);
      mid.z -= 0.03 * ratio;

      for (let k = 0; k < subSegs; k++) {
        const u = k / subSegs;
        const oneMinusU = 1 - u;
        const pt = p1
          .scale(oneMinusU * oneMinusU)
          .add(mid.scale(2 * oneMinusU * u))
          .add(p2.scale(u * u));
        ringPts.push(pt);
      }

      if (isCrimsonRing && i % 3 === 0) {
        const node = CreateSphere(`dew_${r}_${i}`, { diameter: 0.045, segments: 8 }, scene);
        node.position.copyFrom(p1);
        node.material = nodeMat;
        node.parent = webRoot;
        node.scaling.setAll(0.001);
        dewNodes.push({ mesh: node, ringIndex: r });
      }
    }
    // Close segment seamlessly to start of next turn
    ringPts.push(getSpokePoint(0, tBase + 0.045 / ringCount));

    const ringMesh = CreateGreasedLine(
      `ring_${r}`,
      { points: ringPts },
      {
        materialType: GreasedLineMeshMaterialType.MATERIAL_TYPE_SIMPLE,
        color: isCrimsonRing ? new Color3(0.92, 0.11, 0.24) : new Color3(0.62, 0.66, 0.75),
        width: isCrimsonRing ? 0.02 : 0.011,
        sizeAttenuation: false,
        visibility: 0,
      },
      scene
    );
    ringMesh.parent = webRoot;
    if (ringMesh.material) {
      ringMesh.material.alpha = isCrimsonRing ? 0.88 : 0.38;
      if (!isCrimsonRing) glowLayer.addExcludedMesh(ringMesh);
    }

    spiralRings.push({
      mesh: ringMesh,
      ringIndex: r,
      isCrimson: isCrimsonRing,
      points: ringPts,
    });
  }

  // ── 2. BUILD ANATOMICALLY ARTICULATED PBR SPIDER ──
  const chitinMat = new PBRMaterial('spiderChitin', scene);
  chitinMat.albedoColor = new Color3(0.028, 0.03, 0.04);
  chitinMat.metallic = 0.38;
  chitinMat.roughness = 0.19;
  chitinMat.clearCoat.isEnabled = true;
  chitinMat.clearCoat.intensity = 1.0;
  chitinMat.clearCoat.roughness = 0.09;

  const legChitinMat = new PBRMaterial('spiderLegChitin', scene);
  legChitinMat.albedoColor = new Color3(0.042, 0.045, 0.058);
  legChitinMat.metallic = 0.32;
  legChitinMat.roughness = 0.26;
  legChitinMat.clearCoat.isEnabled = true;
  legChitinMat.clearCoat.intensity = 0.8;
  legChitinMat.clearCoat.roughness = 0.14;

  const crestMat = new PBRMaterial('spiderCrest', scene);
  crestMat.albedoColor = new Color3(0.89, 0.09, 0.22);
  crestMat.emissiveColor = new Color3(0.55, 0.04, 0.11);
  crestMat.metallic = 0.25;
  crestMat.roughness = 0.18;
  crestMat.clearCoat.isEnabled = true;

  const eyeMat = new PBRMaterial('spiderEyes', scene);
  eyeMat.albedoColor = new Color3(0.01, 0.01, 0.015);
  eyeMat.metallic = 0.15;
  eyeMat.roughness = 0.02;
  eyeMat.clearCoat.isEnabled = true;
  eyeMat.clearCoat.intensity = 1.0;

  // Spider Root (moves & orients along web)
  const spiderRoot = new TransformNode('spiderRoot', scene);
  spiderRoot.parent = webRoot;

  // Body tilt & breathing pivot
  const spiderBody = new TransformNode('spiderBody', scene);
  spiderBody.parent = spiderRoot;

  // Cephalothorax (Prosoma) — forward thorax
  const thorax = CreateSphere('thorax', { diameter: 0.34, segments: 20 }, scene);
  thorax.scaling.set(0.95, 0.68, 1.12);
  thorax.position.set(0, 0.04, 0.14);
  thorax.material = chitinMat;
  thorax.parent = spiderBody;
  glowLayer.addExcludedMesh(thorax);

  // Pedicel (narrow waist)
  const pedicel = CreateCylinder('pedicel', { height: 0.14, diameter: 0.09, tessellation: 12 }, scene);
  pedicel.rotation.x = Math.PI / 2;
  pedicel.position.set(0, 0.02, -0.04);
  pedicel.material = legChitinMat;
  pedicel.parent = spiderBody;
  glowLayer.addExcludedMesh(pedicel);

  // Abdomen Pivot (for subtle living breathing pulse)
  const abdomenPivot = new TransformNode('abdomenPivot', scene);
  abdomenPivot.position.set(0, 0.03, -0.07);
  abdomenPivot.parent = spiderBody;

  const abdomen = CreateSphere('abdomen', { diameter: 0.56, segments: 24 }, scene);
  abdomen.scaling.set(0.92, 0.78, 1.24);
  abdomen.position.set(0, 0.05, -0.32);
  abdomen.material = chitinMat;
  abdomen.parent = abdomenPivot;
  glowLayer.addExcludedMesh(abdomen);

  // Subtle Crimson Aranea Crest on Dorsal Abdomen
  const dorsalArc = CreateTorus(
    'dorsalArc',
    { diameter: 0.28, thickness: 0.024, tessellation: 28 },
    scene
  );
  dorsalArc.scaling.set(1.0, 0.55, 1.25);
  dorsalArc.position.set(0, 0.255, -0.31);
  dorsalArc.rotation.x = 0.08;
  dorsalArc.material = crestMat;
  dorsalArc.parent = abdomenPivot;

  // Twin Rear Spinnerets (where silk emits!)
  const spinneretAnchor = new TransformNode('spinneretAnchor', scene);
  spinneretAnchor.position.set(0, -0.02, -0.66);
  spinneretAnchor.parent = abdomenPivot;

  for (const side of [-1, 1] as const) {
    const sp = CreateCylinder(
      `spinneret_${side}`,
      { height: 0.1, diameterTop: 0.038, diameterBottom: 0.014, tessellation: 10 },
      scene
    );
    sp.rotation.x = Math.PI * 0.44;
    sp.rotation.z = side * 0.22;
    sp.position.set(side * 0.045, 0, 0.03);
    sp.material = legChitinMat;
    sp.parent = spinneretAnchor;
    glowLayer.addExcludedMesh(sp);
  }

  // Cluster of 6 Glossy Spider Eyes + Twin Chelicerae
  const eyePositions: Array<[number, number, number, number]> = [
    [-0.042, 0.085, 0.31, 0.038],
    [0.042, 0.085, 0.31, 0.038],
    [-0.092, 0.075, 0.285, 0.026],
    [0.092, 0.075, 0.285, 0.026],
    [-0.068, 0.118, 0.275, 0.022],
    [0.068, 0.118, 0.275, 0.022],
  ];
  eyePositions.forEach(([ex, ey, ez, ed], idx) => {
    const eye = CreateSphere(`eye_${idx}`, { diameter: ed, segments: 10 }, scene);
    eye.position.set(ex, ey, ez);
    eye.material = eyeMat;
    eye.parent = spiderBody;
    glowLayer.addExcludedMesh(eye);
  });

  // Pedipalps (Twin articulated front feelers)
  const palpNodes: TransformNode[] = [];
  for (const side of [-1, 1] as const) {
    const palpRoot = new TransformNode(`palp_${side}`, scene);
    palpRoot.position.set(side * 0.075, 0.02, 0.28);
    palpRoot.parent = spiderBody;

    const pSeg1 = CreateCapsule(`pSeg1_${side}`, { radius: 0.017, height: 0.15, tessellation: 8 }, scene);
    pSeg1.rotation.x = Math.PI * 0.42;
    pSeg1.rotation.z = -side * 0.28;
    pSeg1.position.set(side * 0.025, 0.01, 0.06);
    pSeg1.material = legChitinMat;
    pSeg1.parent = palpRoot;
    glowLayer.addExcludedMesh(pSeg1);

    const pSeg2 = CreateCapsule(`pSeg2_${side}`, { radius: 0.014, height: 0.13, tessellation: 8 }, scene);
    pSeg2.rotation.x = Math.PI * 0.68;
    pSeg2.position.set(side * 0.04, -0.035, 0.135);
    pSeg2.material = legChitinMat;
    pSeg2.parent = palpRoot;
    glowLayer.addExcludedMesh(pSeg2);

    palpNodes.push(palpRoot);
  }

  // 8 Articulated 3-Segment Legs (Coxa -> Femur -> Patella -> Tibia -> Tarsus)
  const legSpecs = [
    // Leg I (Front long sensing/reaching legs)
    { z: 0.22, yaw: 0.92, femurLen: 0.56, tibiaLen: 0.52, tarsusLen: 0.36, coxaPitch: 0.58, patellaPitch: -1.12, tarsusPitch: -0.45 },
    // Leg II (Mid-front)
    { z: 0.16, yaw: 0.42, femurLen: 0.50, tibiaLen: 0.48, tarsusLen: 0.32, coxaPitch: 0.54, patellaPitch: -1.08, tarsusPitch: -0.44 },
    // Leg III (Mid-rear)
    { z: 0.10, yaw: -0.25, femurLen: 0.44, tibiaLen: 0.42, tarsusLen: 0.28, coxaPitch: 0.50, patellaPitch: -1.04, tarsusPitch: -0.42 },
    // Leg IV (Posterior long anchor/spinning legs)
    { z: 0.04, yaw: -0.88, femurLen: 0.54, tibiaLen: 0.52, tarsusLen: 0.38, coxaPitch: 0.56, patellaPitch: -1.14, tarsusPitch: -0.46 },
  ];

  const legRigs: LegRig[] = [];

  for (const side of [-1, 1] as const) {
    legSpecs.forEach((spec, idx) => {
      // Coxa attachment on prosoma
      const coxaPivot = new TransformNode(`coxa_${side}_${idx}`, scene);
      coxaPivot.position.set(side * 0.135, 0.035, spec.z);
      coxaPivot.parent = spiderBody;
      // Rotate outward along X-axis per side (yaw rotates around Y, pitch arches upward)
      const baseCoxaYaw = side === 1 ? -spec.yaw : Math.PI + spec.yaw;
      coxaPivot.rotation.set(0, baseCoxaYaw, spec.coxaPitch);

      // Joint ball
      const coxaBall = CreateSphere(`coxaBall_${side}_${idx}`, { diameter: 0.048, segments: 8 }, scene);
      coxaBall.material = legChitinMat;
      coxaBall.parent = coxaPivot;
      glowLayer.addExcludedMesh(coxaBall);

      // Femur extends along +X of coxaPivot
      const femur = CreateCapsule(
        `femur_${side}_${idx}`,
        { radius: 0.024, height: spec.femurLen, tessellation: 8 },
        scene
      );
      femur.rotation.z = Math.PI / 2;
      femur.position.set(spec.femurLen * 0.5, 0, 0);
      femur.material = chitinMat;
      femur.parent = coxaPivot;
      glowLayer.addExcludedMesh(femur);

      // Patella Knee Pivot at tip of femur
      const patellaPivot = new TransformNode(`patella_${side}_${idx}`, scene);
      patellaPivot.position.set(spec.femurLen, 0, 0);
      patellaPivot.parent = coxaPivot;
      patellaPivot.rotation.z = spec.patellaPitch;

      const kneeBall = CreateSphere(`kneeBall_${side}_${idx}`, { diameter: 0.04, segments: 8 }, scene);
      kneeBall.material = legChitinMat;
      kneeBall.parent = patellaPivot;
      glowLayer.addExcludedMesh(kneeBall);

      // Tibia + Metatarsus sweeping downward
      const tibia = CreateCapsule(
        `tibia_${side}_${idx}`,
        { radius: 0.017, height: spec.tibiaLen, tessellation: 8 },
        scene
      );
      tibia.rotation.z = Math.PI / 2;
      tibia.position.set(spec.tibiaLen * 0.5, 0, 0);
      tibia.material = legChitinMat;
      tibia.parent = patellaPivot;
      glowLayer.addExcludedMesh(tibia);

      // Tarsus Pivot at end of tibia
      const tarsusPivot = new TransformNode(`tarsusPivot_${side}_${idx}`, scene);
      tarsusPivot.position.set(spec.tibiaLen, 0, 0);
      tarsusPivot.parent = patellaPivot;
      tarsusPivot.rotation.z = spec.tarsusPitch;

      const tarsus = CreateCylinder(
        `tarsus_${side}_${idx}`,
        {
          height: spec.tarsusLen,
          diameterTop: 0.024,
          diameterBottom: 0.006,
          tessellation: 8,
        },
        scene
      );
      tarsus.rotation.z = -Math.PI / 2;
      tarsus.position.set(spec.tarsusLen * 0.5, 0, 0);
      tarsus.material = legChitinMat;
      tarsus.parent = tarsusPivot;
      glowLayer.addExcludedMesh(tarsus);

      // Alternating tetrapod gait: (L0, R1, L2, R3) vs (R0, L1, R2, L3)
      const isGroupA = (side === -1 && idx % 2 === 0) || (side === 1 && idx % 2 === 1);
      legRigs.push({
        side,
        index: idx,
        coxaPivot,
        patellaPivot,
        tarsusPivot,
        baseCoxaYaw,
        baseCoxaPitch: spec.coxaPitch,
        basePatellaPitch: spec.patellaPitch,
        baseTarsusPitch: spec.tarsusPitch,
        gaitPhaseOffset: isGroupA ? 0 : Math.PI,
      });
    });
  }

  // Live spinneret silk thread connecting spider's spinneret to active weaving strand
  const liveSilkMat = new StandardMaterial('liveSilkMat', scene);
  liveSilkMat.emissiveColor = new Color3(0.95, 0.14, 0.28);
  liveSilkMat.disableLighting = true;
  liveSilkMat.alpha = 0.85;

  const liveDragline = CreateCylinder(
    'liveDragline',
    { height: 1, diameter: 0.016, tessellation: 6 },
    scene
  );
  liveDragline.material = liveSilkMat;
  liveDragline.parent = webRoot;
  liveDragline.isVisible = false;

  // Helper to stretch a thin live silk filament between two local webRoot vectors
  const updateLiveSilkSegment = (from: Vector3, to: Vector3, visible: boolean) => {
    if (!visible) {
      liveDragline.isVisible = false;
      return;
    }
    const diff = to.subtract(from);
    const dist = diff.length();
    if (dist < 0.05) {
      liveDragline.isVisible = false;
      return;
    }
    liveDragline.isVisible = true;
    liveDragline.position.copyFrom(from.add(to).scale(0.5));
    liveDragline.scaling.set(1, dist, 1);

    const yAxis = diff.scale(1 / dist);
    const refUp = Math.abs(yAxis.z) < 0.9 ? new Vector3(0, 0, -1) : new Vector3(1, 0, 0);
    const xAxis = Vector3.Cross(refUp, yAxis).normalize();
    const zAxis = Vector3.Cross(xAxis, yAxis).normalize();
    liveDragline.rotationQuaternion = Quaternion.RotationQuaternionFromAxis(xAxis, yAxis, zAxis);
  };

  // ── 3. SCROLL CHOREOGRAPHY + CONTINUOUS LIVING ANIMATION LOOP ──
  let targetProgress = reducedMotion ? 1 : 0.08;
  let currentProgress = targetProgress;
  let prevSpiderPos = new Vector3(0, 3.2, -0.5);
  let crawlCycle = 0;
  let crawlIntensity = 0;
  let isActive = true;
  let startTime = performance.now();

  const evaluateSpiderAndWeb = (p: number, timeSec: number, dt: number) => {
    // 1. Radial Anchor Spokes grow outward smoothly (0.00 -> 0.30)
    const spokePhase = smoothstep(0.0, 0.30, p);
    for (const spoke of spokeLines) {
      const localSpokeP = smoothstep(spoke.order * 0.35, 0.35 + spoke.order * 0.65, spokePhase);
      if (spoke.mesh.greasedLineMaterial) {
        spoke.mesh.greasedLineMaterial.visibility = localSpokeP;
      }
    }

    // 2. Concentric Spiral Rings weave outward sequentially (0.20 -> 0.92)
    const weavePhase = smoothstep(0.20, 0.92, p);
    let activeRingIdx = 0;
    let activeRingFrac = 0;

    for (const ring of spiralRings) {
      const rStart = (ring.ringIndex / ringCount) * 0.85;
      const rEnd = rStart + 0.15 + (1 / ringCount) * 0.72;
      const vis = smoothstep(rStart, Math.min(1, rEnd), weavePhase);
      if (ring.mesh.greasedLineMaterial) {
        ring.mesh.greasedLineMaterial.visibility = vis;
      }
      if (vis > 0.01 && vis < 0.995) {
        activeRingIdx = ring.ringIndex;
        activeRingFrac = vis;
      } else if (vis >= 0.995) {
        activeRingIdx = ring.ringIndex;
        activeRingFrac = 1;
      }
    }

    // Dew drop nodes blossom smoothly as rings reach them
    for (const d of dewNodes) {
      const rStart = (d.ringIndex / ringCount) * 0.85;
      const nodeGrow = smoothstep(rStart + 0.04, rStart + 0.16, weavePhase);
      const s = Math.max(0.001, nodeGrow * (0.92 + Math.sin(timeSec * 2.4 + d.ringIndex) * 0.12));
      d.mesh.scaling.setAll(s);
    }

    // 3. Spider Emergence, Visible Spiral Weaving Orbit, and Sovereign Perch
    let spiderPos: Vector3;
    let facingTarget: Vector3;
    let silkAnchorPoint: Vector3 | null = null;
    let spiderScale = 1.28;

    if (p < 0.20) {
      // Phase 1: Spider drops smoothly down visible vertical anchor thread onto web hub
      const dropT = smoothstep(0.0, 0.20, p);
      spiderPos = new Vector3(
        0.08 * (1 - dropT),
        1.45 - dropT * 1.25,
        -0.24 + dropT * 0.12
      );
      facingTarget = new Vector3(0.15, -1.2, -0.12);
      silkAnchorPoint = new Vector3(0.08, 2.25, -0.24);
      spiderScale = 1.05 + dropT * 0.23;
    } else if (p < 0.92) {
      // Phase 2: Spider stays inside visible focal zone around the web hub,
      // actively crawling along a 1.75-turn weaving spiral while casting live crimson silk to the active outer ring
      const activeRing = spiralRings[Math.min(activeRingIdx, spiralRings.length - 1)];
      const pts = activeRing.points;
      const fIdx = activeRingFrac * (pts.length - 1);
      const i0 = Math.min(pts.length - 2, Math.floor(fIdx));
      const frac = fIdx - i0;
      const outerRingPoint = Vector3.Lerp(pts[i0], pts[i0 + 1], frac);

      const crawlT = smoothstep(0.20, 0.92, p);
      const orbitAngle = -Math.PI * 0.65 + crawlT * Math.PI * 3.4;
      const orbitRadius = 0.25 + Math.sin(crawlT * Math.PI) * 0.95;
      const funnelZ = Math.pow(orbitRadius / maxRadius, 1.45) * 0.68 - 0.12;

      const x = Math.cos(orbitAngle) * orbitRadius - 0.22;
      const y = Math.sin(orbitAngle) * orbitRadius * 0.72 + 0.1;
      spiderPos = new Vector3(x, y, funnelZ);

      // Compute tangent direction along the crawl spiral so legs step forward naturally
      const tangentAngle = orbitAngle + Math.PI * 0.5;
      facingTarget = new Vector3(
        x + Math.cos(tangentAngle) * 0.75,
        y + Math.sin(tangentAngle) * 0.75 * 0.72,
        funnelZ
      );

      // Live glowing crimson silk strand connects spider's spinneret directly to the active ring being woven
      silkAnchorPoint = outerRingPoint;
      spiderScale = 1.28 + crawlT * 0.08;
    } else {
      // Phase 3: Smoothly glide onto poised sovereign perch facing the headline
      const settleT = smoothstep(0.92, 1.0, p);
      const endAngle = -Math.PI * 0.65 + Math.PI * 3.4;
      const startX = Math.cos(endAngle) * 0.25 - 0.22;
      const startY = Math.sin(endAngle) * 0.25 * 0.72 + 0.1;
      const startPos = new Vector3(startX, startY, -0.12);
      const finalPerch = new Vector3(-0.34, 0.18, -0.14);

      spiderPos = Vector3.Lerp(startPos, finalPerch, settleT);
      const tangentAngle = endAngle + Math.PI * 0.5;
      const startLook = new Vector3(
        startX + Math.cos(tangentAngle) * 0.75,
        startY + Math.sin(tangentAngle) * 0.75 * 0.72,
        -0.12
      );
      const finalLook = new Vector3(-1.35, -0.75, -0.14);
      facingTarget = Vector3.Lerp(startLook, finalLook, settleT);

      const lastRing = spiralRings[spiralRings.length - 1];
      silkAnchorPoint = settleT < 0.75 ? lastRing.points[lastRing.points.length - 1] : null;
      spiderScale = 1.36;
    }

    spiderRoot.position.copyFrom(spiderPos);
    spiderRoot.scaling.setAll(spiderScale);

    // Orient spider cleanly along its web-plane forward tangent (+Z forward, +Y dorsal toward camera -Z)
    const forward = facingTarget.subtract(spiderPos);
    if (forward.lengthSquared() > 1e-6) {
      forward.normalize();
      const webNormalTowardCam = new Vector3(0, 0, -1);
      const targetQuat = Quaternion.FromLookDirectionLH(forward, webNormalTowardCam);
      if (!spiderRoot.rotationQuaternion) {
        spiderRoot.rotationQuaternion = targetQuat;
      } else {
        Quaternion.SlerpToRef(
          spiderRoot.rotationQuaternion,
          targetQuat,
          Math.min(1, dt * 10),
          spiderRoot.rotationQuaternion
        );
      }
    }

    // Measure actual spider movement speed to drive natural tetrapod leg gait
    const movedDist = Vector3.Distance(spiderPos, prevSpiderPos);
    prevSpiderPos.copyFrom(spiderPos);
    const speedFactor = Math.min(1, movedDist / Math.max(0.002, dt * 1.4));
    crawlIntensity += (speedFactor - crawlIntensity) * Math.min(1, dt * 8);
    crawlCycle += movedDist * 9.5 + dt * (0.4 + crawlIntensity * 5.0);

    // Animate 8 legs (tetrapod stepping when weaving + subtle alive sensing when calm)
    for (const leg of legRigs) {
      const phase = crawlCycle + leg.gaitPhaseOffset;
      const stepLift = Math.max(0, Math.sin(phase)) * 0.24 * crawlIntensity;
      const stepSwing = Math.cos(phase) * 0.16 * crawlIntensity;

      // Subtle living idle sensing on front pair (index 0) and gentle breath on all legs
      const idleSense = leg.index === 0
        ? Math.sin(timeSec * 1.8 + leg.side * 1.1) * 0.045 * (1 - crawlIntensity * 0.7)
        : Math.sin(timeSec * 0.9 + leg.index * 0.7) * 0.015;

      leg.coxaPivot.rotation.y = leg.baseCoxaYaw + leg.side * stepSwing;
      leg.coxaPivot.rotation.z = leg.baseCoxaPitch + stepLift + idleSense;
      leg.patellaPivot.rotation.z = leg.basePatellaPitch - stepLift * 0.65 + idleSense * 0.5;
      leg.tarsusPivot.rotation.z = leg.baseTarsusPitch + stepLift * 0.35;
    }

    // Living abdomen breathing pulse + pedipalp twitch
    const breath = Math.sin(timeSec * 1.35) * 0.035;
    abdomenPivot.rotation.x = -0.05 + breath;
    abdomenPivot.scaling.set(1 + breath * 0.35, 1 + breath * 0.55, 1);

    palpNodes.forEach((palp, idx) => {
      palp.rotation.x = Math.sin(timeSec * 2.6 + idx * 1.4) * 0.06;
    });

    // Update live crimson dragline from spider's real spinneret world position
    if (silkAnchorPoint && liveSilkMat) {
      webRoot.computeWorldMatrix(true);
      spiderRoot.computeWorldMatrix(true);
      abdomenPivot.computeWorldMatrix(true);
      spinneretAnchor.computeWorldMatrix(true);
      const invWeb = new Matrix();
      webRoot.getWorldMatrix().invertToRef(invWeb);
      const spWorld = spinneretAnchor.getAbsolutePosition();
      const spInWeb = Vector3.TransformCoordinates(spWorld, invWeb);
      updateLiveSilkSegment(spInWeb, silkAnchorPoint, true);
    } else {
      updateLiveSilkSegment(Vector3.Zero(), Vector3.Zero(), false);
    }

    // Gentle organic studio web drift & scroll parallax
    const subtleSway = Math.sin(timeSec * 0.45) * 0.02;
    webRoot.rotation.x = -0.46 + p * 0.08 + subtleSway;
    webRoot.rotation.y = 0.38 - p * 0.06;
    webRoot.rotation.z = -0.14 + p * 0.05 + subtleSway * 0.5;
  };

  // Initial synchronous evaluation before first render
  evaluateSpiderAndWeb(currentProgress, 0, 0.016);

  // Render Loop (paused cleanly whenever section is off-screen)
  let lastFrame = performance.now();
  engine.runRenderLoop(() => {
    if (!isActive) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    const timeSec = (now - startTime) / 1000;

    // Silky damped interpolation toward scroll progress
    currentProgress += (targetProgress - currentProgress) * Math.min(1, dt * 8.5);
    evaluateSpiderAndWeb(currentProgress, timeSec, dt);

    scene.render();
  });

  // Perform one immediate render so initial frame is crisp on mount
  scene.render();

  return {
    setTargetProgress: (progress: number, immediate = false) => {
      targetProgress = Math.max(0, Math.min(1, progress));
      if (immediate) {
        currentProgress = targetProgress;
        evaluateSpiderAndWeb(currentProgress, (performance.now() - startTime) / 1000, 0.016);
        scene.render();
      }
    },
    setActive: (active: boolean) => {
      isActive = active;
      if (active) {
        lastFrame = performance.now();
      }
    },
    resize: (width: number, height: number) => {
      engine.setHardwareScalingLevel(
        width <= 768 ? 1 : 1 / Math.min(window.devicePixelRatio || 1, 1.5)
      );
      engine.setSize(width, height);
      positionWebForViewport(width);
    },
    dispose: () => {
      engine.stopRenderLoop();
      glowLayer.dispose();
      envTex.dispose();
      scene.dispose();
      engine.dispose();
    },
  };
}
