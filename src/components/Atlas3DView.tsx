import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Compass, Layers } from 'lucide-react';
import type { JourneyPoint, MapPin, MapStyle } from '../types';
import { MAP_STYLES } from '../lib/labels';
import {
  BIOME_FOREST,
  SEA_LEVEL,
  buildTerrainTextureCanvas,
  sampleElevation,
  type MapFieldState,
} from '../lib/mapEngine';

interface Atlas3DViewProps {
  fields: MapFieldState;
  style: MapStyle;
  pins: MapPin[];
  journeyPoints: JourneyPoint[];
  onChangeStyle: (style: MapStyle) => void;
  onSelectPinWiki: (wikiId: string) => void;
  onExit3D: () => void;
}

const WORLD_W = 48;
const WORLD_D = 36;

// Module-scoped scratch helpers for zero GC in loop
const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function Atlas3DView({
  fields,
  style,
  pins,
  journeyPoints,
  onChangeStyle,
  onSelectPinWiki,
  onExit3D,
}: Atlas3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [reliefScale, setReliefScale] = useState(7.5);
  const [dockOpen, setDockOpen] = useState(true);
  const [hoveredPin, setHoveredPin] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const onSelectPinRef = useRef(onSelectPinWiki);
  onSelectPinRef.current = onSelectPinWiki;

  const sceneApiRef = useRef<{
    rebuildTerrain: (f: MapFieldState, s: MapStyle, scale: number, p: MapPin[], j: JourneyPoint[]) => void;
    setCameraPreset: (preset: 'overview' | 'low' | 'peak' | 'top') => void;
  } | null>(null);

  // One-time WebGL setup
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const isLowPower = isSoftwareGl || window.innerWidth < 768;
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isLowPower,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isLowPower ? 1.5 : 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = isLowPower ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = style === 'celestial' ? 0x0e1522 : style === 'engraving' ? 0xebebe6 : 0xdde5e9;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.0085);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 420);
    camera.position.set(0, 34, 42);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 12;
    controls.maxDistance = 105;
    controls.target.set(0, 1.5, 0);

    // Procedural studio environment map (desktop hardware GPUs only for fast mobile launch)
    let envTex: THREE.Texture | null = null;
    if (!isSoftwareGl && !isLowPower) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();
    }

    // 3-point warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight(
      0xdcebf7,
      0x8a7965,
      isLowPower ? 1.15 : 0.95
    );
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.65);
    keyLight.position.set(-28, 38, 26);
    keyLight.castShadow = !isSoftwareGl;
    const shadowSize = isLowPower ? 512 : 1024;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.left = -32;
    keyLight.shadow.camera.right = 32;
    keyLight.shadow.camera.top = 28;
    keyLight.shadow.camera.bottom = -28;
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 110;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9bc4df, 0.55);
    rimLight.position.set(32, 18, -28);
    scene.add(rimLight);

    // Wide horizon ocean floor so terrain sits in a natural sea
    const outerSeaGeo = new THREE.CircleGeometry(210, isLowPower ? 32 : 48);
    outerSeaGeo.rotateX(-Math.PI / 2);
    const outerSeaMat = new THREE.MeshStandardMaterial({
      color: 0x3b6378,
      roughness: 0.35,
      metalness: 0.1,
    });
    const outerSeaMesh = new THREE.Mesh(outerSeaGeo, outerSeaMat);
    outerSeaMesh.position.y = -0.15;
    outerSeaMesh.receiveShadow = !isSoftwareGl;
    scene.add(outerSeaMesh);

    // Water level sheet across map footprint (lighter shader on mobile)
    const waterGeo = new THREE.PlaneGeometry(WORLD_W, WORLD_D);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = isLowPower
      ? new THREE.MeshStandardMaterial({
          color: 0x4b7f96,
          roughness: 0.22,
          metalness: 0.1,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0x4b7f96,
          roughness: 0.18,
          metalness: 0.08,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          clearcoat: 0.65,
          clearcoatRoughness: 0.15,
        });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = 0.04;
    waterMesh.renderOrder = 2;
    scene.add(waterMesh);

    // Dynamic groups & shared pin geometries/materials
    let terrainMesh: THREE.Mesh | null = null;
    let terrainTex: THREE.CanvasTexture | null = null;
    let cachedTexStyle: MapStyle | null = null;
    let cachedTexFields: MapFieldState | null = null;
    let treeGroup = new THREE.Group();
    let pinGroup = new THREE.Group();
    let routeGroup = new THREE.Group();
    scene.add(treeGroup, pinGroup, routeGroup);

    const sharedPinGeos = {
      plinth: new THREE.CylinderGeometry(0.46, 0.58, 0.28, 8),
      towerRound: new THREE.CylinderGeometry(0.22, 0.34, 1, 8),
      towerSquare: new THREE.CylinderGeometry(0.22, 0.34, 1, 4),
      collar: new THREE.TorusGeometry(0.26, 0.045, 6, 12),
      roof: new THREE.ConeGeometry(0.32, 0.62, 8),
      lantern: new THREE.OctahedronGeometry(0.16, 0),
      hit: new THREE.CylinderGeometry(0.95, 0.95, 2.8, 8),
    };
    const sharedPinMats = {
      plinth: new THREE.MeshStandardMaterial({ color: 0xd9d3c6, roughness: 0.85, metalness: 0.05 }),
      tower: new THREE.MeshStandardMaterial({ color: 0xede8dc, roughness: 0.72, metalness: 0.08 }),
      collar: new THREE.MeshStandardMaterial({ color: 0xc59d52, roughness: 0.28, metalness: 0.88 }),
      roof: new THREE.MeshStandardMaterial({ color: 0xa63a24, roughness: 0.45, metalness: 0.22 }),
      lantern: new THREE.MeshStandardMaterial({
        color: 0xa63a24,
        emissive: 0xa63a24,
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.6,
      }),
      hit: new THREE.MeshBasicMaterial({ visible: false }),
    };

    let treeEntries: { x: number; z: number; nx: number; ny: number; sc: number }[] = [];
    let treeCrownsMesh: THREE.InstancedMesh | null = null;
    let treeTrunksMesh: THREE.InstancedMesh | null = null;
    let pinObjects: { grp: THREE.Group; nx: number; ny: number }[] = [];

    let clickTargets: THREE.Object3D[] = [];
    const maxAniso = isLowPower ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());

    // Camera transition state
    let transitionActive = false;

    // On-demand render scheduler
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        let keepGoing = false;
        if (transitionActive) {
          const lambda = 6.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, lambda, dt);
          if (
            camera.position.distanceTo(_targetPos) < 0.08 &&
            controls.target.distanceTo(_targetLook) < 0.08
          ) {
            camera.position.copy(_targetPos);
            controls.target.copy(_targetLook);
            transitionActive = false;
          } else {
            keepGoing = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || keepGoing) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function disposeGroup(grp: THREE.Group) {
      grp.traverse((child) => {
        if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
          child.geometry?.dispose();
          const m = child.material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else m?.dispose();
        }
      });
      grp.clear();
    }

    function groundHeightAt(f: MapFieldState, nx: number, ny: number, scale: number): number {
      const e = sampleElevation(f, nx, ny);
      if (e <= SEA_LEVEL) return (e - SEA_LEVEL) * scale * 0.45;
      return Math.pow((e - SEA_LEVEL) / (1 - SEA_LEVEL), 1.18) * scale;
    }

    function rebuildTerrain(
      f: MapFieldState,
      s: MapStyle,
      scale: number,
      pList: MapPin[],
      jPoints: JourneyPoint[]
    ) {
      // Sync atmosphere to selected cartography look
      const skyColor =
        s === 'celestial'
          ? 0x0e1522
          : s === 'engraving'
          ? 0xededeb
          : s === 'topographic'
          ? 0xd6e6ef
          : 0xe6dfd0;
      const seaColor =
        s === 'celestial'
          ? 0x111a2c
          : s === 'engraving'
          ? 0xd5d5d2
          : s === 'topographic'
          ? 0x265f82
          : 0x9aa9a4;
      const waterTint =
        s === 'celestial'
          ? 0x1b2d4a
          : s === 'engraving'
          ? 0xc4c4c0
          : s === 'topographic'
          ? 0x3b84aa
          : 0x9fb0aa;

      scene.background = new THREE.Color(skyColor);
      scene.fog = new THREE.FogExp2(skyColor, 0.0085);
      outerSeaMat.color.setHex(seaColor);
      waterMat.color.setHex(waterTint);

      if (s === 'celestial') {
        hemiLight.intensity = isLowPower ? 0.88 : 0.72;
        keyLight.color.setHex(0xffe0aa);
        keyLight.intensity = 1.45;
        rimLight.color.setHex(0x6e8fd4);
      } else {
        hemiLight.intensity = isLowPower ? 1.15 : 0.95;
        keyLight.color.setHex(0xfff1dc);
        keyLight.intensity = 1.65;
        rimLight.color.setHex(0x9bc4df);
      }

      const needTextureRebuild = !terrainTex || cachedTexStyle !== s || cachedTexFields !== f;
      if (needTextureRebuild) {
        if (terrainTex) {
          terrainTex.dispose();
          terrainTex = null;
        }
        const texW = isLowPower ? 320 : 448;
        const texH = isLowPower ? 240 : 336;
        const texCanvas = buildTerrainTextureCanvas(f, s, texW, texH);
        terrainTex = new THREE.CanvasTexture(texCanvas);
        terrainTex.colorSpace = THREE.SRGBColorSpace;
        terrainTex.anisotropy = maxAniso;
        terrainTex.needsUpdate = true;
        cachedTexStyle = s;
        cachedTexFields = f;
      }

      // Create terrain mesh once; update vertices in-place when only reliefScale changes
      if (!terrainMesh) {
        const segX = isLowPower ? 64 : 96;
        const segZ = isLowPower ? 48 : 72;
        const geo = new THREE.PlaneGeometry(WORLD_W, WORLD_D, segX, segZ);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshStandardMaterial({
          map: terrainTex,
          roughness: s === 'engraving' ? 0.92 : 0.8,
          metalness: s === 'celestial' ? 0.14 : 0.04,
        });
        terrainMesh = new THREE.Mesh(geo, mat);
        terrainMesh.receiveShadow = !isSoftwareGl;
        terrainMesh.castShadow = !isSoftwareGl && !isLowPower;
        scene.add(terrainMesh);
      } else if (needTextureRebuild) {
        const mat = terrainMesh.material as THREE.MeshStandardMaterial;
        mat.map = terrainTex;
        mat.roughness = s === 'engraving' ? 0.92 : 0.8;
        mat.metalness = s === 'celestial' ? 0.14 : 0.04;
        mat.needsUpdate = true;
      }

      const pos = terrainMesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const nx = vx / WORLD_W + 0.5;
        const ny = vz / WORLD_D + 0.5;
        pos.setY(i, groundHeightAt(f, nx, ny, scale));
      }
      pos.needsUpdate = true;
      terrainMesh.geometry.computeVertexNormals();
      terrainMesh.geometry.computeBoundingSphere();

      // Rebuild trees only when fields/style change; otherwise update matrix Y in-place
      if (needTextureRebuild) {
        disposeGroup(treeGroup);
        treeCrownsMesh = null;
        treeTrunksMesh = null;
        treeEntries = [];
        const step = isLowPower ? 4 : 3;
        const tints: number[] = [];
        for (let gy = 2; gy < f.height - 2; gy += step) {
          for (let gx = 2; gx < f.width - 2; gx += step) {
            const idx = gy * f.width + gx;
            if (f.biomes[idx] !== BIOME_FOREST || f.elevation[idx] <= SEA_LEVEL + 0.03) continue;
            const jitterX = (((gx * 73 + gy * 31) % 100) / 100 - 0.5) * 0.65;
            const jitterZ = (((gx * 19 + gy * 97) % 100) / 100 - 0.5) * 0.65;
            const nx = (gx + 0.5 + jitterX) / f.width;
            const ny = (gy + 0.5 + jitterZ) / f.height;
            if (nx < 0.02 || nx > 0.98 || ny < 0.02 || ny > 0.98) continue;
            const sc = (isLowPower ? 0.85 : 0.72) + ((gx * 13 + gy * 29) % 30) / 100;
            treeEntries.push({
              x: (nx - 0.5) * WORLD_W,
              z: (ny - 0.5) * WORLD_D,
              nx,
              ny,
              sc,
            });
            tints.push(((gx + gy) % 5) * 0.04);
          }
        }

        if (treeEntries.length > 0) {
          const crownGeo = new THREE.ConeGeometry(0.32, 0.88, isLowPower ? 5 : 6);
          crownGeo.translate(0, 0.62, 0);
          const trunkGeo = new THREE.CylinderGeometry(0.07, 0.09, 0.28, 5);
          trunkGeo.translate(0, 0.14, 0);

          const baseCrownHex =
            s === 'engraving' ? 0x525252 : s === 'celestial' ? 0x2e6463 : 0x3b6040;
          const crownMat = new THREE.MeshStandardMaterial({
            color: baseCrownHex,
            roughness: 0.86,
            metalness: 0.02,
          });
          const trunkMat = new THREE.MeshStandardMaterial({
            color: 0x5a4332,
            roughness: 0.95,
            metalness: 0.0,
          });

          treeCrownsMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeEntries.length);
          treeTrunksMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeEntries.length);
          treeCrownsMesh.castShadow = !isSoftwareGl && !isLowPower;

          treeEntries.forEach((_, i) => {
            _color.setHex(baseCrownHex).offsetHSL(0, 0, tints[i] - 0.04);
            treeCrownsMesh!.setColorAt(i, _color);
          });
          if (treeCrownsMesh.instanceColor) treeCrownsMesh.instanceColor.needsUpdate = true;
          treeGroup.add(treeTrunksMesh, treeCrownsMesh);
        }
      }

      if (treeCrownsMesh && treeTrunksMesh && treeEntries.length > 0) {
        treeEntries.forEach((t, i) => {
          const h = groundHeightAt(f, t.nx, t.ny, scale);
          _dummy.position.set(t.x, h, t.z);
          _dummy.rotation.set(0, (i * 1.7) % (Math.PI * 2), 0);
          _dummy.scale.setScalar(t.sc);
          _dummy.updateMatrix();
          treeCrownsMesh!.setMatrixAt(i, _dummy.matrix);
          treeTrunksMesh!.setMatrixAt(i, _dummy.matrix);
        });
        treeCrownsMesh.instanceMatrix.needsUpdate = true;
        treeTrunksMesh.instanceMatrix.needsUpdate = true;
        treeCrownsMesh.computeBoundingSphere();
        treeTrunksMesh.computeBoundingSphere();
      }

      // Shared pin material tint sync
      const beaconColor =
        s === 'celestial' ? 0xf2c26b : s === 'engraving' ? 0x18181b : 0xa63a24;
      sharedPinMats.roof.color.setHex(beaconColor);
      sharedPinMats.lantern.color.setHex(s === 'celestial' ? 0xffe49e : beaconColor);
      sharedPinMats.lantern.emissive.setHex(s === 'celestial' ? 0xe5a94c : beaconColor);
      sharedPinMats.lantern.emissiveIntensity = s === 'celestial' ? 0.9 : 0.35;

      // Rebuild pin list using shared geometries & materials
      pinGroup.clear();
      pinObjects = [];
      clickTargets = [];
      pList.forEach((pin) => {
        const px = (pin.x - 0.5) * WORLD_W;
        const pz = (pin.y - 0.5) * WORLD_D;
        const py = Math.max(0.05, groundHeightAt(f, pin.x, pin.y, scale));

        const g = new THREE.Group();
        g.position.set(px, py, pz);

        const plinth = new THREE.Mesh(sharedPinGeos.plinth, sharedPinMats.plinth);
        plinth.position.y = 0.14;
        plinth.castShadow = !isSoftwareGl && !isLowPower;
        g.add(plinth);

        const towerH = pin.kind === 'capital' ? 1.55 : pin.kind === 'fortress' ? 1.25 : 1.05;
        const tower = new THREE.Mesh(
          pin.kind === 'fortress' ? sharedPinGeos.towerSquare : sharedPinGeos.towerRound,
          sharedPinMats.tower
        );
        tower.scale.set(1, towerH, 1);
        tower.position.y = 0.28 + towerH / 2;
        tower.castShadow = !isSoftwareGl && !isLowPower;
        g.add(tower);

        const collar = new THREE.Mesh(sharedPinGeos.collar, sharedPinMats.collar);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.28 + towerH;
        g.add(collar);

        const roof = new THREE.Mesh(sharedPinGeos.roof, sharedPinMats.roof);
        roof.position.y = 0.28 + towerH + 0.32;
        roof.castShadow = !isSoftwareGl && !isLowPower;
        g.add(roof);

        const lantern = new THREE.Mesh(sharedPinGeos.lantern, sharedPinMats.lantern);
        lantern.position.y = 0.28 + towerH + 0.82;
        g.add(lantern);

        const hit = new THREE.Mesh(sharedPinGeos.hit, sharedPinMats.hit);
        hit.position.y = (towerH + 1.6) / 2;
        hit.userData = { wikiId: pin.wikiId, label: pin.label };
        hit.layers.set(1);
        g.add(hit);
        clickTargets.push(hit);

        pinGroup.add(g);
        pinObjects.push({ grp: g, nx: pin.x, ny: pin.y });
      });

      // Keep pinObjects reference used
      void pinObjects;

      // Rebuild elevated 3D Journey route ribbon if measured
      disposeGroup(routeGroup);
      if (jPoints.length >= 2) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i < jPoints.length - 1; i++) {
          const a = jPoints[i];
          const b = jPoints[i + 1];
          const segs = isLowPower ? 12 : 18;
          for (let k = 0; k <= (i === jPoints.length - 2 ? segs : segs - 1); k++) {
            const t = k / segs;
            const nx = a.x + (b.x - a.x) * t;
            const ny = a.y + (b.y - a.y) * t;
            const h = Math.max(0.28, groundHeightAt(f, nx, ny, scale) + 0.35);
            pts.push(new THREE.Vector3((nx - 0.5) * WORLD_W, h, (ny - 0.5) * WORLD_D));
          }
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const tubeGeo = new THREE.TubeGeometry(curve, Math.max(18, pts.length * 2), 0.14, 6, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: s === 'celestial' ? 0xf3c776 : 0xb83b24,
          emissive: s === 'celestial' ? 0x9c722a : 0x5c1a0e,
          emissiveIntensity: 0.35,
          roughness: 0.4,
          metalness: 0.25,
        });
        routeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
      }

      requestRender();
    }

    function setCameraPreset(preset: 'overview' | 'low' | 'peak' | 'top') {
      if (preset === 'overview') {
        _targetPos.set(0, 34, 42);
        _targetLook.set(0, 1.5, 0);
      } else if (preset === 'low') {
        _targetPos.set(-24, 13, 28);
        _targetLook.set(2, 2.5, -2);
      } else if (preset === 'peak') {
        _targetPos.set(14, 16, 15);
        _targetLook.set(-1, 3.2, -5);
      } else {
        _targetPos.set(0, 56, 4);
        _targetLook.set(0, 0, 0);
      }
      transitionActive = true;
      requestRender();
    }

    // Raycaster picking (dedicated layer 1)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastHover = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickTargets, false);
      if (hits.length > 0) {
        const wikiId = hits[0].object.userData.wikiId as string;
        if (wikiId) onSelectPinRef.current(wikiId);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHover < 60) return;
      lastHover = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickTargets, false);
      if (hits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        setHoveredPin(hits[0].object.userData.label as string);
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredPin(null);
      }
    };

    const onControlStart = () => {
      transitionActive = false;
    };
    const onControlChange = () => {
      requestRender();
    };

    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const onResize = () => {
      if (!container || disposed) return;
      const nw = Math.max(320, container.clientWidth);
      const nh = Math.max(320, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
        setDockOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    sceneApiRef.current = { rebuildTerrain, setCameraPreset };
    rebuildTerrain(fields, style, reliefScale, pins, journeyPoints);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      disposeGroup(treeGroup);
      pinGroup.clear();
      Object.values(sharedPinGeos).forEach((g) => g.dispose());
      Object.values(sharedPinMats).forEach((m) => m.dispose());
      disposeGroup(routeGroup);
      if (terrainMesh) {
        terrainMesh.geometry.dispose();
        (terrainMesh.material as THREE.Material).dispose();
      }
      terrainTex?.dispose();
      envTex?.dispose();
      outerSeaGeo.dispose();
      outerSeaMat.dispose();
      waterGeo.dispose();
      waterMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      _vec3.set(0, 0, 0);
      sceneApiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-sync geometry & texture whenever map, style, relief, pins or route change
  useEffect(() => {
    sceneApiRef.current?.rebuildTerrain(fields, style, reliefScale, pins, journeyPoints);
  }, [fields, style, reliefScale, pins, journeyPoints]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#DDE5E9] dark:bg-[#0E1522]">
      {/* Dedicated WebGL container (no React siblings inside) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#2A1F1A]/90 text-white p-6 text-center">
          <p className="text-sm">Konteks grafis 3D sementara terputus. Coba kembali ke tampilan 2D atau muat ulang.</p>
        </div>
      )}

      {/* Minimal top-left title & exit */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-[#DFD2C3]/80 bg-[#FFFDF9]/95 px-3 py-2 text-xs text-[#2A1F1A] shadow-sm dark:border-white/10 dark:bg-[#241C18]/95 dark:text-[#F5ECE4]">
          <Compass className="w-3.5 h-3.5 shrink-0 text-[#8B3D27] dark:text-[#DF977F]" />
          <span className="font-medium whitespace-nowrap">Jelajah 3D</span>
          <span aria-hidden="true" className="hidden sm:inline text-[#A89A8E]">·</span>
          <span className="hidden sm:inline text-[#6E6259] dark:text-[#B8A99B]">
            Ketuk menara lokasi untuk membuka Kartu Wiki
          </span>
        </div>
        <button
          type="button"
          onClick={onExit3D}
          className="pointer-events-auto min-h-[40px] rounded-xl border border-black/10 bg-[#5E281A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#4B2015] dark:border-white/10 dark:bg-[#C47A63] dark:text-[#1A1412] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Kembali 2D
        </button>
      </div>

      {/* Hover pin readout */}
      {hoveredPin && (
        <div className="pointer-events-none absolute top-14 left-3 z-10 rounded-xl border border-black/10 bg-[#2A1F1A]/95 px-3 py-1.5 text-xs font-medium text-[#F5ECE4]">
          {hoveredPin} · Buka Wiki
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (no backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 sm:bottom-5 left-1/2 z-10 -translate-x-1/2 flex flex-col items-center w-[calc(100%-24px)] max-w-[94vw] sm:w-auto">
        <button
          type="button"
          onClick={() => setDockOpen((o) => !o)}
          className="mb-1.5 inline-flex items-center gap-1.5 min-h-[34px] rounded-xl border border-[#DFD2C3]/80 bg-[#FFFDF9]/95 px-3 py-1 text-[11px] font-medium text-[#2A1F1A] shadow-sm dark:border-white/10 dark:bg-[#241C18]/95 dark:text-[#F5ECE4] cursor-pointer"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Sembunyikan Kontrol
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Tampilkan Kontrol
            </>
          )}
        </button>

        {dockOpen && (
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-center gap-2.5 sm:gap-4 w-full sm:w-auto rounded-2xl border border-[#DFD2C3]/80 bg-[#FFFDF9]/95 px-3 sm:px-4 py-2.5 sm:py-3 shadow-lg dark:border-white/10 dark:bg-[#241C18]/95">
            {/* Map look switcher */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              <Layers className="w-3.5 h-3.5 shrink-0 text-[#7D6F63] mr-1" />
              {(Object.keys(MAP_STYLES) as MapStyle[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onChangeStyle(st)}
                  className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    style === st
                      ? 'bg-[#8B3D27] text-white dark:bg-[#B86A51]'
                      : 'text-[#6E6259] hover:bg-[#EFE5D8] dark:text-[#B8A99B] dark:hover:bg-[#342822]'
                  }`}
                >
                  {MAP_STYLES[st].label}
                </button>
              ))}
            </div>

            <div className="h-5 w-px bg-[#E4D7C8] dark:bg-[#3A2E28] hidden sm:block" />

            {/* Relief & Camera row on mobile */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
              <label className="flex items-center gap-2 text-xs text-[#6E6259] dark:text-[#B8A99B] whitespace-nowrap">
                <span>Relief</span>
                <input
                  type="range"
                  min={2.5}
                  max={14}
                  step={0.5}
                  value={reliefScale}
                  onChange={(e) => setReliefScale(Number(e.target.value))}
                  className="w-24 accent-[#8B3D27]"
                />
              </label>

              <div className="h-5 w-px bg-[#E4D7C8] dark:bg-[#3A2E28] hidden sm:block" />

              {/* Camera presets */}
              <div className="flex items-center gap-1">
                {(
                  [
                    ['overview', 'Elang'],
                    ['low', 'Miring'],
                    ['peak', 'Puncak'],
                    ['top', 'Atas'],
                  ] as const
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => sceneApiRef.current?.setCameraPreset(preset)}
                    className="min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-medium rounded-lg border border-[#E4D7C8] dark:border-[#3A2E28] text-[#2A1F1A] dark:text-[#F5ECE4] hover:bg-[#F3EAE0] dark:hover:bg-[#342822] whitespace-nowrap cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
