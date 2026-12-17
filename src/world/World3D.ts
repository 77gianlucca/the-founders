import * as THREE from 'three';
import {
  CARS,
  CITY_LANDMARKS,
  getSeasonFromMonth,
  RIVAL_FOUNDERS,
} from '../game/data';
import { DEAL_NPCS } from '../game/puzzles';
import {
  CarDef,
  DealNPCDef,
  GameState,
  LandmarkId,
  WorldLandmark,
  ZoneId,
} from '../game/types';
import {
  applySkyPreset,
  createSkyDome,
  getAsphaltTexture,
  getBeachSandTexture,
  getBrickTexture,
  getCobblestoneTexture,
  getDanceFloorTexture,
  getEmissiveCompanion,
  getGlassFacadeTexture,
  getGrassTexture,
  getRoofTileTexture,
  getShowroomFloorTexture,
  getSidewalkTexture,
  getSnowTexture,
  getStuccoWallTexture,
  getWaterTexture,
  getWoodPlankTexture,
  SINGULARITY_SKY_PRESET,
  SKY_PRESETS,
  SkyDomeHandle,
  WaterPalette,
} from './ProceduralTextures';
import { ENV_INTENSITY, HUB_ATMOSPHERE, windowGlowForNight } from './Atmosphere';
import {
  buildCityDistricts,
  buildInstancedCityTrees,
  buildInstancedRoadMarks,
  buildInstancedStreetLamps,
  buildMergedSkyline,
  CITY_OUTER_RING,
  CITY_PLAYER_BOUNDS,
  CITY_WORLD_RADIUS,
  ColliderBox,
} from './CityDistricts';
import { buildHubDressing } from './HubDressing';
import { DataGrid } from './DataGrid';
import { cityPedestrianPaths, PedestrianCrowd } from './Pedestrians';

// Plano de chegada ao trocar de hub (syncZone → updateCamera).
const ARRIVAL_SECONDS = 1.8;
const ARRIVAL_DIST_MULT = 2.0;
const ARRIVAL_EXTRA_HEIGHT = 9;
const ARRIVAL_YAW_OFFSET = 0.55;

interface CharacterRig {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  head?: THREE.Object3D;
  ring?: THREE.Mesh;
}

interface BodyguardEntity {
  rig: CharacterRig;
  pos: THREE.Vector3;
  yaw: number;
  slotIndex: number;
}

interface WorldNPCEntity {
  def: DealNPCDef;
  rig: CharacterRig;
  visible: boolean;
}

interface RivalEntity {
  id: string;
  handle: string;
  startup: string;
  level: number;
  rig: CharacterRig;
  target: THREE.Vector3;
  waitTimer: number;
  chatLines: string[];
  chatTimer: number;
  activeChat: string;
}

interface CarRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  frontSteerPivots: THREE.Object3D[];
  tailLightMats: THREE.MeshStandardMaterial[];
  headlightBeams: THREE.Mesh[];
  underglowMesh?: THREE.Mesh;
  underglowLight?: THREE.PointLight;
}

interface TrafficCar {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  laneRadius: number;
  direction: 1 | -1;
  progress: number;
  speed: number;
}

interface ClubDancer {
  rig: CharacterRig;
  baseY: number;
  phase: number;
}

interface LandmarkBeacon {
  def: WorldLandmark;
  ring: THREE.Mesh;
  innerRing: THREE.Mesh;
  beam: THREE.Mesh;
  hitTarget: THREE.Object3D;
}

interface AnimatedWaterSurface {
  mesh: THREE.Mesh;
  geometry: THREE.PlaneGeometry;
  texture: THREE.CanvasTexture;
  basePositions: Float32Array;
  amp: number;
  speed: number;
  scrollX: number;
  scrollY: number;
  foamMesh?: THREE.Mesh;
  foamBaseZ?: number;
}

interface BobbingBoat {
  group: THREE.Group;
  baseY: number;
  phase: number;
  amp: number;
}

interface SwayingPalm {
  crown: THREE.Object3D;
  phase: number;
  amp: number;
}

export interface LabelData {
  id: string;
  x: number;
  y: number;
  visible: boolean;
  kind: 'player' | 'npc' | 'rival' | 'landmark' | 'car';
  title: string;
  subtitle?: string;
  badge?: string;
  canInteract?: boolean;
  completed?: boolean;
  winterLocked?: boolean;
  chatBubble?: string;
  accentColor?: string;
  landmarkId?: LandmarkId;
  /** Distância (unidades de mundo) do jogador/carro ativo até o alvo. Usada pela UI para fade por proximidade. */
  dist?: number;
}

export interface WorldTelemetry {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  inCar: boolean;
  speedKmh: number;
  carX: number | null;
  carZ: number | null;
  nearLandmark: LandmarkId | null;
  nearCar: boolean;
  nearNPC: DealNPCDef | null;
  worldRadius: number;
}

export interface WorldCallbacks {
  onInteractLandmark: (id: LandmarkId) => void;
  onInteractNPC: (npc: DealNPCDef) => void;
  onToggleCar: (inCar: boolean) => void;
}

const BODYGUARD_FORMATION: ReadonlyArray<{ side: number; back: number }> = [
  { side: -1.38, back: -1.55 },
  { side: 1.38, back: -1.55 },
  { side: -2.42, back: -2.85 },
  { side: 2.42, back: -2.85 },
];

function resolveCarDef(carId: string): CarDef {
  return CARS.find((c) => c.id === carId) ?? CARS[0];
}

export class World3D {
  private container: HTMLElement;
  private callbacks: WorldCallbacks;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private skyDome: SkyDomeHandle;

  private zoneGroup: THREE.Group;
  private dynamicLandmarksGroup: THREE.Group;
  private homeGroup: THREE.Group;
  private hqGroup: THREE.Group;
  private datacenterGroup: THREE.Group;
  private singularityGroup: THREE.Group;
  /** Rede de dados neon da Singularidade (persistente; só visível na cidade com progresso > 0). */
  private dataGrid = new DataGrid();
  private vehicleGroup: THREE.Group;
  private particleGroup: THREE.Group;
  private bodyguardGroup: THREE.Group;

  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  // Atmosfera do hub atual (ver Atmosphere.ts)
  private sunOffset = new THREE.Vector3(28, 46, -24);
  private shadowHalf = 30;
  private shadowLightRot = new THREE.Matrix4();
  private shadowLightRotInv = new THREE.Matrix4();
  private hubNight = 0;
  /** Materiais de fachada com máscara emissiva de janelas; o brilho segue a "noite" do hub/singularidade. */
  private windowMats: THREE.MeshStandardMaterial[] = [];
  private lastWindowGlow = -1;
  // IBL: environment map gerado do próprio céu (PMREM), refeito ao trocar de hub
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private envRT: THREE.WebGLRenderTarget | null = null;
  private envSingBucket = -1;

  // Police / Threat Strobe Point Lights
  private sirenRedLight: THREE.PointLight;
  private sirenBlueLight: THREE.PointLight;

  // Player state
  private playerRig: CharacterRig;
  private playerPos = new THREE.Vector3(-10.5, 0, 19.5);
  private playerYaw = Math.PI * 0.25;
  private playerTarget: THREE.Vector3 | null = null;
  private playerBounds = 40;
  private worldRadius = 42;

  // Bodyguard Escort Squad
  private bodyguards: BodyguardEntity[] = [];
  private wasInCarForGuards = false;

  // GTA Orbit + Chase Camera state
  private camYaw = -Math.PI * 0.22;
  private camPitch = 0.44;
  private camDist = 15.5;
  /** 1 → 0 durante o glide de câmera após chegar num hub (ver syncZone/updateCamera). */
  private arrivalBlend = 0;
  private camLookTarget = new THREE.Vector3(-10.5, 1.65, 19.5);
  private manualCamTimer = 0;

  // Pointer drag state
  private isPointerDown = false;
  private isDragging = false;
  private dragButton = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Vehicle state (persists parked position in city)
  private playerCarRig: CarRig | null = null;
  /** Pedestres ambientes da cidade (Pedestrians.ts); null fora da cidade. */
  private pedestrians: PedestrianCrowd | null = null;
  private pedAvoid: Array<{ x: number; z: number; r: number }> = [];
  private playerCarDef: CarDef | null = null;
  private builtCarId: string | null = null;
  private carPos = new THREE.Vector3(-6.5, 0, 15.5);
  private carYaw = Math.PI;
  private carSpeed = 0;
  private carVelX = 0;
  private carVelZ = 0;
  private carSteerAngle = 0;
  private wheelSpin = 0;
  private inCar = false;
  private carInitialized = false;

  // Input & raycasting
  private keys: Record<string, boolean> = {};
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private clickMarker: THREE.Mesh;
  private latestState: GameState | null = null;
  private lastToggleCarAt = 0;
  private lastInteractAt = 0;

  // Zone & dynamic upgrade tracking
  private currentZone: ZoneId = 'city';
  private zoneBuiltOnce = false;
  private builtHomeTier = -1;
  private builtOfficeTier = -1;
  private builtDatacenterStage = -1;

  // Entities & animated scene references
  private npcs: WorldNPCEntity[] = [];
  private rivals: RivalEntity[] = [];
  private beacons: LandmarkBeacon[] = [];
  private colliders: ColliderBox[] = [];
  /** Colisores dos prédios/carros procedurais dos distritos (somados em updateStaticColliders). */
  private districtColliders: ColliderBox[] = [];
  private trafficCars: TrafficCar[] = [];
  private dealershipTurntables: THREE.Object3D[] = [];
  private clubSpotlights: THREE.Object3D[] = [];
  private clubLasers: THREE.Object3D[] = [];
  private clubNeonMats: THREE.MeshStandardMaterial[] = [];
  private clubDiscoLight: THREE.PointLight | null = null;
  private clubDancers: ClubDancer[] = [];
  private airportBeaconLights: THREE.MeshStandardMaterial[] = [];
  private serverLedMats: THREE.MeshStandardMaterial[] = [];
  private hqClaudeSignMat: THREE.MeshStandardMaterial | null = null;
  private hqCrownMesh: THREE.Object3D | null = null;
  private svOrbMesh: THREE.Object3D | null = null;
  private svOrbitRings: THREE.Object3D[] = [];
  private snowParticles: THREE.Points | null = null;
  private fireLight: THREE.PointLight | null = null;
  private waterSurfaces: AnimatedWaterSurface[] = [];
  private bobbingBoats: BobbingBoat[] = [];
  private swayingPalms: SwayingPalm[] = [];
  private animatedLanterns: THREE.Object3D[] = [];

  // Singularity sky beam & shockwave
  private singularityBeamMesh: THREE.Mesh | null = null;
  private singularityOuterBeam: THREE.Mesh | null = null;
  private singularityRings: THREE.Object3D[] = [];
  private singularityCoreMesh: THREE.Object3D | null = null;
  private singularityShockwave: THREE.Mesh | null = null;
  private singularityLight: THREE.PointLight | null = null;
  private singularityParticles: THREE.Points | null = null;

  // Pulse effects
  private claudePulseTimer = 0;
  private playerPulseRing: THREE.Mesh;

  // Reusable scratch objects (zero per-frame allocations)
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpVecC = new THREE.Vector3();
  private tmpColorA = new THREE.Color();
  private tmpColorB = new THREE.Color();
  private tmpColorSkyDay = new THREE.Color(SKY_PRESETS.city.horizonColor);
  private tmpColorSkySingularity = new THREE.Color(SINGULARITY_SKY_PRESET.horizonColor);
  private tmpColorFogDay = new THREE.Color(0x9bd0f8);
  private tmpColorFogSingularity = new THREE.Color(0x2e1065);
  private tmpColorSunDay = new THREE.Color(0xfff3d6);
  private tmpColorSunSingularity = new THREE.Color(0xd8b4fe);
  private tmpSkyTopA = new THREE.Color(SKY_PRESETS.city.topColor);
  private tmpSkyTopB = new THREE.Color(SINGULARITY_SKY_PRESET.topColor);
  private tmpSkyMidA = new THREE.Color(SKY_PRESETS.city.midColor);
  private tmpSkyMidB = new THREE.Color(SINGULARITY_SKY_PRESET.midColor);
  private tmpSkyHorA = new THREE.Color(SKY_PRESETS.city.horizonColor);
  private tmpSkyHorB = new THREE.Color(SINGULARITY_SKY_PRESET.horizonColor);

  constructor(container: HTMLElement, callbacks: WorldCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x60a5fa);
    this.scene.fog = new THREE.FogExp2(0x9bd0f8, 0.0046);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.4, 340);
    this.camera.position.set(-19.5, 8.0, 30.4);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    // Pixel ratio limitado a 2 (telas 3x custam 2.25x mais fill-rate sem ganho visível no low-poly).
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = HUB_ATMOSPHERE.city.exposure;
    container.appendChild(this.renderer.domElement);

    // Gradient atmospheric sky dome
    this.skyDome = createSkyDome(SKY_PRESETS.city);
    this.scene.add(this.skyDome.mesh);

    // IBL do céu: uma segunda malha do domo (mesmo material/uniforms) numa cena isolada,
    // capturada pelo PMREM. Dá reflexo de céu ao vidro/metal (metalness alto sem envMap fica preto).
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const envDome = new THREE.Mesh(this.skyDome.mesh.geometry, this.skyDome.material);
    this.envScene.add(envDome);

    // Iluminação: hemisférica (fill céu/chão) + sol direcional com sombra + rim + ambient baixo.
    // Valores reais por hub vêm de HUB_ATMOSPHERE (applyHubAtmosphere).
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d6, 2.0);
    this.sunLight.position.set(28, 46, -24);
    this.sunLight.castShadow = true;
    // Frustum de sombra pequeno que SEGUE o jogador (ver updateSunShadow): antes cobria 108x108
    // unidades fixas (~19 texels/unidade); agora ~60x60 (~34 texels/unidade) => sombras ~1.8x mais nítidas.
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 160;
    this.setShadowHalf(30);
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.72);
    this.rimLight.position.set(-32, 20, 30);
    this.scene.add(this.rimLight);

    // Police / Threat Strobe Point Lights (activated when gov_raid / govHeat >= 80 / rival_hack)
    this.sirenRedLight = new THREE.PointLight(0xff1d38, 0, 22, 1.4);
    this.sirenRedLight.visible = false;
    this.sirenBlueLight = new THREE.PointLight(0x1e88ff, 0, 22, 1.4);
    this.sirenBlueLight.visible = false;
    this.scene.add(this.sirenRedLight, this.sirenBlueLight);

    this.zoneGroup = new THREE.Group();
    this.dynamicLandmarksGroup = new THREE.Group();
    this.homeGroup = new THREE.Group();
    this.hqGroup = new THREE.Group();
    this.datacenterGroup = new THREE.Group();
    this.singularityGroup = new THREE.Group();
    this.vehicleGroup = new THREE.Group();
    this.particleGroup = new THREE.Group();
    this.bodyguardGroup = new THREE.Group();

    this.dynamicLandmarksGroup.add(this.homeGroup, this.hqGroup, this.datacenterGroup);
    this.scene.add(
      this.zoneGroup,
      this.dynamicLandmarksGroup,
      this.singularityGroup,
      this.vehicleGroup,
      this.particleGroup,
      this.bodyguardGroup,
      this.dataGrid.object
    );

    // Player character (Founder in tailored electric-blue blazer & glowing cyan collar)
    this.playerRig = this.createCharacterMesh(0x1d4ed8, 0x38bdf8, true);
    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.scene.add(this.playerRig.group);

    // Claude Code pulse ring feedback
    const pulseGeo = new THREE.RingGeometry(0.7, 1.08, 20);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });
    this.playerPulseRing = new THREE.Mesh(pulseGeo, pulseMat);
    this.playerPulseRing.rotation.x = -Math.PI / 2;
    this.playerPulseRing.position.y = 0.14;
    this.playerPulseRing.visible = false;
    this.scene.add(this.playerPulseRing);

    // Click-to-move hexagonal marker
    const markerGeo = new THREE.RingGeometry(0.42, 0.68, 6);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    this.clickMarker = new THREE.Mesh(markerGeo, markerMat);
    this.clickMarker.rotation.x = -Math.PI / 2;
    this.clickMarker.position.y = 0.08;
    this.clickMarker.visible = false;
    this.scene.add(this.clickMarker);

    this.bindEvents();
  }

  /**
   * Acento da era da interface (terminal → produto → Singularidade) aplicado ao anel do jogador e ao
   * marcador de clique, para o "cursor" no mundo 3D combinar com a HUD. Valores espelham
   * `--hx-accent` de src/styles/theme.css.
   */
  setEraAccent(era: 'raw' | 'product' | 'singularity'): void {
    const hex = era === 'singularity' ? 0xd18bff : era === 'product' ? 0x38e8f0 : 0x3dfc8a;
    const ringMat = this.playerRig.ring?.material as THREE.MeshBasicMaterial | undefined;
    ringMat?.color.setHex(hex);
    (this.clickMarker.material as THREE.MeshBasicMaterial).color.setHex(hex);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    window.addEventListener('blur', () => {
      this.keys = {};
      this.isPointerDown = false;
      this.isDragging = false;
    });

    window.addEventListener('keydown', (e) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        return;
      }
      const k = e.key.toLowerCase();
      this.keys[k] = true;

      if (e.repeat || e.defaultPrevented) return;
      if (k === 'e' && this.latestState) {
        this.interactNearest(this.latestState);
      } else if (k === 'f' && this.latestState) {
        this.toggleCar(this.latestState);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });

    const dom = this.renderer.domElement;

    dom.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      this.isPointerDown = true;
      this.isDragging = false;
      this.dragButton = e.button;
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isPointerDown) return;
      const totalDist = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
      if (this.dragButton === 2 || totalDist > 5) {
        this.isDragging = true;
      }
      if (this.isDragging) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.camYaw -= dx * 0.0068;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0052, 0.16, 1.18);
        this.manualCamTimer = 2.6;
      }
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.isPointerDown) return;
      const wasClick = !this.isDragging && this.dragButton === 0 && e.target === dom;
      this.isPointerDown = false;
      this.isDragging = false;
      if (wasClick) {
        this.handleCanvasClick(e.clientX, e.clientY);
      }
    });

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.012, 9, 28);
      },
      { passive: false }
    );
  }

  private handleCanvasClick(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const activePos = this.inCar ? this.carPos : this.playerPos;

    // 1. Click Deal NPC
    for (const npc of this.npcs) {
      if (!npc.visible) continue;
      const hits = this.raycaster.intersectObject(npc.rig.group, true);
      if (hits.length > 0) {
        const dist = activePos.distanceTo(npc.rig.group.position);
        if (dist < 6.8) {
          this.callbacks.onInteractNPC(npc.def);
        } else if (!this.inCar) {
          this.playerTarget = npc.rig.group.position.clone();
          this.clickMarker.position.set(this.playerTarget.x, 0.08, this.playerTarget.z);
          this.clickMarker.visible = true;
        }
        return;
      }
    }

    // 2. Click player's car
    if (this.currentZone === 'city' && this.playerCarRig && !this.inCar && this.latestState) {
      const carHits = this.raycaster.intersectObject(this.playerCarRig.group, true);
      if (carHits.length > 0) {
        const dist = this.playerPos.distanceTo(this.carPos);
        if (dist < 6.2) {
          this.toggleCar(this.latestState);
        } else {
          this.playerTarget = this.carPos.clone();
          this.clickMarker.position.set(this.carPos.x, 0.08, this.carPos.z);
          this.clickMarker.visible = true;
        }
        return;
      }
    }

    // 3. Click Landmark Beacon in city
    if (this.currentZone === 'city') {
      for (const b of this.beacons) {
        const hits = this.raycaster.intersectObject(b.hitTarget, true);
        if (hits.length > 0) {
          const dist = Math.hypot(activePos.x - b.def.x, activePos.z - b.def.z);
          if (dist < Math.max(b.def.radius, 8.5)) {
            this.callbacks.onInteractLandmark(b.def.id);
          } else if (!this.inCar) {
            this.playerTarget = new THREE.Vector3(b.def.x, 0, b.def.z);
            this.clickMarker.position.set(b.def.x, 0.08, b.def.z);
            this.clickMarker.visible = true;
          }
          return;
        }
      }
    }

    // 4. Ground click-to-move when on foot
    if (!this.inCar) {
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hitPt)) {
        hitPt.x = THREE.MathUtils.clamp(hitPt.x, -this.playerBounds, this.playerBounds);
        hitPt.z = THREE.MathUtils.clamp(hitPt.z, -this.playerBounds, this.playerBounds);
        hitPt.y = 0;
        this.playerTarget = hitPt;
        this.clickMarker.position.set(hitPt.x, 0.08, hitPt.z);
        this.clickMarker.visible = true;
      }
    }
  }

  private polyMat(
    color: number,
    emissive = 0x000000,
    emissiveIntensity = 0,
    roughness = 0.68,
    metalness = 0.1
  ): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity,
      roughness,
      metalness,
      flatShading: true,
    });
  }

  private texMat(
    map: THREE.CanvasTexture,
    options?: {
      color?: number;
      emissive?: number;
      emissiveIntensity?: number;
      roughness?: number;
      metalness?: number;
      transparent?: boolean;
      opacity?: number;
    }
  ): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      map,
      color: options?.color ?? 0xffffff,
      emissive: options?.emissive ?? 0x000000,
      emissiveIntensity: options?.emissiveIntensity ?? 0,
      roughness: options?.roughness ?? 0.72,
      metalness: options?.metalness ?? 0.08,
      transparent: options?.transparent ?? false,
      opacity: options?.opacity ?? 1,
    });
    // Fachadas de vidro ganham janelas acesas emissivas automaticamente — exceto quando o chamador
    // já definiu um emissivo próprio (brilho uniforme tingido), para não mudar esse visual.
    const emissiveMask = getEmissiveCompanion(map);
    if (emissiveMask && options?.emissive === undefined) {
      mat.emissive.setHex(0xffffff);
      mat.emissiveMap = emissiveMask;
      mat.emissiveIntensity = this.lastWindowGlow >= 0 ? this.lastWindowGlow : windowGlowForNight(this.hubNight);
      this.windowMats.push(mat);
    }
    return mat;
  }

  private clearGroup(g: THREE.Group): void {
    const disposed = new Set<THREE.Material>();
    while (g.children.length > 0) {
      const child = g.children[0];
      g.remove(child);
      child.traverse((obj) => {
        // InstancedMesh guarda instanceMatrix/instanceColor como atributos próprios na GPU:
        // só são liberados via dispose() do mesh (senão vazam a cada troca de hub).
        if (obj instanceof THREE.InstancedMesh) obj.dispose();
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) {
              m.dispose();
              disposed.add(m);
            }
          } else {
            obj.material.dispose();
            disposed.add(obj.material);
          }
        }
      });
    }
    // Materiais de janela descartados saem da lista de brilho (upgrades de Casa/HQ sem trocar de hub).
    if (disposed.size > 0 && this.windowMats.length > 0) {
      this.windowMats = this.windowMats.filter((m) => !disposed.has(m));
    }
  }

  private wrapAngle(angle: number): number {
    let a = (angle + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    return a + this.wrapAngle(b - a) * t;
  }

  // ==================== ATMOSFERA, IBL & SOMBRAS ====================

  private setShadowHalf(half: number): void {
    this.shadowHalf = half;
    const cam = this.sunLight.shadow.camera;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.updateProjectionMatrix();
  }

  /** Aplica o perfil de luz/névoa/exposição do hub (substitui os blocos inline de cada buildXxx). */
  private applyHubAtmosphere(zone: ZoneId): void {
    const a = HUB_ATMOSPHERE[zone];
    this.scene.fog = new THREE.FogExp2(a.fogColor, a.fogDensity);
    this.renderer.toneMappingExposure = a.exposure;
    this.ambientLight.intensity = a.ambient;
    this.sunLight.color.setHex(a.sunColor);
    this.sunLight.intensity = a.sunIntensity;
    this.sunOffset.set(a.sunOffset[0], a.sunOffset[1], a.sunOffset[2]);
    this.hemiLight.color.setHex(a.hemiSky);
    this.hemiLight.groundColor.setHex(a.hemiGround);
    this.hemiLight.intensity = a.hemiIntensity;
    this.rimLight.color.setHex(a.rimColor);
    this.rimLight.intensity = a.rimIntensity;
    this.hubNight = a.night;
    this.setShadowHalf(a.shadowHalf);

    // Base de rotação do espaço da luz, usada para "travar" o frustum de sombra na grade de texels.
    this.tmpVecA.set(0, 0, 0);
    this.tmpVecB.copy(this.sunOffset).negate();
    this.shadowLightRot.lookAt(this.tmpVecA, this.tmpVecB, THREE.Object3D.DEFAULT_UP);
    this.shadowLightRotInv.copy(this.shadowLightRot).invert();

    this.lastWindowGlow = -1;
    this.envSingBucket = -1;
  }

  /**
   * Faz o sol (e o frustum de sombra) acompanhar o foco da câmera. O centro é arredondado para
   * múltiplos do tamanho de 1 texel no espaço da luz, senão as bordas da sombra "tremem" ao andar.
   */
  private updateSunShadow(focus: THREE.Vector3): void {
    const texel = (this.shadowHalf * 2) / this.sunLight.shadow.mapSize.x;
    const p = this.tmpVecC.set(focus.x, 0, focus.z).applyMatrix4(this.shadowLightRotInv);
    p.x = Math.round(p.x / texel) * texel;
    p.y = Math.round(p.y / texel) * texel;
    p.applyMatrix4(this.shadowLightRot);
    this.sunLight.target.position.copy(p);
    this.sunLight.position.copy(p).add(this.sunOffset);
  }

  /**
   * Regenera o environment map (PMREM) a partir do domo do céu. Barato (~1 cubo 256px + blur),
   * mas só roda na troca de hub ou quando a singularidade muda o céu em degraus de 10%.
   */
  private refreshEnvironment(singRatio: number): void {
    const bucket = Math.round(singRatio * 10);
    if (bucket === this.envSingBucket) return;
    this.envSingBucket = bucket;
    const next = this.pmrem.fromScene(this.envScene, 0.04, 0.1, 400);
    if (this.envRT) this.envRT.dispose();
    this.envRT = next;
    this.scene.environment = next.texture;
    // IBL fraco: complementa a hemisférica sem lavar o contraste do flat shading.
    this.scene.environmentIntensity = ENV_INTENSITY;
  }

  /** Brilho das janelas emissivas: noite do hub + escurecimento do céu pela singularidade. */
  private updateWindowGlow(singRatio: number): void {
    const night = Math.max(this.hubNight, this.currentZone === 'city' ? singRatio * 0.85 : 0);
    const glow = windowGlowForNight(night);
    if (Math.abs(glow - this.lastWindowGlow) < 0.01) return;
    this.lastWindowGlow = glow;
    for (const m of this.windowMats) m.emissiveIntensity = glow;
  }

  // ==================== DETAILED STYLIZED CHARACTERS & BODYGUARDS ====================

  private createCharacterMesh(
    coatColor: number,
    accentColor: number,
    isPlayer = false,
    options?: {
      isBodyguard?: boolean;
      sunglasses?: boolean;
      earpiece?: boolean;
      shirtColor?: number;
      tieColor?: number;
      pantsColor?: number;
      hairColor?: number;
    }
  ): CharacterRig {
    const group = new THREE.Group();
    const isGuard = Boolean(options?.isBodyguard);

    const pantsColor = options?.pantsColor ?? (isGuard ? 0x0b0f19 : 0x1e293b);
    const shirtColor = options?.shirtColor ?? (isGuard ? 0xf8fafc : isPlayer ? 0xf1f5f9 : 0xe2e8f0);
    const hairColor = options?.hairColor ?? (isGuard ? 0x090d16 : isPlayer ? 0x0f172a : 0x2b2d38);

    const coatMat = this.polyMat(coatColor, 0x000000, 0, isGuard ? 0.52 : 0.62, isGuard ? 0.14 : 0.08);
    const pantsMat = this.polyMat(pantsColor, 0x000000, 0, 0.72, 0.08);
    const shoeMat = this.polyMat(isPlayer ? 0xf8fafc : 0x090d16, 0x000000, 0, 0.35, 0.25);
    const shirtMat = this.polyMat(shirtColor, 0x000000, 0, 0.65);
    const skinMat = this.polyMat(0xf4c7a1, 0x000000, 0, 0.75);
    const accentMat = this.polyMat(accentColor, accentColor, isPlayer ? 0.35 : 0.18, 0.35, 0.25);

    // Hip-pivoted articulated legs with shoes
    const makeLeg = (x: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.76, 0);

      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.24), pantsMat);
      thigh.position.y = -0.32;
      thigh.castShadow = true;

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.14, 0.34), shoeMat);
      shoe.position.set(0, -0.68, 0.05);
      shoe.castShadow = true;

      if (isPlayer) {
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.35), accentMat);
        sole.position.set(0, -0.74, 0.05);
        pivot.add(sole);
      }

      pivot.add(thigh, shoe);
      return pivot;
    };

    const leftLeg = makeLeg(-0.15);
    const rightLeg = makeLeg(0.15);

    // Tailored torso + open blazer front + inner shirt & tie/belt
    const torsoW = isGuard ? 0.68 : 0.62;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, 0.74, 0.34), coatMat);
    torso.position.y = 1.13;
    torso.castShadow = true;
    torso.receiveShadow = true;

    // Shoulder pads for athletic GTA silhouette
    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.14, 0.18, 0.36), coatMat);
    shoulders.position.y = 1.44;
    shoulders.castShadow = true;

    // Visible crisp shirt V-front
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.05), shirtMat);
    shirtFront.position.set(0, 1.19, 0.16);

    // Belt + metallic buckle
    const belt = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.02, 0.08, 0.36), this.polyMat(0x090d16, 0, 0, 0.4, 0.3));
    belt.position.y = 0.78;
    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.08, 0.04),
      this.polyMat(0xfbbf24, 0xf59e0b, 0.2, 0.25, 0.8)
    );
    buckle.position.set(0, 0.78, 0.18);

    group.add(leftLeg, rightLeg, torso, shoulders, shirtFront, belt, buckle);

    if (isGuard || options?.tieColor !== undefined) {
      const tie = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.44, 0.04),
        this.polyMat(options?.tieColor ?? 0x090d16, 0, 0, 0.45)
      );
      tie.position.set(0, 1.17, 0.185);
      // Blazer lapels
      for (const lx of [-0.14, 0.14]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.38, 0.04), coatMat);
        lapel.position.set(lx, 1.28, 0.175);
        lapel.rotation.z = lx > 0 ? -0.15 : 0.15;
        group.add(lapel);
      }
      group.add(tie);
    } else {
      // Stylish collar accent
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.12, 8), accentMat);
      collar.position.y = 1.52;
      group.add(collar);
    }

    // Shoulder-pivoted arms with cuffs & hands
    const makeArm = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * (torsoW * 0.5 + 0.13), 1.44, 0);

      // Braço 8 cm mais longo que o original: a mão termina abaixo do quadril (antes ficava
      // na altura do cinto e a silhueta parecia "de bonequinho").
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.2), coatMat);
      sleeve.position.y = -0.31;
      sleeve.castShadow = true;

      const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.18), shirtMat);
      cuff.position.y = -0.64;

      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.14), skinMat);
      hand.position.y = -0.73;

      pivot.add(sleeve, cuff, hand);

      if (isPlayer && side === -1) {
        // Subtle glowing founder smartwatch
        const watch = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.06, 0.17), accentMat);
        watch.position.y = -0.66;
        pivot.add(watch);
      }
      return pivot;
    };

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    group.add(leftArm, rightArm);

    // Head assembly
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.58, 0);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 6), skinMat);
    neck.position.y = 0.02;

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), skinMat);
    head.position.y = 0.27;
    head.castShadow = true;

    // Stylized layered hair
    const hairMat = this.polyMat(hairColor, 0x000000, 0, 0.78);
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.46), hairMat);
    hairTop.position.set(0, 0.5, -0.01);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.14), hairMat);
    hairBack.position.set(0, 0.34, -0.18);
    const hairQuiff = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.18), hairMat);
    hairQuiff.position.set(0, 0.56, 0.11);
    hairQuiff.rotation.x = -0.18;

    headGroup.add(neck, head, hairTop, hairBack, hairQuiff);

    if (options?.sunglasses || isGuard) {
      // Sharp dark reflective aviator sunglasses
      const shadeMat = this.polyMat(0x020617, 0x1e293b, 0.25, 0.08, 0.88);
      const frameMat = this.polyMat(0x94a3b8, 0, 0, 0.25, 0.85);
      for (const sx of [-0.1, 0.1]) {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.05), shadeMat);
        lens.position.set(sx, 0.3, 0.215);
        headGroup.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.04), frameMat);
      bridge.position.set(0, 0.325, 0.215);
      headGroup.add(bridge);
    } else {
      // Subtle expressive stylized eyes
      const eyeMat = this.polyMat(0x0f172a, 0, 0, 0.3);
      for (const ex of [-0.09, 0.09]) {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.03), eyeMat);
        eye.position.set(ex, 0.29, 0.21);
        headGroup.add(eye);
      }
    }

    if (options?.earpiece || isGuard) {
      // Glowing red tactical earpiece + mic wire on right ear!
      const earDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 6, 6),
        this.polyMat(0xef4444, 0xef4444, 1.8, 0.2)
      );
      earDot.position.set(0.225, 0.25, 0.02);

      const wire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.24, 4),
        this.polyMat(0x111827)
      );
      wire.position.set(0.21, 0.12, -0.02);
      wire.rotation.z = 0.22;

      headGroup.add(earDot, wire);
    }

    group.add(headGroup);

    if (isGuard) {
      group.scale.set(1.05, 1.06, 1.05);
    }

    let ring: THREE.Mesh | undefined;
    if (isPlayer) {
      const ringGeo = new THREE.RingGeometry(0.58, 0.78, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      });
      ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      group.add(ring);
    }

    return { group, leftLeg, rightLeg, leftArm, rightArm, head: headGroup, ring };
  }

  private createBodyguardMesh(): CharacterRig {
    return this.createCharacterMesh(0x0b0f19, 0xef4444, false, {
      isBodyguard: true,
      sunglasses: true,
      earpiece: true,
      shirtColor: 0xf8fafc,
      tieColor: 0x090d16,
      pantsColor: 0x090d16,
      hairColor: 0x0f172a,
    });
  }

  // ==================== BODYGUARD ESCORT SQUAD ====================

  private syncBodyguards(state: GameState, snapToPlayer: boolean): void {
    const targetCount = Math.min(4, Math.max(0, Math.floor(state.security?.['bodyguard'] || 0)));

    while (this.bodyguards.length > targetCount) {
      const removed = this.bodyguards.pop()!;
      this.bodyguardGroup.remove(removed.rig.group);
      removed.rig.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            for (const m of obj.material) m.dispose();
          } else {
            obj.material.dispose();
          }
        }
      });
    }

    while (this.bodyguards.length < targetCount) {
      const slotIndex = this.bodyguards.length;
      const rig = this.createBodyguardMesh();
      const pos = this.computeFormationPos(slotIndex, new THREE.Vector3());
      this.enforceBodyguardCarClearance(pos, slotIndex, 0.016, true);
      this.resolveCollisions(pos, 0.55);
      pos.x = THREE.MathUtils.clamp(pos.x, -this.playerBounds, this.playerBounds);
      pos.z = THREE.MathUtils.clamp(pos.z, -this.playerBounds, this.playerBounds);
      rig.group.position.copy(pos);
      rig.group.rotation.y = this.playerYaw;
      rig.group.visible = !this.inCar;
      this.bodyguardGroup.add(rig.group);
      this.bodyguards.push({ rig, pos, yaw: this.playerYaw, slotIndex });
    }

    if (snapToPlayer) {
      for (const g of this.bodyguards) {
        this.computeFormationPos(g.slotIndex, g.pos);
        this.enforceBodyguardCarClearance(g.pos, g.slotIndex, 0.016, true);
        this.resolveCollisions(g.pos, 0.55);
        g.pos.x = THREE.MathUtils.clamp(g.pos.x, -this.playerBounds, this.playerBounds);
        g.pos.z = THREE.MathUtils.clamp(g.pos.z, -this.playerBounds, this.playerBounds);
        g.yaw = this.playerYaw;
        g.rig.group.position.copy(g.pos);
        g.rig.group.rotation.y = g.yaw;
        g.rig.group.visible = !this.inCar;
      }
      this.wasInCarForGuards = this.inCar;
    }
  }

  private enforceBodyguardCarClearance(
    pos: THREE.Vector3,
    slotIndex: number,
    dt: number,
    immediate: boolean
  ): void {
    if (this.inCar || this.currentZone !== 'city' || !this.playerCarRig) return;

    const carCenter = this.playerCarRig.group.position;
    const dx = pos.x - carCenter.x;
    const dz = pos.z - carCenter.z;
    const minDist = 3.3;
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist) return;

    let nx: number;
    let nz: number;
    let dist: number;
    if (distSq > 0.0001) {
      dist = Math.sqrt(distSq);
      nx = dx / dist;
      nz = dz / dist;
    } else {
      dist = 0;
      const sideSign = slotIndex % 2 === 0 ? -1 : 1;
      const fallbackAngle = this.carYaw + sideSign * Math.PI * 0.5 + (slotIndex >= 2 ? 0.35 : -0.35);
      nx = Math.sin(fallbackAngle);
      nz = Math.cos(fallbackAngle);
    }

    const overlap = minDist - dist;
    if (immediate) {
      pos.x = carCenter.x + nx * minDist;
      pos.z = carCenter.z + nz * minDist;
    } else {
      const hardClearance = Math.max(0, 2.75 - dist);
      const smoothPush = overlap * Math.min(1, dt * 16);
      const push = Math.min(overlap, Math.max(hardClearance, smoothPush));
      pos.x += nx * push;
      pos.z += nz * push;
    }
  }

  private computeFormationPos(slotIndex: number, out: THREE.Vector3): THREE.Vector3 {
    const slot = BODYGUARD_FORMATION[slotIndex % BODYGUARD_FORMATION.length];
    const fwdX = Math.sin(this.playerYaw);
    const fwdZ = Math.cos(this.playerYaw);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);
    out.set(
      this.playerPos.x + rightX * slot.side + fwdX * slot.back,
      0,
      this.playerPos.z + rightZ * slot.side + fwdZ * slot.back
    );
    return out;
  }

  private updateBodyguards(dt: number, elapsed: number, state: GameState): void {
    this.syncBodyguards(state, false);
    if (this.bodyguards.length === 0) {
      this.wasInCarForGuards = this.inCar;
      return;
    }

    // Smoothly hop inside car when driving
    if (this.inCar) {
      for (const g of this.bodyguards) {
        g.rig.group.visible = false;
        g.pos.copy(this.carPos);
        g.yaw = this.carYaw;
      }
      this.wasInCarForGuards = true;
      return;
    }

    // Just exited car: step out cleanly outside the vehicle perimeter!
    if (this.wasInCarForGuards && !this.inCar) {
      this.wasInCarForGuards = false;
      for (const g of this.bodyguards) {
        const sideSign = g.slotIndex % 2 === 0 ? -1 : 1;
        const backOff = g.slotIndex >= 2 ? -1.6 : 0.5;
        const rightX = Math.cos(this.carYaw);
        const rightZ = -Math.sin(this.carYaw);
        const fwdX = Math.sin(this.carYaw);
        const fwdZ = Math.cos(this.carYaw);
        g.pos.set(
          this.carPos.x + rightX * sideSign * 3.35 + fwdX * backOff,
          0,
          this.carPos.z + rightZ * sideSign * 3.35 + fwdZ * backOff
        );
        this.enforceBodyguardCarClearance(g.pos, g.slotIndex, dt, true);
        this.resolveCollisions(g.pos, 0.55);
        g.pos.x = THREE.MathUtils.clamp(g.pos.x, -this.playerBounds, this.playerBounds);
        g.pos.z = THREE.MathUtils.clamp(g.pos.z, -this.playerBounds, this.playerBounds);
        g.yaw = this.playerYaw;
        g.rig.group.position.copy(g.pos);
        g.rig.group.rotation.y = g.yaw;
        g.rig.group.visible = true;
      }
    }

    // Tight protective formation tracking with parked-vehicle avoidance
    for (const g of this.bodyguards) {
      g.rig.group.visible = true;
      this.computeFormationPos(g.slotIndex, this.tmpVecA);
      this.enforceBodyguardCarClearance(this.tmpVecA, g.slotIndex, dt, true);
      this.tmpVecA.x = THREE.MathUtils.clamp(this.tmpVecA.x, -this.playerBounds, this.playerBounds);
      this.tmpVecA.z = THREE.MathUtils.clamp(this.tmpVecA.z, -this.playerBounds, this.playerBounds);

      this.tmpVecB.copy(this.tmpVecA).sub(g.pos);
      this.tmpVecB.y = 0;
      const dist = this.tmpVecB.length();

      if (dist > 18) {
        // Snap if teleported or extremely separated
        g.pos.copy(this.tmpVecA);
        g.yaw = this.playerYaw;
        this.animateRig(g.rig, false, elapsed);
      } else if (dist > 0.22) {
        this.tmpVecB.divideScalar(dist);
        const catchupSpeed = THREE.MathUtils.clamp(6.8 + dist * 2.2, 6.8, 14.5);
        g.pos.addScaledVector(this.tmpVecB, Math.min(catchupSpeed * dt, dist));

        const moveYaw = Math.atan2(this.tmpVecB.x, this.tmpVecB.z);
        g.yaw = this.lerpAngle(g.yaw, moveYaw, Math.min(1, dt * 12));
        this.animateRig(g.rig, true, elapsed * (catchupSpeed > 10 ? 13 : 9.5) + g.slotIndex * 1.1);
      } else {
        // Alert guard stance facing player heading with subtle tactical head scan
        const scanOffset = Math.sin(elapsed * 0.9 + g.slotIndex * 1.9) * 0.22;
        g.yaw = this.lerpAngle(g.yaw, this.playerYaw + scanOffset, Math.min(1, dt * 5));
        this.animateRig(g.rig, false, elapsed);
        if (g.rig.head) {
          g.rig.head.rotation.y = Math.sin(elapsed * 1.35 + g.slotIndex * 2.3) * 0.26;
        }
      }

      this.enforceBodyguardCarClearance(g.pos, g.slotIndex, dt, false);
      this.resolveCollisions(g.pos, 0.55);
      g.pos.x = THREE.MathUtils.clamp(g.pos.x, -this.playerBounds, this.playerBounds);
      g.pos.z = THREE.MathUtils.clamp(g.pos.z, -this.playerBounds, this.playerBounds);

      g.rig.group.position.copy(g.pos);
      g.rig.group.rotation.y = g.yaw;
    }
  }

  // ==================== VISUAL THREAT / SIREN EFFECT ====================

  private updateThreatSirens(elapsed: number, state: GameState): void {
    const anchor = this.inCar ? this.carPos : this.playerPos;
    const isGovRaid = state.activeThreat?.kind === 'gov_raid';
    const isHighHeat = state.govHeat >= 80;
    const isRivalHack = state.activeThreat?.kind === 'rival_hack';

    if (isGovRaid || isHighHeat) {
      this.sirenRedLight.visible = true;
      this.sirenBlueLight.visible = true;
      this.sirenRedLight.color.setHex(0xff1d38);
      this.sirenBlueLight.color.setHex(0x1e88ff);

      const freq = isGovRaid ? 15.0 : 9.5;
      const peak = isGovRaid ? 9.5 : 5.2;
      const phase = Math.sin(elapsed * freq);
      const redPulse = phase > 0 ? Math.pow(phase, 0.55) : 0.08;
      const bluePulse = phase < 0 ? Math.pow(-phase, 0.55) : 0.08;

      this.sirenRedLight.position.set(anchor.x - 2.6, 3.4, anchor.z + 1.5);
      this.sirenBlueLight.position.set(anchor.x + 2.6, 3.4, anchor.z - 1.5);
      this.sirenRedLight.intensity = redPulse * peak;
      this.sirenBlueLight.intensity = bluePulse * peak;
    } else if (isRivalHack) {
      this.sirenRedLight.visible = true;
      this.sirenBlueLight.visible = true;
      this.sirenRedLight.color.setHex(0xef4444);
      this.sirenBlueLight.color.setHex(0xf97316);

      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 11.5);
      this.sirenRedLight.position.set(anchor.x - 2.2, 3.1, anchor.z);
      this.sirenBlueLight.position.set(anchor.x + 2.2, 3.1, anchor.z);
      this.sirenRedLight.intensity = 2.0 + pulse * 5.0;
      this.sirenBlueLight.intensity = 2.0 + (1 - pulse) * 4.5;
    } else {
      this.sirenRedLight.visible = false;
      this.sirenBlueLight.visible = false;
      this.sirenRedLight.intensity = 0;
      this.sirenBlueLight.intensity = 0;
    }
  }

  // ==================== DETAILED LOW-POLY VEHICLE FACTORY ====================

  private createHeadlightBeamMesh(color = 0xfef3c7, length = 3.6, radius = 0.56, opacity = 0.085): THREE.Mesh {
    const geo = new THREE.ConeGeometry(radius, length, 16, 4, true);
    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      const t = THREE.MathUtils.clamp((length * 0.5 - posAttr.getY(i)) / length, 0, 1);
      const fade = Math.pow(1 - t, 1.35);
      colors[i * 3] = fade;
      colors[i * 3 + 1] = fade;
      colors[i * 3 + 2] = fade;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.translate(0, -length * 0.5, 0);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      vertexColors: true,
      side: THREE.FrontSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return new THREE.Mesh(geo, mat);
  }

  private buildCarMesh(carDef: CarDef, enablePointLight = true): CarRig {
    const group = new THREE.Group();
    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);

    const style = carDef.style;
    const bodyMat = this.polyMat(
      carDef.bodyColor,
      0x000000,
      0,
      style === 'beater' ? 0.58 : 0.22,
      style === 'cyber' ? 0.68 : 0.34
    );
    const accentMat = this.polyMat(
      carDef.accentColor,
      carDef.accentColor,
      style === 'cyber' || style === 'hyper' ? 0.55 : 0.08,
      0.3,
      0.38
    );
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0b1628,
      emissive: 0x163459,
      emissiveIntensity: 0.26,
      roughness: 0.08,
      metalness: 0.85,
    });
    const darkMat = this.polyMat(0x111827, 0x000000, 0, 0.72, 0.22);
    const chromeMat = this.polyMat(0xe2e8f0, 0x000000, 0, 0.22, 0.88);
    const headLightMat = this.polyMat(0xfefce8, 0xfef08a, 1.85, 0.15);
    const tailLightMat = this.polyMat(0xdc2626, 0xef4444, 0.85, 0.2);

    const tailLightMats: THREE.MeshStandardMaterial[] = [tailLightMat];
    const headlightBeams: THREE.Mesh[] = [];
    let underglowMesh: THREE.Mesh | undefined;
    let underglowLight: THREE.PointLight | undefined;

    const addHeadlightBeams = (lx: number, ly: number, lz: number, beamColor = 0xfef3c7, opacity = 0.085): void => {
      for (const sx of [-lx, lx]) {
        const beam = this.createHeadlightBeamMesh(beamColor, 3.6, 0.54, opacity);
        beam.position.set(sx, ly, lz);
        beam.rotation.x = 0.03;
        bodyGroup.add(beam);
        headlightBeams.push(beam);
      }
    };

    const addSideMirrors = (mx: number, my: number, mz: number): void => {
      for (const sx of [-mx, mx]) {
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.15), bodyMat);
        mirror.position.set(sx, my, mz);
        bodyGroup.add(mirror);
      }
    };

    const addDualExhaust = (ex: number, ey: number, ez: number): void => {
      for (const sx of [-ex, ex]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 8), chromeMat);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(sx, ey, ez);
        bodyGroup.add(pipe);
      }
    };

    if (style === 'beater') {
      // Iconic Uno Mille com Escada no Teto (Upgraded!)
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 3.38), bodyMat);
      chassis.position.set(0, 0.54, 0);
      chassis.castShadow = true;
      chassis.receiveShadow = true;

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.68, 1.98), bodyMat);
      cabin.position.set(0, 1.12, -0.24);
      cabin.castShadow = true;

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.54, 0.1), glassMat);
      windshield.position.set(0, 1.13, 0.74);
      windshield.rotation.x = -0.24;

      const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.46, 0.1), glassMat);
      rearGlass.position.set(0, 1.13, -1.24);
      rearGlass.rotation.x = 0.18;

      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 1.56), glassMat);
      sideGlass.position.set(0, 1.14, -0.24);

      const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 0.3), darkMat);
      frontBumper.position.set(0, 0.38, 1.66);
      const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 0.3), darkMat);
      rearBumper.position.set(0, 0.38, -1.66);

      const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.08), darkMat);
      grille.position.set(0, 0.58, 1.69);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.09, 3.18), accentMat);
      stripe.position.set(0, 0.56, 0);

      // Roof rack + aluminum ladder
      const rackMat = this.polyMat(0x334155);
      for (const rz of [-0.95, 0.45]) {
        const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.07, 0.09), rackMat);
        crossbar.position.set(0, 1.51, rz);
        bodyGroup.add(crossbar);
      }
      const ladderGroup = new THREE.Group();
      ladderGroup.position.set(0.12, 1.62, -0.15);
      ladderGroup.rotation.y = 0.05;
      for (const lx of [-0.24, 0.24]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 2.75), chromeMat);
        rail.position.set(lx, 0, 0);
        rail.castShadow = true;
        ladderGroup.add(rail);
      }
      for (let i = 0; i < 7; i++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.05), chromeMat);
        rung.position.set(0, 0, -1.15 + i * 0.38);
        ladderGroup.add(rung);
      }

      for (const lx of [-0.62, 0.62]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.1), headLightMat);
        hl.position.set(lx, 0.6, 1.69);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.1), tailLightMat);
        tl.position.set(lx, 0.62, -1.69);
        bodyGroup.add(hl, tl);
      }

      addSideMirrors(0.95, 0.96, 0.58);
      addDualExhaust(0.42, 0.28, -1.72);
      addHeadlightBeams(0.62, 0.58, 1.72, 0xfef3c7, 0.085);
      bodyGroup.add(chassis, cabin, windshield, rearGlass, sideGlass, frontBumper, rearBumper, grille, stripe, ladderGroup);
    } else if (style === 'sedan') {
      // Civic Si Rebaixado Sport Sedan
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.52, 4.08), bodyMat);
      chassis.position.set(0, 0.5, 0);
      chassis.castShadow = true;
      chassis.receiveShadow = true;

      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.2, 1.38), bodyMat);
      hood.position.set(0, 0.8, 1.16);
      hood.rotation.x = 0.09;

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.58, 1.98), bodyMat);
      cabin.position.set(0, 1.04, -0.16);
      cabin.castShadow = true;

      const frontWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 0.1), glassMat);
      frontWindshield.position.set(0, 1.04, 0.82);
      frontWindshield.rotation.x = -0.52;

      const rearWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.48, 0.1), glassMat);
      rearWindshield.position.set(0, 1.04, -1.15);
      rearWindshield.rotation.x = 0.54;

      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.4, 1.66), glassMat);
      sideGlass.position.set(0, 1.05, -0.16);

      const frontLip = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.13, 0.36), accentMat);
      frontLip.position.set(0, 0.28, 1.98);
      const sideSkirts = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 2.7), darkMat);
      sideSkirts.position.set(0, 0.26, 0);

      for (const sx of [-0.64, 0.64]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.18), darkMat);
        strut.position.set(sx, 0.94, -1.78);
        bodyGroup.add(strut);
      }
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.36), accentMat);
      wing.position.set(0, 1.13, -1.86);
      wing.rotation.x = 0.12;
      wing.castShadow = true;

      for (const lx of [-0.66, 0.66]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.15, 0.12), headLightMat);
        hl.position.set(lx, 0.58, 2.04);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.12), tailLightMat);
        tl.position.set(lx, 0.62, -2.04);
        bodyGroup.add(hl, tl);
      }

      addSideMirrors(0.98, 0.92, 0.52);
      addDualExhaust(0.54, 0.26, -2.08);
      addHeadlightBeams(0.66, 0.56, 2.06, 0xfef3c7, 0.085);
      bodyGroup.add(chassis, hood, cabin, frontWindshield, rearWindshield, sideGlass, frontLip, sideSkirts, wing);
    } else if (style === 'sports') {
      // Porsche 911 Carrera Sculpted Coupe
      const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.46, 4.14), bodyMat);
      lowerBody.position.set(0, 0.46, 0);
      lowerBody.castShadow = true;

      const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.98, 1.44, 8), bodyMat);
      nose.rotation.x = Math.PI / 2;
      nose.scale.set(1.32, 1, 0.44);
      nose.position.set(0, 0.54, 1.56);

      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.96, 2.28, 8), glassMat);
      canopy.rotation.x = Math.PI / 2;
      canopy.scale.set(1.08, 1, 0.56);
      canopy.position.set(0, 0.95, -0.2);
      canopy.castShadow = true;

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.13, 1.36), bodyMat);
      roofCap.position.set(0, 1.23, -0.28);

      for (const lx of [-0.68, 0.68]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.34, 8), bodyMat);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(lx, 0.7, 1.66);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 8), headLightMat);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(lx, 0.71, 1.83);
        bodyGroup.add(pod, lamp);
      }

      const rearBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.13, 0.12), tailLightMat);
      rearBar.position.set(0, 0.64, -2.06);
      const duckWing = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 0.46), accentMat);
      duckWing.position.set(0, 0.89, -1.86);
      duckWing.rotation.x = 0.24;

      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.22, 0.26), darkMat);
      diffuser.position.set(0, 0.28, -2.04);

      addSideMirrors(1.04, 0.86, 0.42);
      addDualExhaust(0.45, 0.26, -2.14);
      addHeadlightBeams(0.68, 0.68, 1.88, 0xfefce8, 0.085);
      bodyGroup.add(lowerBody, nose, canopy, roofCap, rearBar, duckWing, diffuser);
    } else if (style === 'cyber') {
      // Angular CyberGT with Full-Width Cyan Lightbar & Underglow
      const lowerWedge = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 4.38), bodyMat);
      lowerWedge.position.set(0, 0.48, 0);
      lowerWedge.castShadow = true;

      const pyramid = new THREE.Mesh(new THREE.ConeGeometry(1.54, 0.86, 4), bodyMat);
      pyramid.rotation.y = Math.PI / 4;
      pyramid.scale.set(0.96, 1, 1.86);
      pyramid.position.set(0, 1.12, -0.1);
      pyramid.castShadow = true;

      const visor = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.28, 1.92), glassMat);
      visor.position.set(0, 0.96, 0.14);

      const cyberHeadMat = this.polyMat(carDef.accentColor, carDef.accentColor, 2.4, 0.12);
      const frontBar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.12, 0.14), cyberHeadMat);
      frontBar.position.set(0, 0.66, 2.18);

      const rearBar = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 0.14), tailLightMat);
      rearBar.position.set(0, 0.72, -2.18);

      for (const sx of [-1.06, 1.06]) {
        const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 3.25), cyberHeadMat);
        rocker.position.set(sx, 0.3, 0);
        bodyGroup.add(rocker);
      }

      const glowMat = new THREE.MeshBasicMaterial({
        color: carDef.accentColor,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      underglowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 4.55), glowMat);
      underglowMesh.rotation.x = -Math.PI / 2;
      underglowMesh.position.y = 0.08;
      group.add(underglowMesh);

      addHeadlightBeams(0.75, 0.64, 2.22, carDef.accentColor, 0.085);
      bodyGroup.add(lowerWedge, pyramid, visor, frontBar, rearBar);
    } else {
      // 'hyper' — Valkyrie V12 Hypercar with Intense Neon Underglow & Swan-Neck Wing
      const monocoque = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.4, 4.48), bodyMat);
      monocoque.position.set(0, 0.4, 0);
      monocoque.castShadow = true;

      const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.1, 0.78), accentMat);
      splitter.position.set(0, 0.22, 2.04);

      const cockpit = new THREE.Mesh(new THREE.IcosahedronGeometry(0.86, 1), glassMat);
      cockpit.scale.set(0.92, 0.56, 1.68);
      cockpit.position.set(0, 0.82, 0.06);
      cockpit.castShadow = true;

      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.48, 1.48), accentMat);
      fin.position.set(0, 0.96, -1.16);

      for (const sx of [-0.72, 0.72]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 0.22), darkMat);
        pylon.position.set(sx, 0.88, -1.98);
        bodyGroup.add(pylon);
      }
      const gtWing = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.09, 0.5), accentMat);
      gtWing.position.set(0, 1.19, -2.04);
      gtWing.rotation.x = 0.14;
      gtWing.castShadow = true;

      for (const lx of [-0.78, 0.78]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.14), headLightMat);
        hl.position.set(lx, 0.52, 2.24);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.12), tailLightMat);
        tl.position.set(lx, 0.56, -2.24);
        bodyGroup.add(hl, tl);
      }

      const glowMat = new THREE.MeshBasicMaterial({
        color: carDef.accentColor,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      underglowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 4.9), glowMat);
      underglowMesh.rotation.x = -Math.PI / 2;
      underglowMesh.position.y = 0.08;
      group.add(underglowMesh);

      if (enablePointLight) {
        underglowLight = new THREE.PointLight(carDef.accentColor, 2.8, 9.5);
        underglowLight.position.set(0, 0.35, 0);
        group.add(underglowLight);
      }

      addSideMirrors(1.14, 0.76, 0.55);
      addDualExhaust(0.42, 0.28, -2.28);
      addHeadlightBeams(0.76, 0.5, 2.26, 0xbae6fd, 0.085);
      bodyGroup.add(monocoque, splitter, cockpit, fin, gtWing);
    }

    // 4 Detailed Multi-Spoke Alloy Wheels with Brake Calipers
    const wheels: THREE.Object3D[] = [];
    const frontSteerPivots: THREE.Object3D[] = [];
    const wheelbaseZ = style === 'beater' ? 1.06 : 1.34;
    const trackX = style === 'beater' ? 0.92 : style === 'hyper' ? 1.12 : 1.01;

    const tireMat = this.polyMat(0x0f172a, 0x000000, 0, 0.88);
    const rimMat = this.polyMat(
      style === 'sports' ? 0xfbbf24 : style === 'cyber' ? carDef.accentColor : 0xe2e8f0,
      style === 'cyber' ? carDef.accentColor : 0x000000,
      style === 'cyber' ? 0.55 : 0,
      0.22,
      0.82
    );
    const caliperColor = style === 'sports' || style === 'hyper' ? 0xef4444 : style === 'cyber' ? 0x22d3ee : 0xf59e0b;
    const caliperMat = this.polyMat(caliperColor, caliperColor, 0.2, 0.35, 0.4);

    const wheelCoords: [number, number, boolean][] = [
      [-trackX, wheelbaseZ, true],
      [trackX, wheelbaseZ, true],
      [-trackX, -wheelbaseZ, false],
      [trackX, -wheelbaseZ, false],
    ];

    for (const [wx, wz, isFront] of wheelCoords) {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(wx, 0.36, wz);

      // Fixed brake caliper inside hub
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.14), caliperMat);
      caliper.position.set(wx > 0 ? -0.04 : 0.04, 0.05, 0.11);
      steerPivot.add(caliper);

      const wheelSpinGroup = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;

      const rimOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.3, 10), rimMat);
      rimOuter.rotation.z = Math.PI / 2;

      const spokeA = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.42, 0.065), rimMat);
      const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.065, 0.42), rimMat);
      const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.32, 6), darkMat);
      hubCap.rotation.z = Math.PI / 2;

      wheelSpinGroup.add(tire, rimOuter, spokeA, spokeB, hubCap);
      steerPivot.add(wheelSpinGroup);
      group.add(steerPivot);

      wheels.push(wheelSpinGroup);
      if (isFront) frontSteerPivots.push(steerPivot);
    }

    return {
      group,
      bodyGroup,
      wheels,
      frontSteerPivots,
      tailLightMats,
      headlightBeams,
      underglowMesh,
      underglowLight,
    };
  }

  private buildArmoredSUVMesh(): THREE.Group {
    // Matte-Black Oligarch Armored SUV (G-Class / Escalade silhouette) with bright headlights ON!
    const g = new THREE.Group();
    const matteBlack = this.polyMat(0x11131a, 0x000000, 0, 0.78, 0.22);
    const trimMat = this.polyMat(0x1f2937, 0x000000, 0, 0.45, 0.55);
    const tintGlass = new THREE.MeshStandardMaterial({
      color: 0x050914,
      emissive: 0x0f172a,
      emissiveIntensity: 0.25,
      roughness: 0.08,
      metalness: 0.9,
    });
    const xenonMat = this.polyMat(0xe0f2fe, 0xbae6fd, 2.4, 0.1);
    const tailMat = this.polyMat(0xdc2626, 0xef4444, 1.35, 0.2);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.76, 4.55), matteBlack);
    chassis.position.set(0, 0.74, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.86, 2.95), matteBlack);
    cabin.position.set(0, 1.52, -0.45);
    cabin.castShadow = true;

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.68, 0.12), tintGlass);
    frontGlass.position.set(0, 1.54, 1.03);
    frontGlass.rotation.x = -0.14;

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.6, 2.6), tintGlass);
    sideGlass.position.set(0, 1.54, -0.46);

    // Front Armored Bullbar & Grille
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.42, 0.22), trimMat);
    bullbar.position.set(0, 0.62, 2.34);

    // Spare wheel mount on rear tailgate
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 10), matteBlack);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 1.05, -2.35);

    // Roof tactical bar
    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 2.35), trimMat);
    roofRack.position.set(0, 2.0, -0.45);

    // Bright Xenon Headlights + Subtle Volumetric Snow Beams
    for (const lx of [-0.74, 0.74]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.12), xenonMat);
      hl.position.set(lx, 0.86, 2.28);
      const beam = this.createHeadlightBeamMesh(0xe0f2fe, 3.8, 0.64, 0.085);
      beam.position.set(lx, 0.84, 2.32);
      beam.rotation.x = 0.05;

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.12), tailMat);
      tl.position.set(lx, 0.88, -2.28);
      g.add(hl, beam, tl);
    }

    // 4 Heavy Off-Road Wheels
    const tireMat = this.polyMat(0x0b0f19, 0, 0, 0.9);
    const alloyMat = this.polyMat(0x94a3b8, 0, 0, 0.3, 0.8);
    for (const [wx, wz] of [[-1.08, 1.45], [1.08, 1.45], [-1.08, -1.45], [1.08, -1.45]] as [number, number][]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.34, 12), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.set(wx, 0.46, wz);
      tire.castShadow = true;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.36, 8), alloyMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(wx, 0.46, wz);
      g.add(tire, rim);
    }

    g.add(chassis, cabin, frontGlass, sideGlass, bullbar, spare, roofRack);
    return g;
  }

  private syncPlayerCar(state: GameState): void {
    if (this.currentZone !== 'city') {
      if (this.inCar) {
        this.inCar = false;
        this.playerRig.group.visible = true;
        this.callbacks.onToggleCar(false);
      }
      if (this.playerCarRig) {
        this.clearGroup(this.vehicleGroup);
        this.playerCarRig = null;
        this.builtCarId = null;
      }
      return;
    }

    const desiredCarId = state.equippedCar;
    if (!desiredCarId) {
      if (this.inCar) {
        this.inCar = false;
        this.playerRig.group.visible = true;
        this.callbacks.onToggleCar(false);
      }
      if (this.playerCarRig) {
        this.clearGroup(this.vehicleGroup);
        this.playerCarRig = null;
        this.builtCarId = null;
      }
      this.carInitialized = false;
      return;
    }

    if (this.builtCarId === desiredCarId && this.playerCarRig) {
      return;
    }

    this.clearGroup(this.vehicleGroup);
    const carDef = resolveCarDef(desiredCarId);
    this.playerCarDef = carDef;
    this.builtCarId = desiredCarId;

    if (!this.carInitialized) {
      this.carPos.set(-6.5, 0, 15.5);
      this.carYaw = Math.PI;
      this.carInitialized = true;
    }

    this.playerCarRig = this.buildCarMesh(carDef, true);
    this.playerCarRig.group.position.copy(this.carPos);
    this.playerCarRig.group.rotation.y = this.carYaw;
    this.vehicleGroup.add(this.playerCarRig.group);
  }

  // ==================== PUBLIC API ====================

  public syncZone(state: GameState, forceRebuild = false): void {
    this.latestState = state;
    const zoneChanged = !this.zoneBuiltOnce || this.currentZone !== state.currentZone || forceRebuild;

    if (zoneChanged) {
      this.currentZone = state.currentZone;
      if (state.currentZone !== 'city') this.dataGrid.hide();
      this.zoneBuiltOnce = true;

      if (this.inCar && state.currentZone !== 'city') {
        this.inCar = false;
        this.playerRig.group.visible = true;
        this.callbacks.onToggleCar(false);
      }

      this.clearGroup(this.zoneGroup);
      this.clearGroup(this.homeGroup);
      this.clearGroup(this.hqGroup);
      this.clearGroup(this.datacenterGroup);
      this.clearGroup(this.singularityGroup);
      this.clearGroup(this.particleGroup);

      this.npcs = [];
      this.rivals = [];
      this.beacons = [];
      this.colliders = [];
      this.districtColliders = [];
      this.trafficCars = [];
      this.pedestrians = null; // malhas descartadas pelo clearGroup do zoneGroup
      this.dealershipTurntables = [];
      this.clubSpotlights = [];
      this.clubLasers = [];
      this.clubNeonMats = [];
      this.clubDiscoLight = null;
      this.clubDancers = [];
      this.airportBeaconLights = [];
      this.serverLedMats = [];
      this.hqClaudeSignMat = null;
      this.hqCrownMesh = null;
      this.svOrbMesh = null;
      this.svOrbitRings = [];
      this.snowParticles = null;
      this.fireLight = null;
      this.waterSurfaces = [];
      this.bobbingBoats = [];
      this.swayingPalms = [];
      this.animatedLanterns = [];
      this.singularityBeamMesh = null;
      this.singularityOuterBeam = null;
      this.singularityRings = [];
      this.singularityCoreMesh = null;
      this.singularityShockwave = null;
      this.singularityLight = null;
      this.singularityParticles = null;

      this.windowMats = [];

      this.builtHomeTier = -1;
      this.builtOfficeTier = -1;
      this.builtDatacenterStage = -1;
      this.playerTarget = null;
      this.clickMarker.visible = false;

      // Apply zone sky dome preset + perfil de luz/névoa/exposição do hub
      applySkyPreset(this.skyDome, SKY_PRESETS[state.currentZone]);
      this.applyHubAtmosphere(state.currentZone);

      if (state.currentZone === 'city') {
        this.playerPos.set(-10.5, 0, 19.5);
        this.playerYaw = Math.PI * 0.25;
        this.camYaw = -Math.PI * 0.22;
        this.camPitch = 0.42;
        this.camDist = 15.5;
        if (!this.carInitialized) {
          this.carPos.set(-6.5, 0, 15.5);
          this.carYaw = Math.PI;
          this.carInitialized = true;
        }
        this.buildFoundersCity(state);
      } else {
        this.playerPos.set(0, 0, 8.5);
        this.playerYaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.34;
        this.camDist = 17.5;

        switch (state.currentZone) {
          case 'trancoso':
            this.buildTrancoso(state);
            break;
          case 'florianopolis':
            this.buildFlorianopolis(state);
            break;
          case 'ibiza':
            this.buildIbiza(state);
            break;
          case 'courchevel':
            this.buildCourchevel(state);
            break;
          case 'silicon_valley':
            this.buildSiliconValley(state);
            break;
          case 'russia':
            this.buildRussia(state);
            break;
          case 'china':
            this.buildChina(state);
            break;
        }
        // Cenário de fundo/identidade do hub (fora da área jogável; ver HubDressing.ts)
        const dressing = buildHubDressing(state.currentZone, { texMat: (map, opts) => this.texMat(map, opts) });
        if (dressing) this.zoneGroup.add(dressing);
      }

      this.playerRig.group.position.copy(this.playerPos);
      this.playerRig.group.rotation.y = this.playerYaw;

      // Frame the arrival camera immediately (showcasing Moscow onion domes & scenic horizons)
      const arrivalFocus = this.inCar ? this.carPos : this.playerPos;
      const arrivalBaseY = this.inCar ? 1.35 : 1.65;
      const arrivalHorizDist = this.camDist * Math.cos(this.camPitch);
      const arrivalVertDist = this.camDist * Math.sin(this.camPitch);
      this.camLookTarget.set(arrivalFocus.x, arrivalBaseY + this.getScenicLookLift(), arrivalFocus.z);
      // Plano de chegada: a câmera começa mais longe, mais alta e girada (plano de "estabelecimento"
      // mostrando o cenário do hub) e desliza até o enquadramento normal em ~1.8 s (ver updateCamera).
      const estYaw = this.camYaw + ARRIVAL_YAW_OFFSET;
      const estHoriz = arrivalHorizDist * ARRIVAL_DIST_MULT;
      this.camera.position.set(
        arrivalFocus.x + Math.sin(estYaw) * estHoriz,
        Math.max(1.4, arrivalBaseY + arrivalVertDist * ARRIVAL_DIST_MULT + ARRIVAL_EXTRA_HEIGHT),
        arrivalFocus.z + Math.cos(estYaw) * estHoriz
      );
      this.camera.lookAt(this.camLookTarget);
      this.arrivalBlend = 1;
    }

    if (state.currentZone === 'city') {
      this.syncCityUpgrades(state);
    }

    this.syncPlayerCar(state);
    // Snap Bodyguard Escort Squad after car is synced so guards respect parked-vehicle spacing
    this.syncBodyguards(state, zoneChanged);

    // Update winter-only NPC visibility in Courchevel
    if (state.currentZone === 'courchevel') {
      const isWinter = getSeasonFromMonth(state.month) === 'Inverno';
      for (const npc of this.npcs) {
        if (npc.def.winterOnly) {
          npc.visible = isWinter;
          npc.rig.group.visible = isWinter;
        }
      }
    }
  }

  /** Estatísticas do último frame (usado pelo overlay de dev para o orçamento de performance). */
  public getRenderStats(): { calls: number; triangles: number; geometries: number; textures: number; lights: number } {
    const info = this.renderer.info;
    let lights = 0;
    this.scene.traverseVisible((o) => {
      if ((o as THREE.Light).isLight) lights++;
    });
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      lights,
    };
  }

  public triggerClaudePulse(): void {
    this.claudePulseTimer = 0.45;
  }

  public toggleCar(state: GameState): boolean {
    const now = performance.now();
    if (now - this.lastToggleCarAt < 180) return false;

    if (this.currentZone !== 'city' || !this.playerCarRig || !state.equippedCar) {
      return false;
    }

    if (this.inCar) {
      this.lastToggleCarAt = now;
      this.inCar = false;
      this.carSpeed *= 0.25;
      const leftX = Math.cos(this.carYaw) * 2.2;
      const leftZ = -Math.sin(this.carYaw) * 2.2;
      this.playerPos.set(
        THREE.MathUtils.clamp(this.carPos.x + leftX, -this.playerBounds, this.playerBounds),
        0,
        THREE.MathUtils.clamp(this.carPos.z + leftZ, -this.playerBounds, this.playerBounds)
      );
      this.playerYaw = this.carYaw;
      this.playerRig.group.position.copy(this.playerPos);
      this.playerRig.group.rotation.y = this.playerYaw;
      this.playerRig.group.visible = true;
      this.callbacks.onToggleCar(false);
      return true;
    }

    const dist = this.playerPos.distanceTo(this.carPos);
    if (dist <= 6.2) {
      this.lastToggleCarAt = now;
      this.inCar = true;
      this.playerTarget = null;
      this.clickMarker.visible = false;
      this.playerRig.group.visible = false;
      this.manualCamTimer = 0;
      this.callbacks.onToggleCar(true);
      return true;
    }

    return false;
  }

  public interactNearest(state: GameState): void {
    const now = performance.now();
    if (now - this.lastInteractAt < 180) return;
    this.latestState = state;

    const nearNPC = this.getNearestInteractableNPC();
    if (nearNPC) {
      this.lastInteractAt = now;
      this.callbacks.onInteractNPC(nearNPC);
      return;
    }

    if (this.currentZone === 'city') {
      const nearLm = this.getNearestLandmark();
      if (nearLm) {
        this.lastInteractAt = now;
        this.callbacks.onInteractLandmark(nearLm);
      }
    }
  }

  // ==================== SHARED ENVIRONMENT HELPERS ====================

  private addAnimatedOcean(cfg: {
    x: number;
    y: number;
    z: number;
    width: number;
    depth: number;
    palette: WaterPalette;
    repeatX: number;
    repeatY: number;
    amp: number;
    speed: number;
    shoreFoamZ?: number;
  }): void {
    const segX = 28;
    const segZ = 20;
    const geo = new THREE.PlaneGeometry(cfg.width, cfg.depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
    const basePositions = new Float32Array(posAttr.array.length);
    basePositions.set(posAttr.array as Float32Array);

    const texture = getWaterTexture(cfg.palette, cfg.repeatX, cfg.repeatY);
    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.16,
      metalness: 0.28,
      emissive: cfg.palette === 'sunset' ? 0x581c87 : 0x064e63,
      emissiveIntensity: cfg.palette === 'sunset' ? 0.34 : 0.22,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cfg.x, cfg.y, cfg.z);
    mesh.receiveShadow = true;
    this.zoneGroup.add(mesh);

    let foamMesh: THREE.Mesh | undefined;
    if (cfg.shoreFoamZ !== undefined) {
      const foamGeo = new THREE.PlaneGeometry(cfg.width * 0.72, 2.2);
      const foamMat = new THREE.MeshBasicMaterial({
        color: cfg.palette === 'sunset' ? 0xfde68a : 0xe0f2fe,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      foamMesh = new THREE.Mesh(foamGeo, foamMat);
      foamMesh.rotation.x = -Math.PI / 2;
      foamMesh.position.set(cfg.x, cfg.y + 0.14, cfg.shoreFoamZ);
      this.zoneGroup.add(foamMesh);
    }

    this.waterSurfaces.push({
      mesh,
      geometry: geo,
      texture,
      basePositions,
      amp: cfg.amp,
      speed: cfg.speed,
      scrollX: 0.028,
      scrollY: 0.042,
      foamMesh,
      foamBaseZ: cfg.shoreFoamZ,
    });
  }

  private buildSuperyachtMesh(scale = 1, illuminated = false): THREE.Group {
    const yacht = new THREE.Group();
    const hullWhite = this.polyMat(0xf8fafc, 0x000000, 0, 0.22, 0.24);
    const hullNavy = this.polyMat(0x0f172a, 0x000000, 0, 0.28, 0.4);
    const teakMat = this.texMat(getWoodPlankTexture('teak', 3, 2), { roughness: 0.58, metalness: 0.05 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x091628,
      emissive: illuminated ? 0xfbbf24 : 0x0ea5e9,
      emissiveIntensity: illuminated ? 0.58 : 0.2,
      roughness: 0.08,
      metalness: 0.85,
    });
    const neonRailMat = this.polyMat(
      illuminated ? 0xe879f9 : 0x22d3ee,
      illuminated ? 0xd946ef : 0x06b6d4,
      illuminated ? 1.7 : 1.0,
      0.2
    );

    // Main sculpted lower hull
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.55, 3.8), hullNavy);
    lowerHull.position.set(0, 0.4, 0);
    lowerHull.castShadow = true;

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(12.4, 1.1, 4.1), hullWhite);
    upperHull.position.set(0.3, 1.5, 0);
    upperHull.castShadow = true;

    // Pointed sleek bow wedge (+X)
    const bow = new THREE.Mesh(new THREE.ConeGeometry(2.85, 5.2, 4), hullWhite);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.scale.set(0.58, 1, 1.02);
    bow.position.set(8.6, 1.25, 0);
    bow.castShadow = true;

    // Teak aft beach-club swim deck (-X)
    const swimDeck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 3.9), teakMat);
    swimDeck.position.set(-6.8, 0.65, 0);

    // Underwater transom LED glow strip
    const underLed = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.14, 4.2), neonRailMat);
    underLed.position.set(0, 0.22, 0);

    // Deck 1 Main Saloon
    const deck1 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.5, 3.35), hullWhite);
    deck1.position.set(-0.4, 2.75, 0);
    deck1.castShadow = true;
    const deck1Glass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.92, 3.44), glassMat);
    deck1Glass.position.set(0.2, 2.8, 0);

    // Deck 2 Upper Owner's Suite + Bridge
    const deck2 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.35, 2.85), hullWhite);
    deck2.position.set(-0.2, 4.1, 0);
    deck2.castShadow = true;
    const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.78, 2.94), glassMat);
    bridgeGlass.position.set(0.35, 4.12, 0);

    // Sun Flybridge + Turquoise Jacuzzi + Radar Arch
    const flyDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 2.4), teakMat);
    flyDeck.position.set(-0.4, 4.86, 0);
    const jacuzzi = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.68, 0.42, 10),
      this.polyMat(0x22d3ee, 0x06b6d4, 0.9, 0.15)
    );
    jacuzzi.position.set(1.2, 5.1, 0);

    const radarMast = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.65, 1.8), hullWhite);
    radarMast.position.set(-0.4, 5.7, 0);
    radarMast.rotation.z = 0.25;
    const radarDome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), hullWhite);
    radarDome.position.set(-0.6, 6.65, 0);
    const mastBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 6, 6),
      this.polyMat(0xfbbf24, 0xf59e0b, 2.0)
    );
    mastBeacon.position.set(-0.6, 7.1, 0);

    yacht.add(
      lowerHull,
      upperHull,
      bow,
      swimDeck,
      underLed,
      deck1,
      deck1Glass,
      deck2,
      bridgeGlass,
      flyDeck,
      jacuzzi,
      radarMast,
      radarDome,
      mastBeacon
    );

    if (illuminated) {
      // Illuminated Ibiza Mega-Yacht LED strips + Aft Helipad + Warm Cabin Light
      const strip1 = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.1, 3.45), neonRailMat);
      strip1.position.set(-0.4, 3.52, 0);
      const amberStrip = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 0.1, 2.95),
        this.polyMat(0xfbbf24, 0xf59e0b, 1.8)
      );
      amberStrip.position.set(-0.2, 4.78, 0);

      const heliRing = new THREE.Mesh(
        new THREE.RingGeometry(1.05, 1.28, 16),
        new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide })
      );
      heliRing.rotation.x = -Math.PI / 2;
      heliRing.position.set(-5.6, 2.12, 0);

      const deckLight = new THREE.PointLight(0xfb923c, 3.5, 22);
      deckLight.position.set(0, 5.2, 2.5);
      yacht.add(strip1, amberStrip, heliRing, deckLight);
    }

    yacht.scale.setScalar(scale);
    return yacht;
  }

  private addCoconutPalm(x: number, z: number, height = 5.4, leanAngle = 0.18, leanDir = 0): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = leanDir;

    const trunkMat = this.polyMat(0x8d5524, 0x000000, 0, 0.85);
    const segments = 5;
    const segH = height / segments;
    let curY = 0;
    let curX = 0;

    for (let i = 0; i < segments; i++) {
      const rTop = 0.24 - i * 0.025;
      const rBot = 0.28 - i * 0.025;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 6), trunkMat);
      const tilt = leanAngle * (i / segments);
      seg.position.set(curX + Math.sin(tilt) * segH * 0.5, curY + segH * 0.5, 0);
      seg.rotation.z = -tilt;
      seg.castShadow = true;
      g.add(seg);
      curX += Math.sin(tilt) * segH;
      curY += Math.cos(tilt) * segH;
    }

    const crown = new THREE.Group();
    crown.position.set(curX, curY, 0);

    const frondMat = this.polyMat(0x16a34a, 0x000000, 0, 0.62);
    const frondLightMat = this.polyMat(0x22c55e, 0x000000, 0, 0.62);
    const frondCount = 7;
    for (let i = 0; i < frondCount; i++) {
      const a = (i / frondCount) * Math.PI * 2;
      const frondGroup = new THREE.Group();
      frondGroup.rotation.y = a;

      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.75, 4), i % 2 === 0 ? frondMat : frondLightMat);
      blade.scale.set(0.65, 1, 0.22);
      blade.position.set(0, 0.18, 1.35);
      blade.rotation.x = 1.24;
      blade.castShadow = true;

      frondGroup.add(blade);
      crown.add(frondGroup);
    }

    // Coconut cluster under fronds
    const cocoMat = this.polyMat(0x5c3a21);
    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2;
      const coco = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), cocoMat);
      coco.position.set(Math.cos(ca) * 0.22, -0.18, Math.sin(ca) * 0.22);
      crown.add(coco);
    }

    g.add(crown);
    this.zoneGroup.add(g);
    this.swayingPalms.push({ crown, phase: x * 0.35 + z * 0.25, amp: 0.055 });
  }

  private addClubLaserFan(parent: THREE.Object3D, x: number, y: number, z: number, colors: number[]): void {
    for (let i = 0; i < colors.length; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(x + (i - (colors.length - 1) * 0.5) * 1.4, y, z);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.12, 22, 6, 1, true),
        new THREE.MeshBasicMaterial({
          color: colors[i],
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      beam.position.set(0, 11, 0);
      pivot.add(beam);
      pivot.rotation.z = (i - 1) * 0.35;
      pivot.rotation.x = 0.28;
      parent.add(pivot);
      this.clubLasers.push(pivot);
    }
  }

  private addFallingSnow(count: number, spread: number, height: number): void {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = Math.random() * height;
      positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.24, transparent: true, opacity: 0.88 });
    this.snowParticles = new THREE.Points(geo, mat);
    this.particleGroup.add(this.snowParticles);
  }

  // ==================== 1. FOUNDERS CITY (UPGRADED GTA HUB) ====================

  private buildFoundersCity(state: GameState): void {
    // Cidade expandida: anel externo em ±48 e distritos até ±64 (ver CityDistricts.ts)
    this.playerBounds = CITY_PLAYER_BOUNDS;
    this.worldRadius = CITY_WORLD_RADIUS;

    this.scene.background = new THREE.Color(SKY_PRESETS.city.horizonColor);

    // 1. Terreno gramado 260x260 (mesma densidade de textura do antigo 142x142 com repeat 14)
    const grassGround = new THREE.Mesh(
      new THREE.BoxGeometry(260, 0.8, 260),
      this.texMat(getGrassTexture(26, 26, 'city'), { roughness: 0.92 })
    );
    grassGround.position.y = -0.4;
    grassGround.receiveShadow = true;
    this.zoneGroup.add(grassGround);

    // 2. Textured Architectural Sidewalks under the 4 Central Quadrants
    const sidewalkMat = this.texMat(getSidewalkTexture(4, 4), { roughness: 0.82 });
    const curbMat = this.polyMat(0xdbe4ef, 0x000000, 0, 0.8);
    const quadrants: [number, number][] = [
      [-14.5, 14.5],
      [-14.5, -14.5],
      [14.5, 14.5],
      [14.5, -14.5],
    ];
    for (const [qx, qz] of quadrants) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(20.0, 0.14, 20.0), curbMat);
      curb.position.set(qx, 0.07, qz);
      curb.receiveShadow = true;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.17, 19.2), sidewalkMat);
      pad.position.set(qx, 0.085, qz);
      pad.receiveShadow = true;
      this.zoneGroup.add(curb, pad);
    }

    // 3. Textured Procedural Asphalt Road Network
    const roadNSMat = this.texMat(getAsphaltTexture(1, 9), { roughness: 0.82, metalness: 0.06 });
    const roadEWMat = this.texMat(getAsphaltTexture(9, 1), { roughness: 0.82, metalness: 0.06 });
    const ringHMat = this.texMat(getAsphaltTexture(8, 1), { roughness: 0.82, metalness: 0.06 });
    const ringVMat = this.texMat(getAsphaltTexture(1, 8), { roughness: 0.82, metalness: 0.06 });

    const roadNS = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.08, 72), roadNSMat);
    roadNS.position.set(0, 0.04, -2);
    roadNS.receiveShadow = true;
    const roadEW = new THREE.Mesh(new THREE.BoxGeometry(68, 0.08, 8.2), roadEWMat);
    roadEW.position.set(0, 0.04, 0);
    roadEW.receiveShadow = true;

    const ringNorth = new THREE.Mesh(new THREE.BoxGeometry(62.4, 0.08, 6.4), ringHMat);
    ringNorth.position.set(0, 0.04, -28);
    ringNorth.receiveShadow = true;
    const ringSouth = new THREE.Mesh(new THREE.BoxGeometry(62.4, 0.08, 6.4), ringHMat);
    ringSouth.position.set(0, 0.04, 28);
    ringSouth.receiveShadow = true;
    const ringWest = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.08, 62.4), ringVMat);
    ringWest.position.set(-28, 0.04, 0);
    ringWest.receiveShadow = true;
    const ringEast = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.08, 62.4), ringVMat);
    ringEast.position.set(28, 0.04, 0);
    ringEast.receiveShadow = true;
    this.zoneGroup.add(roadNS, roadEW, ringNorth, ringSouth, ringWest, ringEast);

    // 4. Faixas de pista e de pedestre (mesmas posições de antes, agora instanciadas: 2 draw calls
    //    em vez de ~100 meshes individuais)
    const yellowMarks: { x: number; z: number; w: number; l: number; y?: number }[] = [];
    const whiteMarks: { x: number; z: number; w: number; l: number; y?: number }[] = [];
    for (let pos = -24; pos <= 24; pos += 4) {
      if (Math.abs(pos) < 5) continue;
      yellowMarks.push({ x: 0, z: pos, w: 0.24, l: 2.1 });
      yellowMarks.push({ x: pos, z: 0, w: 2.1, l: 0.24 });
    }
    for (let p = -24; p <= 24; p += 4) {
      for (const rz of [-28, 28]) whiteMarks.push({ x: p, z: rz, w: 2.0, l: 0.22 });
      for (const rx of [-28, 28]) whiteMarks.push({ x: rx, z: p, w: 0.22, l: 2.0 });
    }
    for (let s = -2.6; s <= 2.6; s += 1.3) {
      for (const cz of [-5.2, 5.2]) whiteMarks.push({ x: s, z: cz, w: 0.58, l: 1.9, y: 0.094 });
      for (const cx of [-5.2, 5.2]) whiteMarks.push({ x: cx, z: s, w: 1.9, l: 0.58, y: 0.094 });
    }
    const yellowMesh = buildInstancedRoadMarks(yellowMarks, 0xfacc15);
    const whiteMesh = buildInstancedRoadMarks(whiteMarks, 0xf8fafc);
    if (yellowMesh) this.zoneGroup.add(yellowMesh);
    if (whiteMesh) this.zoneGroup.add(whiteMesh);

    // 5. Glowing Street Lamps along boulevards
    const lampCoords: [number, number, number][] = [
      [-5.2, 9, 0], [5.2, 9, Math.PI],
      [-5.2, -9, 0], [5.2, -9, Math.PI],
      [-5.2, 21, 0], [5.2, 21, Math.PI],
      [-5.2, -21, 0], [5.2, -21, Math.PI],
      [-14, -5.2, Math.PI / 2], [14, -5.2, Math.PI / 2],
      [-14, 5.2, -Math.PI / 2], [14, 5.2, -Math.PI / 2],
      [-23, 23, Math.PI / 4], [23, 23, -Math.PI / 4],
      [-23, -23, (3 * Math.PI) / 4], [23, -23, -(3 * Math.PI) / 4],
    ];
    for (const o of buildInstancedStreetLamps(lampCoords)) this.zoneGroup.add(o);

    // 6. Árvores do centro (instanciadas). As antigas árvores "de borda" em ±35 saíram: agora ali
    //    ficam os lotes do cinturão, com árvores de calçada geradas pelo CityDistricts.
    const treeCoords: [number, number][] = [
      [-7.2, 7.2], [7.2, 7.2], [-7.2, -7.2], [7.2, -7.2],
      [-7.5, 22.5], [7.5, 22.5], [-23.2, 8.2], [23.2, 8.2],
      [-23.2, -8.2], [23.2, -8.2],
    ];
    for (const o of buildInstancedCityTrees(treeCoords)) this.zoneGroup.add(o);

    // 6a. Pedestres ambientes nas calçadas centrais: 4 rotas × 6 = 24 pessoas, 5 draw calls.
    this.pedestrians = new PedestrianCrowd(cityPedestrianPaths(), 6, 0x5eed);
    this.zoneGroup.add(this.pedestrians.group);

    // 6b. Distritos (Financeiro/Neon/Residencial/Comercial), anel externo, estacionamento e props
    const districts = buildCityDistricts({ texMat: (map, opts) => this.texMat(map, opts) });
    this.zoneGroup.add(districts.group);
    this.districtColliders = districts.colliders;
    this.updateStaticColliders();

    // 7. Static Landmarks
    this.buildDealershipLandmark();
    this.buildClubZeroLandmark();
    this.buildAirportLandmark();

    // 8. Dynamic Landmarks (Home, HQ, Mega Data Center + Singularity Core)
    this.syncCityUpgrades(state);

    // 9. Glowing Ground Beacons
    this.buildLandmarkBeacons();

    // 10. Textured Skyscraper Glass Skyline Backdrop
    this.buildCitySkylineBackdrop();

    // 11. Animated NPC Traffic Cars
    this.spawnTrafficCars();

    // 12. Deal NPCs & Rival Founders
    this.spawnZoneNPCs('city', state);
    this.spawnRivals('city');
  }

  private addStreetLamp(x: number, z: number, rotY: number, glowColor = 0xfbbf24): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const poleMat = this.polyMat(0x273244, 0x000000, 0, 0.45, 0.6);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.55, 6), poleMat);
    base.position.y = 0.28;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.8, 6), poleMat);
    pole.position.y = 2.4;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.1), poleMat);
    arm.position.set(0.52, 4.76, 0);
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.12, 0.26),
      this.polyMat(0xfef3c7, glowColor, 1.65, 0.15)
    );
    bulb.position.set(0.98, 4.66, 0);
    g.add(base, pole, arm, bulb);
    this.zoneGroup.add(g);
  }

  private buildCitySkylineBackdrop(): void {
    // Skyline mesclado além dos limites jogáveis (raio 76–96): ~6 draw calls em vez de ~100.
    this.zoneGroup.add(buildMergedSkyline({ texMat: (map, opts) => this.texMat(map, opts) }));
  }

  private buildLandmarkBeacons(): void {
    for (const lm of CITY_LANDMARKS) {
      const hex = new THREE.Color(lm.color).getHex();

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.1, 2.58, 28),
        new THREE.MeshBasicMaterial({
          color: hex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(lm.x, 0.2, lm.z);

      const innerRing = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.48, 6),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
        })
      );
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.set(lm.x, 0.22, lm.z);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.9, 2.25, 3.4, 18, 1, true),
        new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.17,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      beam.position.set(lm.x, 1.85, lm.z);

      const hitTarget = new THREE.Mesh(
        new THREE.CylinderGeometry(2.7, 2.7, 4.5, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitTarget.position.set(lm.x, 2.25, lm.z);

      this.zoneGroup.add(ring, innerRing, beam, hitTarget);
      this.beacons.push({ def: lm, ring, innerRing, beam, hitTarget });
    }
  }

  // ==================== DYNAMIC CITY UPGRADES ====================

  private syncCityUpgrades(state: GameState): void {
    if (this.builtHomeTier !== state.homeTier) {
      this.builtHomeTier = state.homeTier;
      this.rebuildHomeLandmark(state.homeTier);
    }

    if (this.builtOfficeTier !== state.officeTier) {
      this.builtOfficeTier = state.officeTier;
      this.rebuildHQLandmark(state.officeTier);
    }

    const hasMegaDC =
      (state.verticals['mega_datacenter'] || 0) > 0 ||
      (state.verticals['datacenter'] || 0) > 0 ||
      state.computePetaflops >= 25;
    const hasSingularityCore =
      (state.verticals['singularity_core'] || 0) > 0 ||
      state.singularityProgress > 0 ||
      state.singularityAchieved;

    const dcStage = hasSingularityCore ? 2 : hasMegaDC ? 1 : 0;
    if (this.builtDatacenterStage !== dcStage) {
      this.builtDatacenterStage = dcStage;
      this.rebuildDatacenterLandmark(dcStage);
    }
  }

  private rebuildHomeLandmark(tier: number): void {
    this.clearGroup(this.homeGroup);
    const g = new THREE.Group();
    g.position.set(-20.6, 0.16, 21.8);
    g.rotation.y = Math.PI * 0.75;

    if (tier <= 0) {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 3.1, 3.6),
        this.texMat(getStuccoWallTexture('#7c8796', 1, 1), { roughness: 0.92 })
      );
      body.position.y = 1.55;
      body.castShadow = true;
      body.receiveShadow = true;

      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.22, 4.0),
        this.polyMat(0x475569, 0x000000, 0, 0.78, 0.35)
      );
      roof.position.set(0, 3.22, 0);
      roof.rotation.z = 0.08;
      roof.castShadow = true;

      const win = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.88, 0.14),
        this.polyMat(0xfb923c, 0xf97316, 1.05)
      );
      win.position.set(-0.9, 1.75, 1.82);

      const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.95, 0.14), this.polyMat(0x7c2d12));
      door.position.set(0.95, 0.98, 1.82);

      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.52, 0.55), this.polyMat(0xd6d3d1));
      ac.position.set(-2.35, 2.0, 0.4);
      ac.rotation.z = -0.18;
      ac.castShadow = true;

      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.7, 4), this.polyMat(0x94a3b8));
      ant.position.set(1.2, 4.0, -0.5);
      ant.rotation.z = 0.2;

      const trash = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), this.polyMat(0x1e293b));
      trash.position.set(2.5, 0.32, 1.2);

      g.add(body, roof, win, door, ac, ant, trash);
    } else if (tier <= 2) {
      const floors = tier === 1 ? 2 : 3;
      const h = floors * 2.6;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(6.0, h, 4.6),
        this.texMat(getStuccoWallTexture(tier === 1 ? '#e2e8f0' : '#334155', 2, 2), { roughness: 0.65 })
      );
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const accentBand = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 0.35, 4.8),
        this.polyMat(tier === 1 ? 0x0ea5e9 : 0x34d399, tier === 1 ? 0x0ea5e9 : 0x34d399, 0.45)
      );
      accentBand.position.y = h - 0.3;
      g.add(accentBand);

      const woodBalconyMat = this.texMat(getWoodPlankTexture('teak', 2, 1), { roughness: 0.65 });
      for (let f = 0; f < floors; f++) {
        const y = 1.4 + f * 2.5;
        const winRow = new THREE.Mesh(
          new THREE.BoxGeometry(4.8, 1.2, 0.14),
          this.texMat(getGlassFacadeTexture('luxury', 2, 1), {
            emissive: 0xfbbf24,
            emissiveIntensity: 0.35,
            roughness: 0.16,
            metalness: 0.55,
          })
        );
        winRow.position.set(0, y, 2.32);

        const balcony = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.95), woodBalconyMat);
        balcony.position.set(-0.6, y - 0.65, 2.72);
        g.add(winRow, balcony);
      }
    } else {
      const stuccoWhite = this.texMat(getStuccoWallTexture('#f8fafc', 2, 1), { roughness: 0.38 });
      const mainVol = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 4.8), stuccoWhite);
      mainVol.position.set(0, 1.8, 0);
      mainVol.castShadow = true;
      mainVol.receiveShadow = true;

      const upperCantilever = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.8, 4.4), stuccoWhite);
      upperCantilever.position.set(0.9, 4.8, 0.35);
      upperCantilever.castShadow = true;

      const goldTrim = new THREE.Mesh(
        new THREE.BoxGeometry(6.0, 0.16, 4.6),
        this.polyMat(0xfbbf24, 0xf59e0b, 0.5, 0.22, 0.72)
      );
      goldTrim.position.set(0.9, 6.22, 0.35);

      const glassMat = this.texMat(getGlassFacadeTexture('luxury', 2, 1), {
        emissive: 0x38bdf8,
        emissiveIntensity: 0.25,
        roughness: 0.12,
        metalness: 0.65,
      });
      const glass1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.4, 0.15), glassMat);
      glass1.position.set(0, 1.8, 2.42);
      const glass2 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.8, 0.15), glassMat);
      glass2.position.set(0.9, 4.8, 2.58);

      const poolDeck = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.22, 3.2),
        this.texMat(getWoodPlankTexture('teak', 2, 2), { roughness: 0.58 })
      );
      poolDeck.position.set(-3.2, 0.11, 3.4);
      const poolWater = new THREE.Mesh(
        new THREE.BoxGeometry(3.9, 0.14, 2.3),
        this.texMat(getWaterTexture('pool', 2, 2), {
          emissive: 0x06b6d4,
          emissiveIntensity: 0.45,
          roughness: 0.12,
          metalness: 0.25,
        })
      );
      poolWater.position.set(-3.2, 0.21, 3.4);

      g.add(mainVol, upperCantilever, goldTrim, glass1, glass2, poolDeck, poolWater);

      if (tier >= 4) {
        const helipad = new THREE.Mesh(
          new THREE.CylinderGeometry(1.75, 1.85, 0.16, 16),
          this.polyMat(0x1e293b)
        );
        helipad.position.set(0.9, 6.38, 0.35);
        const heliRing = new THREE.Mesh(
          new THREE.RingGeometry(1.25, 1.48, 20),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
        );
        heliRing.rotation.x = -Math.PI / 2;
        heliRing.position.set(0.9, 6.48, 0.35);
        g.add(helipad, heliRing);
      }
    }

    this.homeGroup.add(g);
    this.updateStaticColliders();
  }

  private rebuildHQLandmark(tier: number): void {
    this.clearGroup(this.hqGroup);
    this.hqClaudeSignMat = null;
    this.hqCrownMesh = null;

    const g = new THREE.Group();
    g.position.set(-20.8, 0.16, -21.8);
    g.rotation.y = Math.PI * 0.25;

    const claudeSignMat = this.polyMat(0xf97316, 0xf97316, 1.35, 0.18);
    this.hqClaudeSignMat = claudeSignMat;

    if (tier <= 0) {
      const garage = new THREE.Mesh(
        new THREE.BoxGeometry(5.0, 3.3, 4.2),
        this.texMat(getStuccoWallTexture('#475569', 2, 1), { roughness: 0.85 })
      );
      garage.position.y = 1.65;
      garage.castShadow = true;
      garage.receiveShadow = true;

      const openBay = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.3, 0.2), this.polyMat(0x0f172a));
      openBay.position.set(0, 1.15, 2.08);

      const desk = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.12, 0.9),
        this.texMat(getWoodPlankTexture('teak', 1, 1))
      );
      desk.position.set(0, 0.85, 2.15);
      const monitor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.1), claudeSignMat);
      monitor.position.set(0, 1.28, 2.12);

      const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.72, 0.24), this.polyMat(0x0f172a));
      signBack.position.set(0, 3.65, 1.9);
      const signGlow = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 0.28), claudeSignMat);
      signGlow.position.set(0, 3.65, 1.92);

      g.add(garage, openBay, desk, monitor, signBack, signGlow);
    } else if (tier === 1) {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 6.2, 4.8),
        this.texMat(getBrickTexture('loft', 2, 2), { roughness: 0.82 })
      );
      body.position.y = 3.1;
      body.castShadow = true;
      body.receiveShadow = true;

      const cornice = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.4, 5.2), this.polyMat(0x1e293b));
      cornice.position.y = 6.3;

      for (let f = 0; f < 2; f++) {
        for (const wx of [-1.7, 0, 1.7]) {
          const w = new THREE.Mesh(
            new THREE.BoxGeometry(1.2, 1.6, 0.16),
            this.polyMat(0x38bdf8, 0x0ea5e9, 0.48, 0.18, 0.5)
          );
          w.position.set(wx, 1.8 + f * 2.6, 2.42);
          g.add(w);
        }
      }

      const neonBar = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.36, 0.25), claudeSignMat);
      neonBar.position.set(0, 6.65, 2.45);
      g.add(body, cornice, neonBar);
    } else if (tier === 2) {
      const glassMat = this.texMat(getGlassFacadeTexture('corporate', 1, 2), {
        roughness: 0.18,
        metalness: 0.58,
      });
      const tower = new THREE.Mesh(new THREE.BoxGeometry(6.2, 14.2, 5.2), glassMat);
      tower.position.y = 7.1;
      tower.castShadow = true;
      tower.receiveShadow = true;
      g.add(tower);

      for (let y = 2.0; y <= 12.5; y += 2.1) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.2, 5.5), this.polyMat(0xe2e8f0, 0, 0, 0.3, 0.6));
        fin.position.y = y;
        g.add(fin);
      }

      const signBar = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.5, 0.26), claudeSignMat);
      signBar.position.set(0, 13.7, 2.68);
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.22, 4.2, 6),
        this.polyMat(0x38bdf8, 0x38bdf8, 1.0)
      );
      spire.position.y = 16.2;
      g.add(signBar, spire);
    } else {
      const baseGlass = this.texMat(getGlassFacadeTexture('obsidian', 1, 2), {
        emissive: 0x312e81,
        emissiveIntensity: 0.22,
        roughness: 0.16,
        metalness: 0.68,
      });
      const upperGlass = this.texMat(getGlassFacadeTexture('cyber', 1, 2), {
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.22,
        roughness: 0.16,
        metalness: 0.72,
      });

      const base = new THREE.Mesh(new THREE.BoxGeometry(7.0, 11.0, 5.8), baseGlass);
      base.position.y = 5.5;
      base.castShadow = true;

      const upper = new THREE.Mesh(new THREE.BoxGeometry(5.2, 9.0, 4.4), upperGlass);
      upper.position.y = 15.0;
      upper.castShadow = true;

      for (const rx of [-2.65, 2.65]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 19.2, 0.22), claudeSignMat);
        rib.position.set(rx, 9.6, 2.25);
        g.add(rib);
      }

      const crownGroup = new THREE.Group();
      crownGroup.position.set(0, 21.4, 0);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(2.1, 0.18, 8, 16),
        this.polyMat(0xfbbf24, 0xf59e0b, 1.2, 0.18, 0.75)
      );
      halo.rotation.x = Math.PI / 2;
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.15, 0),
        this.polyMat(0xfde047, 0xf59e0b, 1.1, 0.12, 0.65)
      );
      gem.position.y = 0.8;
      crownGroup.add(halo, gem);
      this.hqCrownMesh = crownGroup;

      g.add(base, upper, crownGroup);
    }

    this.hqGroup.add(g);
    this.updateStaticColliders();
  }

  private buildDealershipLandmark(): void {
    const g = new THREE.Group();
    g.position.set(20.6, 0.16, 21.6);
    g.rotation.y = -Math.PI * 0.75;

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 0.24, 5.8),
      this.texMat(getShowroomFloorTexture(4, 3), { roughness: 0.24, metalness: 0.18 })
    );
    slab.position.y = 0.12;
    slab.receiveShadow = true;

    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 4.2, 0.35),
      this.texMat(getGlassFacadeTexture('obsidian', 2, 1), { roughness: 0.28, metalness: 0.5 })
    );
    backWall.position.set(0, 2.1, -2.65);
    backWall.castShadow = true;

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.6,
    });
    const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.9, 5.4), glassMat);
    sideGlassL.position.set(-4.2, 2.0, 0);
    const sideGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.9, 5.4), glassMat);
    sideGlassR.position.set(4.2, 2.0, 0);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.42, 6.6), this.polyMat(0x0f172a));
    roof.position.set(0, 4.35, 0.2);
    roof.castShadow = true;

    const amberStrip = new THREE.Mesh(
      new THREE.BoxGeometry(9.55, 0.22, 6.75),
      this.polyMat(0xfbbf24, 0xf59e0b, 1.45, 0.2)
    );
    amberStrip.position.set(0, 4.42, 0.2);

    g.add(slab, backWall, sideGlassL, sideGlassR, roof, amberStrip);

    const showcaseCars: [number, CarDef][] = [
      [-2.18, CARS[2] ?? CARS[0]],
      [2.18, CARS[4] ?? CARS[CARS.length - 1]],
    ];

    for (const [px, carDef] of showcaseCars) {
      const turntable = new THREE.Group();
      turntable.position.set(px, 0.24, 0.2);

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(1.75, 1.9, 0.28, 16),
        this.polyMat(0x1e293b)
      );
      pedestal.position.y = 0.14;
      const pedGlow = new THREE.Mesh(
        new THREE.TorusGeometry(1.8, 0.06, 6, 20),
        this.polyMat(0xfbbf24, 0xf59e0b, 1.6)
      );
      pedGlow.rotation.x = Math.PI / 2;
      pedGlow.position.y = 0.28;

      const showcaseRig = this.buildCarMesh(carDef, false);
      showcaseRig.group.scale.setScalar(0.68);
      showcaseRig.group.position.y = 0.28;

      turntable.add(pedestal, pedGlow, showcaseRig.group);
      g.add(turntable);
      this.dealershipTurntables.push(turntable);
    }

    this.zoneGroup.add(g);
  }

  private buildClubZeroLandmark(): void {
    const g = new THREE.Group();
    g.position.set(21.0, 0.16, -21.8);
    g.rotation.y = -Math.PI * 0.25;

    const clubBody = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 5.4, 4.8),
      this.texMat(getGlassFacadeTexture('obsidian', 2, 1), { color: 0x1a1430, roughness: 0.45, metalness: 0.35 })
    );
    clubBody.position.set(0, 2.7, 0);
    clubBody.castShadow = true;
    clubBody.receiveShadow = true;

    const magentaMat = this.polyMat(0xe879f9, 0xd946ef, 1.65, 0.18);
    const cyanMat = this.polyMat(0x22d3ee, 0x06b6d4, 1.65, 0.18);
    this.clubNeonMats.push(magentaMat, cyanMat);

    const topNeon = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.24, 5.1), magentaMat);
    topNeon.position.set(0, 5.3, 0);
    const midNeon = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.18, 0.22), cyanMat);
    midNeon.position.set(0, 3.85, 2.44);
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.92, 0.3), magentaMat);
    signBox.position.set(0, 4.55, 2.48);

    const entrance = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 0.25), this.polyMat(0x1e1b4b, 0xc026d3, 0.75));
    entrance.position.set(0, 1.25, 2.38);

    // Illuminated VIP Dance Floor Patio
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 0.18, 5.2),
      this.texMat(getDanceFloorTexture(2, 2), { emissive: 0x3b0764, emissiveIntensity: 0.45, roughness: 0.25 })
    );
    patio.position.set(0, 0.09, 4.9);
    patio.receiveShadow = true;

    const patioBorder = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.12, 5.4), cyanMat);
    patioBorder.position.set(0, 0.06, 4.9);

    const djDesk = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.15, 0.92), this.polyMat(0x0f172a));
    djDesk.position.set(-2.3, 0.65, 3.4);
    const djEq = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.56, 0.12), magentaMat);
    djEq.position.set(-2.3, 0.72, 3.88);
    const djRig = this.createCharacterMesh(0x0f172a, 0x22d3ee, false, { sunglasses: true });
    djRig.group.position.set(-2.3, 0.18, 2.75);

    this.clubDiscoLight = new THREE.PointLight(0xe879f9, 3.6, 18);
    this.clubDiscoLight.position.set(0, 4.6, 4.9);

    // Sweeping Disco Cones + Skyward Club Lasers
    const spotConfigs: [number, number][] = [
      [-2.6, 0xe879f9],
      [0, 0x22d3ee],
      [2.6, 0xfbbf24],
    ];
    for (const [sx, color] of spotConfigs) {
      const pivot = new THREE.Group();
      pivot.position.set(sx, 5.25, 2.6);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(1.85, 6.4, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      cone.position.set(0, -3.2, 1.2);
      cone.rotation.x = -0.35;
      pivot.add(cone);
      g.add(pivot);
      this.clubSpotlights.push(pivot);
    }

    this.addClubLaserFan(g, 0, 5.35, 1.8, [0xe879f9, 0x22d3ee, 0xfbbf24]);

    const dancerConfigs: [number, number, number, number][] = [
      [-0.7, 5.0, 0xf43f5e, 0],
      [0.9, 5.6, 0x38bdf8, 1.4],
      [2.1, 4.5, 0xfbbf24, 2.7],
      [0.3, 3.9, 0xa855f7, 4.1],
    ];
    for (const [dx, dz, shirt, phase] of dancerConfigs) {
      const rig = this.createCharacterMesh(shirt, 0xf8fafc, false);
      rig.group.position.set(dx, 0.18, dz);
      rig.group.rotation.y = Math.PI + (phase - 2) * 0.3;
      g.add(rig.group);
      this.clubDancers.push({ rig, baseY: 0.18, phase });
    }

    g.add(clubBody, topNeon, midNeon, signBox, entrance, patio, patioBorder, djDesk, djEq, djRig.group, this.clubDiscoLight);
    this.zoneGroup.add(g);
  }

  private buildAirportLandmark(): void {
    const g = new THREE.Group();
    g.position.set(0, 0, -34);

    const tarmac = new THREE.Mesh(
      new THREE.BoxGeometry(20.5, 0.14, 12.8),
      this.texMat(getAsphaltTexture(3, 2), { color: 0xcbd5e1, roughness: 0.85 })
    );
    tarmac.position.set(0, 0.07, -2.5);
    tarmac.receiveShadow = true;
    g.add(tarmac);

    const padGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
    const hCircle = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.95, 28), padGlowMat);
    hCircle.rotation.x = -Math.PI / 2;
    hCircle.position.set(0, 0.16, 0);

    const hLeft = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.5), padGlowMat);
    hLeft.rotation.x = -Math.PI / 2;
    hLeft.position.set(-0.78, 0.17, 0);
    const hRight = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.5), padGlowMat);
    hRight.rotation.x = -Math.PI / 2;
    hRight.position.set(0.78, 0.17, 0);
    const hCross = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.42), padGlowMat);
    hCross.rotation.x = -Math.PI / 2;
    hCross.position.set(0, 0.17, 0);
    g.add(hCircle, hLeft, hRight, hCross);

    for (const [bx, bz] of [[-9.4, -8.2], [9.4, -8.2], [-9.4, 3.0], [9.4, 3.0]] as [number, number][]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.1, 6), this.polyMat(0x475569));
      pylon.position.set(bx, 0.6, bz);
      const bulbMat = this.polyMat(0xef4444, 0xef4444, 1.6);
      this.airportBeaconLights.push(bulbMat);
      const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), bulbMat);
      bulb.position.set(bx, 1.3, bz);
      g.add(pylon, bulb);
    }

    const towerBase = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 4.8, 2.5),
      this.texMat(getSidewalkTexture(1, 2), { roughness: 0.65 })
    );
    towerBase.position.set(-8.2, 2.4, -6.2);
    towerBase.castShadow = true;
    const towerGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.95, 1.55, 1.55, 8),
      this.polyMat(0x0ea5e9, 0x38bdf8, 0.6, 0.12, 0.65)
    );
    towerGlass.position.set(-8.2, 5.4, -6.2);
    const towerCap = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 0.25, 8), this.polyMat(0x1e293b));
    towerCap.position.set(-8.2, 6.25, -6.2);
    g.add(towerBase, towerGlass, towerCap);

    // Executive Private Jet
    const jet = new THREE.Group();
    jet.position.set(0.8, 1.15, -5.2);
    jet.rotation.y = Math.PI * 0.08;

    const jetWhite = this.polyMat(0xf8fafc, 0x000000, 0, 0.2, 0.42);
    const jetGold = this.polyMat(0xf59e0b, 0xf59e0b, 0.35, 0.25, 0.62);
    const jetBlue = this.polyMat(0x1d4ed8, 0x2563eb, 0.25, 0.22, 0.45);
    const jetDark = this.polyMat(0x0f172a, 0x38bdf8, 0.35, 0.1, 0.78);

    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.72, 7.6, 10), jetWhite);
    fuselage.rotation.z = Math.PI / 2;
    fuselage.castShadow = true;

    const noseCone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.3, 10), jetWhite);
    noseCone.rotation.z = -Math.PI / 2;
    noseCone.position.set(4.95, 0, 0);

    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.72, 2.2, 10), jetWhite);
    tailCone.rotation.z = Math.PI / 2;
    tailCone.position.set(-4.9, 0.12, 0);

    const cockpitVisor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 0.96), jetDark);
    cockpitVisor.position.set(3.8, 0.36, 0);

    const liveryStripe = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.14, 1.54), jetGold);
    liveryStripe.position.set(0.2, 0.05, 0);

    const mainWing = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 9.8), jetWhite);
    mainWing.position.set(0.1, -0.22, 0);
    mainWing.castShadow = true;

    for (const wz of [-4.9, 4.9]) {
      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.12), jetBlue);
      winglet.position.set(-0.2, 0.18, wz);
      jet.add(winglet);
    }

    for (const ez of [-1.15, 1.15]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 1.7, 8), jetBlue);
      eng.rotation.z = Math.PI / 2;
      eng.position.set(-2.8, 0.25, ez);
      jet.add(eng);
    }

    const vTail = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.18), jetBlue);
    vTail.position.set(-4.35, 1.35, 0);
    vTail.rotation.z = 0.28;
    const hTail = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 3.6), jetWhite);
    hTail.position.set(-4.7, 2.45, 0);

    for (const [gx, gz] of [[3.2, 0], [-0.4, -1.2], [-0.4, 1.2]] as [number, number][]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.95, 6), this.polyMat(0x475569));
      strut.position.set(gx, -0.68, gz);
      jet.add(strut);
    }

    jet.add(fuselage, noseCone, tailCone, cockpitVisor, liveryStripe, mainWing, vTail, hTail);
    g.add(jet);
    this.zoneGroup.add(g);
  }

  private rebuildDatacenterLandmark(stage: number): void {
    this.clearGroup(this.datacenterGroup);
    this.clearGroup(this.singularityGroup);
    this.serverLedMats = [];
    this.singularityBeamMesh = null;
    this.singularityOuterBeam = null;
    this.singularityRings = [];
    this.singularityCoreMesh = null;
    this.singularityShockwave = null;
    this.singularityLight = null;
    this.singularityParticles = null;

    const g = new THREE.Group();
    g.position.set(37.5, 0, 0);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(9.4, 0.22, 14.4),
      this.texMat(getCobblestoneTexture('shenzhen', 3, 4), { roughness: 0.72 })
    );
    pad.position.y = 0.11;
    pad.receiveShadow = true;
    g.add(pad);

    if (stage === 0) {
      const postMat = this.polyMat(0x64748b);
      const fenceMat = new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      });

      const posts: [number, number][] = [
        [-4.2, -6.5], [-4.2, 6.5], [4.2, -6.5], [4.2, 6.5],
        [0, -6.5], [0, 6.5], [4.2, 0],
      ];
      for (const [px, pz] of posts) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 6), postMat);
        post.position.set(px, 1.1, pz);
        g.add(post);
      }

      const fBack = new THREE.Mesh(new THREE.PlaneGeometry(13.0, 1.9), fenceMat);
      fBack.rotation.y = Math.PI / 2;
      fBack.position.set(4.2, 1.1, 0);
      const fNorth = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.9), fenceMat);
      fNorth.position.set(0, 1.1, -6.5);
      const fSouth = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.9), fenceMat);
      fSouth.position.set(0, 1.1, 6.5);

      const container = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 4.4), this.polyMat(0xf59e0b));
      container.position.set(1.2, 1.25, -2.5);
      container.castShadow = true;

      const holo = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.1, 0),
        new THREE.MeshBasicMaterial({ color: 0xa855f7, wireframe: true })
      );
      holo.position.set(-0.5, 2.2, 1.8);
      this.singularityCoreMesh = holo;

      g.add(fBack, fNorth, fSouth, container, holo);
    } else {
      const monolithCoords: [number, number, number][] = [
        [2.2, -4.4, 12.5],
        [2.2, 4.4, 12.5],
        [-1.8, -5.0, 9.8],
        [-1.8, 5.0, 9.8],
        [3.1, 0, 15.0],
      ];

      const monoMat = this.texMat(getGlassFacadeTexture('obsidian', 1, 2), {
        color: 0x1e293b,
        roughness: 0.25,
        metalness: 0.72,
      });

      for (let i = 0; i < monolithCoords.length; i++) {
        const [mx, mz, mh] = monolithCoords[i];
        const monolith = new THREE.Mesh(new THREE.BoxGeometry(2.6, mh, 2.8), monoMat);
        monolith.position.set(mx, mh / 2 + 0.2, mz);
        monolith.castShadow = true;
        monolith.receiveShadow = true;
        g.add(monolith);

        const ledColor = stage >= 2 ? (i % 2 === 0 ? 0xa855f7 : 0x22d3ee) : i % 2 === 0 ? 0x22d3ee : 0x34d399;
        const ledMat = this.polyMat(ledColor, ledColor, 1.45, 0.18);
        this.serverLedMats.push(ledMat);

        for (let stripY = 1.6; stripY < mh - 0.8; stripY += 1.8) {
          const led = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.24, 2.94), ledMat);
          led.position.set(mx, stripY, mz);
          g.add(led);
        }
      }

      const conduitMat = this.polyMat(0x22d3ee, 0x06b6d4, 1.3);
      const conduit1 = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.12, 0.4), conduitMat);
      conduit1.position.set(0, 0.26, 0);
      const conduit2 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 10.5), conduitMat);
      conduit2.position.set(-0.5, 0.26, 0);
      g.add(conduit1, conduit2);

      if (stage >= 2) {
        const sg = new THREE.Group();
        sg.position.set(36.8, 0, 0);

        const coreOrb = new THREE.Mesh(
          new THREE.OctahedronGeometry(1.75, 0),
          this.polyMat(0xfde047, 0xc084fc, 2.0, 0.1, 0.85)
        );
        coreOrb.position.y = 5.2;
        this.singularityCoreMesh = coreOrb;
        sg.add(coreOrb);

        const ringColors = [0x22d3ee, 0xa855f7, 0xfbbf24];
        for (let r = 0; r < 3; r++) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(2.5 + r * 0.72, 0.14, 8, 28),
            this.polyMat(ringColors[r], ringColors[r], 1.6, 0.15)
          );
          ring.position.y = 5.2;
          ring.rotation.set(r * 0.7, r * 0.9, r * 0.4);
          sg.add(ring);
          this.singularityRings.push(ring);
        }

        const innerBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.75, 1.45, 155, 12, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.74,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        innerBeam.position.y = 77;
        this.singularityBeamMesh = innerBeam;

        const outerBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(2.2, 3.6, 155, 12, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xa855f7,
            transparent: true,
            opacity: 0.3,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        outerBeam.position.y = 77;
        this.singularityOuterBeam = outerBeam;

        const shockwave = new THREE.Mesh(
          new THREE.SphereGeometry(1, 20, 14),
          new THREE.MeshBasicMaterial({
            color: 0xfde047,
            transparent: true,
            opacity: 0.36,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        shockwave.position.y = 5.2;
        shockwave.visible = false;
        this.singularityShockwave = shockwave;

        const pCount = 180;
        const pPos = new Float32Array(pCount * 3);
        for (let i = 0; i < pCount; i++) {
          const ang = Math.random() * Math.PI * 2;
          const rad = 1.2 + Math.random() * 4.5;
          pPos[i * 3] = Math.cos(ang) * rad;
          pPos[i * 3 + 1] = Math.random() * 55;
          pPos[i * 3 + 2] = Math.sin(ang) * rad;
        }
        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
        const pMat = new THREE.PointsMaterial({
          color: 0x38bdf8,
          size: 0.45,
          transparent: true,
          opacity: 0.88,
        });
        this.singularityParticles = new THREE.Points(pGeo, pMat);

        this.singularityLight = new THREE.PointLight(0xa855f7, 4.8, 38);
        this.singularityLight.position.set(0, 6.5, 0);

        sg.add(innerBeam, outerBeam, shockwave, this.singularityParticles, this.singularityLight);
        this.singularityGroup.add(sg);
      }
    }

    this.datacenterGroup.add(g);
    this.updateStaticColliders();
  }

  private updateStaticColliders(): void {
    if (this.currentZone !== 'city') return;
    this.colliders = [
      { minX: -24.8, maxX: -17.4, minZ: 19.6, maxZ: 24.8 },
      { minX: -24.8, maxX: -17.4, minZ: -24.8, maxZ: -19.6 },
      { minX: 16.8, maxX: 24.8, minZ: 19.4, maxZ: 24.8 },
      { minX: 18.2, maxX: 24.8, minZ: -24.8, maxZ: -19.8 },
      { minX: -5.2, maxX: 6.4, minZ: -41.2, maxZ: -37.2 },
      { minX: 33.8, maxX: 42.2, minZ: -7.0, maxZ: 7.0 },
      ...this.districtColliders,
    ];
  }

  private resolveCollisions(pos: THREE.Vector3, radius: number): boolean {
    let hit = false;
    for (const box of this.colliders) {
      const closestX = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(pos.x - box.minX);
          const penRight = Math.abs(box.maxX - pos.x);
          const penTop = Math.abs(pos.z - box.minZ);
          const penBottom = Math.abs(box.maxZ - pos.z);
          const m = Math.min(penLeft, penRight, penTop, penBottom);
          if (m === penLeft) pos.x = box.minX - radius;
          else if (m === penRight) pos.x = box.maxX + radius;
          else if (m === penTop) pos.z = box.minZ - radius;
          else pos.z = box.maxZ + radius;
        }
      }
    }
    return hit;
  }

  // ==================== AMBIENT NPC TRAFFIC CARS ====================

  private spawnTrafficCars(): void {
    const trafficPalette = [0xfacc15, 0xef4444, 0x3b82f6, 0x10b981, 0xf8fafc, 0xf97316];
    const styles: CarDef['style'][] = ['sedan', 'beater', 'sports', 'sedan', 'cyber', 'sedan'];

    for (let i = 0; i < 6; i++) {
      const isOuter = i % 2 === 0;
      const fakeDef: CarDef = {
        ...CARS[1],
        id: `traffic_${i}`,
        style: styles[i],
        bodyColor: trafficPalette[i],
        accentColor: 0x1e293b,
      };
      const rig = this.buildCarMesh(fakeDef, false);
      rig.group.scale.setScalar(0.92);
      this.zoneGroup.add(rig.group);

      this.trafficCars.push({
        group: rig.group,
        wheels: rig.wheels,
        laneRadius: isOuter ? 29.6 : 26.4,
        direction: isOuter ? 1 : -1,
        progress: i / 6,
        speed: 0.036 + (i % 3) * 0.008,
      });
    }

    // Anel externo (±48): 4 carros extras, mão dupla. Velocidade angular menor para manter
    // a velocidade linear parecida com a do anel interno (perímetro ~1.7x maior).
    const outerPalette = [0x0ea5e9, 0xf8fafc, 0xdc2626, 0x111827];
    const outerStyles: CarDef['style'][] = ['sedan', 'sports', 'sedan', 'cyber'];
    for (let i = 0; i < 4; i++) {
      const isOuterLane = i % 2 === 0;
      const rig = this.buildCarMesh(
        { ...CARS[1], id: `traffic_outer_${i}`, style: outerStyles[i], bodyColor: outerPalette[i], accentColor: 0x1e293b },
        false
      );
      rig.group.scale.setScalar(0.92);
      this.zoneGroup.add(rig.group);
      this.trafficCars.push({
        group: rig.group,
        wheels: rig.wheels,
        laneRadius: isOuterLane ? CITY_OUTER_RING + 1.6 : CITY_OUTER_RING - 1.6,
        direction: isOuterLane ? 1 : -1,
        progress: i / 4 + 0.1,
        speed: 0.022 + (i % 2) * 0.005,
      });
    }
  }

  private sampleSquareLoop(progress: number, r: number, outPos: THREE.Vector3): number {
    const p = ((progress % 1) + 1) % 1;
    const seg = p * 4;
    if (seg < 1) {
      outPos.set(THREE.MathUtils.lerp(-r, r, seg), 0, -r);
      return Math.PI * 0.5;
    } else if (seg < 2) {
      outPos.set(r, 0, THREE.MathUtils.lerp(-r, r, seg - 1));
      return 0;
    } else if (seg < 3) {
      outPos.set(THREE.MathUtils.lerp(r, -r, seg - 2), 0, r);
      return -Math.PI * 0.5;
    } else {
      outPos.set(-r, 0, THREE.MathUtils.lerp(r, -r, seg - 3));
      return Math.PI;
    }
  }

  // ==================== 2. TRANCOSO, BAHIA (NEW LUXURY HUB!) ====================

  private buildTrancoso(state: GameState): void {
    this.playerBounds = 17.5;
    this.worldRadius = 21;

    this.scene.background = new THREE.Color(SKY_PRESETS.trancoso.horizonColor);

    // 1. Elevated Green Quadrado Bluff + Golden Beach Below North Cliff
    const bluffGrass = new THREE.Mesh(
      new THREE.BoxGeometry(58, 1.4, 34),
      this.texMat(getGrassTexture(9, 6, 'tropical'), { roughness: 0.88 })
    );
    bluffGrass.position.set(0, -0.7, 1.5);
    bluffGrass.receiveShadow = true;
    this.zoneGroup.add(bluffGrass);

    // Warm Bahia cliff edge drop facing the beach (-Z)
    const cliffFace = new THREE.Mesh(
      new THREE.BoxGeometry(62, 3.6, 3.5),
      this.texMat(getStuccoWallTexture('#b45309', 8, 1), { roughness: 0.92 })
    );
    cliffFace.position.set(0, -2.0, -16.8);
    this.zoneGroup.add(cliffFace);

    // Colonial cobblestone walkway framing the Quadrado lawn
    const cobbleMat = this.texMat(getCobblestoneTexture('colonial', 6, 6), { roughness: 0.86 });
    const pathNorth = new THREE.Mesh(new THREE.BoxGeometry(30, 0.14, 3.6), cobbleMat);
    pathNorth.position.set(0, 0.05, -12.6);
    pathNorth.receiveShadow = true;
    const pathWest = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 28), cobbleMat);
    pathWest.position.set(-13.2, 0.05, 0.5);
    pathWest.receiveShadow = true;
    const pathEast = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 28), cobbleMat);
    pathEast.position.set(13.2, 0.05, 0.5);
    pathEast.receiveShadow = true;
    this.zoneGroup.add(pathNorth, pathWest, pathEast);

    // 2. Golden Beach Sand Strip + Shimmering Animated Turquoise Sea!
    const beachSand = new THREE.Mesh(
      new THREE.BoxGeometry(110, 0.8, 16),
      this.texMat(getBeachSandTexture(12, 3), { roughness: 0.9 })
    );
    beachSand.position.set(0, -2.6, -24.5);
    beachSand.receiveShadow = true;
    this.zoneGroup.add(beachSand);

    this.addAnimatedOcean({
      x: 0,
      y: -2.45,
      z: -56,
      width: 150,
      depth: 62,
      palette: 'turquoise',
      repeatX: 12,
      repeatY: 7,
      amp: 0.24,
      speed: 1.85,
      shoreFoamZ: -29.8,
    });

    // 3. Iconic White Church (Igreja de São João Batista) at North Cliff Edge!
    const church = new THREE.Group();
    church.position.set(0, 0, -15.4);
    const whiteStucco = this.texMat(getStuccoWallTexture('#fcfbfa', 2, 2), { roughness: 0.55 });
    const clayRoof = this.texMat(getRoofTileTexture('#c2410c', 3, 2), { roughness: 0.78 });
    const churchWood = this.polyMat(0x5c3a21);
    const goldCrossMat = this.polyMat(0xfbbf24, 0xf59e0b, 0.5, 0.25, 0.8);

    const nave = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.8, 7.2), whiteStucco);
    nave.position.set(0, 2.4, 0);
    nave.castShadow = true;
    nave.receiveShadow = true;

    // Iconic curved colonial pediment facade
    const pediment = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.1, 0.45, 8, 1, false, 0, Math.PI), whiteStucco);
    pediment.rotation.x = Math.PI / 2;
    pediment.position.set(0, 4.9, 3.45);
    pediment.castShadow = true;

    // Pitched terracotta clay roof
    const pitchedRoof = new THREE.Mesh(new THREE.ConeGeometry(5.3, 2.3, 4), clayRoof);
    pitchedRoof.rotation.y = Math.PI / 4;
    pitchedRoof.scale.set(1.0, 1, 1.12);
    pitchedRoof.position.set(0, 5.9, -0.2);
    pitchedRoof.castShadow = true;

    // Arched dark wooden church door & blue shuttered windows
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.55, 0.2), churchWood);
    door.position.set(0, 1.28, 3.58);
    const blueTrim = this.polyMat(0x0284c7);
    for (const wx of [-1.8, 1.8]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.25, 0.18), blueTrim);
      win.position.set(wx, 2.8, 3.58);
      church.add(win);
    }

    // Side Bell Tower + Golden Cross
    const bellTower = new THREE.Mesh(new THREE.BoxGeometry(1.7, 6.8, 1.7), whiteStucco);
    bellTower.position.set(3.55, 3.4, 2.2);
    bellTower.castShadow = true;
    const bellCap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.4, 4), whiteStucco);
    bellCap.rotation.y = Math.PI / 4;
    bellCap.position.set(3.55, 7.5, 2.2);

    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), goldCrossMat);
    crossV.position.set(0, 7.2, 3.45);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.14), goldCrossMat);
    crossH.position.set(0, 7.42, 3.45);

    const churchSteps = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 1.4), cobbleMat);
    churchSteps.position.set(0, 0.14, 4.15);

    church.add(nave, pediment, pitchedRoof, door, bellTower, bellCap, crossV, crossH, churchSteps);
    this.zoneGroup.add(church);

    // 4. Colorful Colonial Houses framing both West and East sides of the Quadrado!
    const houseColors: Array<{ wall: string; trim: number }> = [
      { wall: '#f97316', trim: 0xfef3c7 }, // Terracotta orange
      { wall: '#2563eb', trim: 0xffffff }, // Cobalt blue
      { wall: '#eab308', trim: 0x1e3a8a }, // Bahian ochre
      { wall: '#ec4899', trim: 0xffffff }, // Bougainvillea pink
      { wall: '#14b8a6', trim: 0xfef9c3 }, // Seafoam turquoise
      { wall: '#ef4444', trim: 0xffffff }, // Colonial coral red
      { wall: '#84cc16', trim: 0xf8fafc }, // Tropical lime
      { wall: '#f59e0b', trim: 0x0f172a }, // Golden mango
    ];

    const addColonialHouse = (hx: number, hz: number, rotY: number, idx: number): void => {
      const cfg = houseColors[idx % houseColors.length];
      const hg = new THREE.Group();
      hg.position.set(hx, 0, hz);
      hg.rotation.y = rotY;

      const body = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 3.2, 4.2),
        this.texMat(getStuccoWallTexture(cfg.wall, 2, 1), { roughness: 0.72 })
      );
      body.position.y = 1.6;
      body.castShadow = true;
      body.receiveShadow = true;

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1.75, 4), clayRoof);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.08, 1, 0.9);
      roof.position.y = 4.05;
      roof.castShadow = true;

      const trimMat = this.polyMat(cfg.trim);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.0, 0.14), trimMat);
      door.position.set(0, 1.0, 2.12);
      for (const wx of [-1.5, 1.5]) {
        const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.14), trimMat);
        winFrame.position.set(wx, 1.75, 2.12);
        const winGlow = new THREE.Mesh(
          new THREE.BoxGeometry(0.66, 0.85, 0.16),
          this.polyMat(0xfef3c7, 0xfbbf24, 0.55)
        );
        winGlow.position.set(wx, 1.75, 2.13);
        hg.add(winFrame, winGlow);
      }

      // Warm rustic hanging porch lantern
      const porchLight = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        this.polyMat(0xfef08a, 0xf59e0b, 1.4)
      );
      porchLight.position.set(0, 2.55, 2.38);

      hg.add(body, roof, door, porchLight);
      this.zoneGroup.add(hg);
    };

    const rowZ = [-9.2, -3.0, 3.2, 9.4];
    rowZ.forEach((rz, i) => {
      addColonialHouse(-17.8, rz, Math.PI / 2, i);
      addColonialHouse(17.8, rz, -Math.PI / 2, i + 4);
    });

    // 5. Wooden Luxury Beach Club Cabanas overlooking the cliff & golden beach!
    const deckWood = this.texMat(getWoodPlankTexture('deck', 2, 2), { roughness: 0.68 });
    const linenMat = this.polyMat(0xfefce8, 0x000000, 0, 0.88);
    const cushionMat = this.polyMat(0x38bdf8, 0x000000, 0, 0.78);

    const addBeachCabana = (cx: number, cy: number, cz: number, rotY: number): void => {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      cg.rotation.y = rotY;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 3.8), deckWood);
      deck.position.y = 0.12;
      deck.receiveShadow = true;

      for (const [px, pz] of [[-1.9, -1.6], [1.9, -1.6], [-1.9, 1.6], [1.9, 1.6]] as [number, number][]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.8, 6), deckWood);
        post.position.set(px, 1.5, pz);
        post.castShadow = true;
        cg.add(post);
      }

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 4.0), linenMat);
      canopy.position.y = 2.94;
      canopy.castShadow = true;

      // Flowing side linen drapes
      for (const sx of [-2.05, 2.05]) {
        const drape = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.55), linenMat);
        drape.position.set(sx, 1.8, -1.4);
        cg.add(drape);
      }

      // Luxury cushioned daybed
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 1.85), cushionMat);
      bed.position.set(0, 0.42, 0);
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.45), linenMat);
      pillow.position.set(0, 0.65, 0.65);

      cg.add(deck, canopy, bed, pillow);
      this.zoneGroup.add(cg);
    };

    // Cliff-edge sunset VIP cabanas flanking the white church + beach cabanas below
    addBeachCabana(-9.4, 0, -14.2, 0.15);
    addBeachCabana(9.4, 0, -14.2, -0.15);
    addBeachCabana(-11.5, -2.2, -23.5, 0.1);
    addBeachCabana(11.5, -2.2, -23.5, -0.1);

    // 6. Swaying Coconut Palm Trees!
    const palmSpots: [number, number, number, number][] = [
      [-11.5, -10.5, 5.8, 0.4],
      [11.5, -10.5, 6.2, 2.5],
      [-12.2, 12.2, 5.4, -0.6],
      [12.2, 12.2, 5.7, 3.6],
      [-6.5, -15.2, 6.4, 1.1],
      [6.5, -15.2, 6.0, 2.0],
      [-17.0, -21.5, 7.2, 0.6],
      [17.0, -21.5, 7.0, 2.8],
      [-3.5, 14.5, 5.5, 4.2],
      [4.5, 14.8, 5.9, 5.1],
    ];
    for (const [px, pz, ph, dir] of palmSpots) {
      this.addCoconutPalm(px, pz, ph, 0.22, dir);
    }

    // Perimeter colliders keeping Quadrado open & preventing walking off cliff into sea
    this.colliders = [
      { minX: -4.2, maxX: 4.8, minZ: -20, maxZ: -11.8 }, // White church
      { minX: -24, maxX: -14.8, minZ: -16, maxZ: 16 },   // West colonial houses
      { minX: 14.8, maxX: 24, minZ: -16, maxZ: 16 },     // East colonial houses
      { minX: -24, maxX: 24, minZ: -26, maxZ: -15.5 },   // North cliff edge
    ];

    this.spawnZoneNPCs('trancoso', state);
    this.spawnRivals('trancoso');
  }

  // ==================== 3. FLORIANÓPOLIS • JURERÊ INTERNACIONAL (NEW LUXURY HUB!) ====================

  private buildFlorianopolis(state: GameState): void {
    this.playerBounds = 22.5;
    this.worldRadius = 23;

    this.scene.background = new THREE.Color(SKY_PRESETS.florianopolis.horizonColor);

    // 1. Sunny Coastal Boardwalk & Beachfront Promenade
    const promenade = new THREE.Mesh(
      new THREE.BoxGeometry(58, 0.9, 26),
      this.texMat(getSidewalkTexture(9, 4), { color: 0xf8fafc, roughness: 0.65 })
    );
    promenade.position.set(0, -0.45, 11.5);
    promenade.receiveShadow = true;
    this.zoneGroup.add(promenade);

    // Wide Teak Coastal Boardwalk Strip
    const teakMat = this.texMat(getWoodPlankTexture('teak', 12, 2), { roughness: 0.62 });
    const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(50, 0.16, 6.2), teakMat);
    boardwalk.position.set(0, 0.08, 1.5);
    boardwalk.receiveShadow = true;
    this.zoneGroup.add(boardwalk);

    // 2. Golden Jurerê Beach Sand extending gently to water
    const beach = new THREE.Mesh(
      new THREE.BoxGeometry(96, 0.7, 17),
      this.texMat(getBeachSandTexture(12, 3), { roughness: 0.88 })
    );
    beach.position.set(0, -0.35, -7.8);
    beach.receiveShadow = true;
    this.zoneGroup.add(beach);

    // 3. Shimmering Animated Turquoise Sea!
    this.addAnimatedOcean({
      x: 0,
      y: -0.32,
      z: -48,
      width: 160,
      depth: 74,
      palette: 'turquoise',
      repeatX: 14,
      repeatY: 8,
      amp: 0.25,
      speed: 1.75,
      shoreFoamZ: -13.6,
    });

    // 4. Walkable Wooden Pier Extending Out Over the Turquoise Waves!
    const pierDeck = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.22, 16.5),
      this.texMat(getWoodPlankTexture('teak', 2, 6), { roughness: 0.6 })
    );
    pierDeck.position.set(0, 0.18, -16.8);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    this.zoneGroup.add(pierDeck);

    // Pier timber pilings & warm marina rope bollards
    const pilingMat = this.polyMat(0x5c3a21);
    const lanternMat = this.polyMat(0xfef08a, 0xfbbf24, 1.55);
    for (let pz = -10.5; pz >= -24.5; pz -= 3.5) {
      for (const px of [-2.05, 2.05]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.6, 7), pilingMat);
        piling.position.set(px, -0.45, pz);
        piling.castShadow = true;
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), lanternMat);
        lamp.position.set(px, 0.96, pz);
        this.zoneGroup.add(piling, lamp);
      }
    }

    // Pier-end VIP Deck Expansion
    const pierHead = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.24, 4.6),
      this.texMat(getWoodPlankTexture('teak', 3, 2), { roughness: 0.6 })
    );
    pierHead.position.set(0, 0.19, -24.2);
    pierHead.receiveShadow = true;
    this.zoneGroup.add(pierHead);

    // 5. TWO Stylized Multi-Deck Luxury Superyachts Bobbing on the Waves!
    const yacht1 = this.buildSuperyachtMesh(1.12, false);
    yacht1.position.set(-14.5, -0.35, -28.5);
    yacht1.rotation.y = 0.28;
    this.zoneGroup.add(yacht1);
    this.bobbingBoats.push({ group: yacht1, baseY: -0.35, phase: 0, amp: 0.22 });

    const yacht2 = this.buildSuperyachtMesh(1.26, false);
    yacht2.position.set(15.5, -0.35, -33.5);
    yacht2.rotation.y = Math.PI - 0.34;
    this.zoneGroup.add(yacht2);
    this.bobbingBoats.push({ group: yacht2, baseY: -0.35, phase: 2.3, amp: 0.26 });

    // 6. Sleek White Glass Beachfront Mansions + Infinity Pool!
    const whiteWall = this.texMat(getStuccoWallTexture('#f8fafc', 2, 1), { roughness: 0.34 });
    const glassWall = this.texMat(getGlassFacadeTexture('luxury', 2, 1), {
      emissive: 0x38bdf8,
      emissiveIntensity: 0.2,
      roughness: 0.1,
      metalness: 0.65,
    });
    const louverMat = this.texMat(getWoodPlankTexture('teak', 2, 2), { roughness: 0.55 });

    const addBeachMansion = (mx: number, mz: number, rotY: number): void => {
      const mg = new THREE.Group();
      mg.position.set(mx, 0, mz);
      mg.rotation.y = rotY;

      const lower = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.8, 6.2), whiteWall);
      lower.position.set(0, 1.9, 0);
      lower.castShadow = true;
      lower.receiveShadow = true;

      const upper = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.2, 5.4), whiteWall);
      upper.position.set(0.8, 5.4, 0.4);
      upper.castShadow = true;

      const frontGlass1 = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.9, 0.18), glassWall);
      frontGlass1.position.set(0, 1.9, 3.12);
      const frontGlass2 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.4, 0.18), glassWall);
      frontGlass2.position.set(0.8, 5.4, 3.12);

      const woodAccent = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.8, 0.24), louverMat);
      woodAccent.position.set(-4.1, 3.4, 3.14);

      const roofCanopy = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.28, 6.2), this.polyMat(0xe2e8f0));
      roofCanopy.position.set(0.8, 7.12, 0.4);
      roofCanopy.castShadow = true;

      mg.add(lower, upper, frontGlass1, frontGlass2, woodAccent, roofCanopy);
      this.zoneGroup.add(mg);
    };

    addBeachMansion(-18.5, 9.5, Math.PI * 0.62);
    addBeachMansion(18.5, 9.5, -Math.PI * 0.62);
    addBeachMansion(-10.5, 16.5, Math.PI);
    addBeachMansion(10.5, 16.5, Math.PI);

    // Sleek Beachfront Infinity Pool Terrace (West of boardwalk)
    const poolRim = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.34, 4.8), whiteWall);
    poolRim.position.set(-12.5, 0.17, 1.6);
    poolRim.receiveShadow = true;
    const infPoolWater = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 0.16, 3.8),
      this.texMat(getWaterTexture('pool', 3, 2), {
        emissive: 0x22d3ee,
        emissiveIntensity: 0.55,
        roughness: 0.1,
        metalness: 0.25,
      })
    );
    infPoolWater.position.set(-12.5, 0.32, 1.6);
    this.zoneGroup.add(poolRim, infPoolWater);

    // 7. Beach Umbrellas, Sun Loungers & Swaying Palms
    const umbrellaColors = [0x0ea5e9, 0xf97316, 0xfacc15, 0xec4899, 0x10b981];
    const umbrellaCoords: [number, number][] = [
      [-11.5, -7.2], [-6.8, -8.5], [6.8, -8.5], [11.5, -7.2], [15.5, -6.2],
    ];
    umbrellaCoords.forEach(([ux, uz], idx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.5, 6), this.polyMat(0xe2e8f0));
      pole.position.set(ux, 1.25, uz);
      const top = new THREE.Mesh(
        new THREE.ConeGeometry(1.55, 0.65, 8),
        this.polyMat(umbrellaColors[idx % umbrellaColors.length])
      );
      top.position.set(ux, 2.5, uz);
      top.castShadow = true;
      const lounger = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 1.95), this.polyMat(0xf8fafc));
      lounger.position.set(ux + 0.9, 0.14, uz + 0.3);
      lounger.rotation.y = 0.2;
      this.zoneGroup.add(pole, top, lounger);
    });

    for (const [px, pz, ph, dir] of [
      [-16.5, -2.2, 5.8, 0.5],
      [16.5, -2.2, 6.2, 2.6],
      [-7.2, 4.8, 5.4, 1.2],
      [7.2, 4.8, 5.6, 4.4],
      [-15.5, 14.5, 6.0, 0.1],
      [15.5, 14.5, 5.8, 3.1],
    ] as [number, number, number, number][]) {
      this.addCoconutPalm(px, pz, ph, 0.18, dir);
    }

    // Colliders: Keep beach + boardwalk + walkable wooden pier open, block walking into deep sea flanking pier!
    this.colliders = [
      { minX: -28, maxX: -2.4, minZ: -30, maxZ: -12.6 }, // West ocean boundary
      { minX: 2.4, maxX: 28, minZ: -30, maxZ: -12.6 },   // East ocean boundary
      { minX: -6, maxX: 6, minZ: -30, maxZ: -25.8 },     // End of pier
      { minX: -26, maxX: -14.2, minZ: 5.5, maxZ: 18 },   // West mansions
      { minX: 14.2, maxX: 26, minZ: 5.5, maxZ: 18 },     // East mansions
      { minX: -16, maxX: 16, minZ: 13.4, maxZ: 24 },     // South mansions
    ];

    this.spawnZoneNPCs('florianopolis', state);
    this.spawnRivals('florianopolis');
  }

  // ==================== 4. IBIZA & MAIORCA, ESPANHA (NEW SUNSET LUXURY HUB!) ====================

  private buildIbiza(state: GameState): void {
    this.playerBounds = 17.5;
    this.worldRadius = 21;

    this.scene.background = new THREE.Color(SKY_PRESETS.ibiza.horizonColor);

    // 1. Balearic Limestone Cliff Terrace & Travertine Sunset Plaza
    const cliffBase = new THREE.Mesh(
      new THREE.BoxGeometry(56, 2.2, 32),
      this.texMat(getCobblestoneTexture('travertine', 8, 5), { roughness: 0.74 })
    );
    cliffBase.position.set(0, -1.1, 1.5);
    cliffBase.receiveShadow = true;
    this.zoneGroup.add(cliffBase);

    const cliffDrop = new THREE.Mesh(
      new THREE.BoxGeometry(66, 4.4, 4.5),
      this.texMat(getStuccoWallTexture('#b59a7b', 8, 2), { roughness: 0.9 })
    );
    cliffDrop.position.set(0, -3.2, -16.2);
    this.zoneGroup.add(cliffDrop);

    // 2. Shimmering Golden-Magenta Sunset Mediterranean Cove!
    this.addAnimatedOcean({
      x: 0,
      y: -3.2,
      z: -54,
      width: 165,
      depth: 72,
      palette: 'sunset',
      repeatX: 13,
      repeatY: 8,
      amp: 0.28,
      speed: 1.55,
      shoreFoamZ: -19.8,
    });

    // 3. Terraced White Balearic Cliff Villas Stepping Up West & East Flanks!
    const balearicWhite = this.texMat(getStuccoWallTexture('#fffcf8', 2, 2), { roughness: 0.45 });
    const warmWindowMat = this.polyMat(0xfef08a, 0xf59e0b, 1.25, 0.2);
    const poolSunsetMat = this.texMat(getWaterTexture('pool', 2, 2), {
      color: 0xf0abfc,
      emissive: 0xc026d3,
      emissiveIntensity: 0.42,
      roughness: 0.12,
    });

    const addCliffVillaTier = (vx: number, vy: number, vz: number, w: number, h: number, d: number, rotY: number): void => {
      const vg = new THREE.Group();
      vg.position.set(vx, vy, vz);
      vg.rotation.y = rotY;

      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(w + 1.4, vy + 1.4, d + 1.4),
        this.texMat(getStuccoWallTexture('#d6c7b2', 3, 2), { roughness: 0.85 })
      );
      plinth.position.y = -(vy + 1.4) * 0.5;
      vg.add(plinth);

      const villa = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), balearicWhite);
      villa.position.y = h * 0.5;
      villa.castShadow = true;
      villa.receiveShadow = true;

      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, h * 0.46, 0.18), warmWindowMat);
      win.position.set(0, h * 0.52, d * 0.5 + 0.05);

      const terracePool = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.14, 1.6), poolSunsetMat);
      terracePool.position.set(0, 0.08, d * 0.5 + 1.25);

      vg.add(villa, win, terracePool);
      this.zoneGroup.add(vg);
    };

    // West terraced cliff villas
    addCliffVillaTier(-17.8, 0.8, -5.5, 6.4, 3.4, 5.0, Math.PI * 0.42);
    addCliffVillaTier(-22.5, 4.2, -10.5, 7.2, 4.0, 5.2, Math.PI * 0.35);
    addCliffVillaTier(-18.2, 0.6, 5.5, 6.2, 3.2, 4.8, Math.PI * 0.52);

    // East terraced cliff villas
    addCliffVillaTier(17.8, 0.8, -5.5, 6.4, 3.4, 5.0, -Math.PI * 0.42);
    addCliffVillaTier(22.5, 4.2, -10.5, 7.2, 4.0, 5.2, -Math.PI * 0.35);
    addCliffVillaTier(18.2, 0.6, 5.5, 6.2, 3.2, 4.8, -Math.PI * 0.52);

    // 4. Luxury Sunset DJ Beach Club Overlooking the Bay!
    const clubG = new THREE.Group();
    clubG.position.set(0, 0, -12.6);

    const clubDeck = new THREE.Mesh(
      new THREE.BoxGeometry(15.5, 0.24, 6.2),
      this.texMat(getWoodPlankTexture('deck', 5, 2), { roughness: 0.58 })
    );
    clubDeck.position.y = 0.12;
    clubDeck.receiveShadow = true;

    const dancePad = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 0.06, 4.2),
      this.texMat(getDanceFloorTexture(3, 2), { emissive: 0x9333ea, emissiveIntensity: 0.55, roughness: 0.25 })
    );
    dancePad.position.set(0, 0.26, 0.6);

    const purpleGlow = this.polyMat(0xc084fc, 0xa855f7, 1.85, 0.18);
    const amberGlow = this.polyMat(0xfbbf24, 0xf59e0b, 1.85, 0.18);
    this.clubNeonMats.push(purpleGlow, amberGlow);

    // Glowing Purple & Amber DJ Booth
    const djStand = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.35, 1.25), this.polyMat(0x130d24));
    djStand.position.set(0, 0.85, -1.55);
    djStand.castShadow = true;

    const djTopRim = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 1.4), amberGlow);
    djTopRim.position.set(0, 1.54, -1.55);
    const djFrontLed = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.72, 0.12), purpleGlow);
    djFrontLed.position.set(0, 0.88, -0.9);

    // Glowing turntables on DJ deck
    for (const tx of [-0.75, 0.75]) {
      const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.08, 12), amberGlow);
      platter.position.set(tx, 1.64, -1.55);
      clubG.add(platter);
    }

    // Pergola Truss Arch + Sweeping Sunset Club Lasers!
    for (const px of [-4.4, 4.4]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 4.6, 0.26), this.polyMat(0x1e1b4b));
      col.position.set(px, 2.4, -1.8);
      clubG.add(col);
    }
    const topTruss = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.26, 0.36), amberGlow);
    topTruss.position.set(0, 4.7, -1.8);
    clubG.add(topTruss);

    this.addClubLaserFan(clubG, 0, 4.75, -1.8, [0xe879f9, 0xfbbf24, 0x38bdf8, 0xf43f5e]);

    const djRig = this.createCharacterMesh(0x1e1b4b, 0xfbbf24, false, { sunglasses: true });
    djRig.group.position.set(0, 0.24, -2.35);
    clubG.add(djRig.group);

    // Sunset VIP Dancers grooving to the DJ set
    const ibizaDancers: [number, number, number, number][] = [
      [-2.8, 0.7, 0xf472b6, 0.3],
      [-1.1, 1.3, 0xfef08a, 1.8],
      [1.3, 1.2, 0x38bdf8, 3.1],
      [2.9, 0.6, 0xc084fc, 4.6],
    ];
    for (const [dx, dz, shirt, phase] of ibizaDancers) {
      const rig = this.createCharacterMesh(shirt, 0xfef08a, false, { sunglasses: true });
      rig.group.position.set(dx, 0.28, dz);
      rig.group.rotation.y = Math.PI;
      clubG.add(rig.group);
      this.clubDancers.push({ rig, baseY: 0.28, phase });
    }

    this.clubDiscoLight = new THREE.PointLight(0xe879f9, 4.2, 24);
    this.clubDiscoLight.position.set(0, 4.2, 0.5);

    clubG.add(clubDeck, dancePad, djStand, djTopRim, djFrontLed, this.clubDiscoLight);
    this.zoneGroup.add(clubG);

    // 5. HUGE Illuminated Mega-Superyacht Anchored Offshore in the Sunset Bay!
    const megaYacht = this.buildSuperyachtMesh(1.75, true);
    megaYacht.position.set(5.5, -3.2, -39.5);
    megaYacht.rotation.y = -0.22;
    this.zoneGroup.add(megaYacht);
    this.bobbingBoats.push({ group: megaYacht, baseY: -3.2, phase: 0.8, amp: 0.3 });

    // 6. Swaying Mediterranean Palms
    for (const [px, pz, ph, dir] of [
      [-12.5, -11.5, 5.8, 0.4],
      [12.5, -11.5, 6.2, 2.7],
      [-13.0, 10.5, 5.6, 1.0],
      [13.0, 10.5, 5.9, 4.2],
      [-9.5, -14.8, 6.4, 0.2],
      [9.5, -14.8, 6.1, 2.9],
    ] as [number, number, number, number][]) {
      this.addCoconutPalm(px, pz, ph, 0.2, dir);
    }

    this.colliders = [
      { minX: -24, maxX: 24, minZ: -24, maxZ: -14.2 }, // Cliff edge & DJ back
      { minX: -26, maxX: -14.2, minZ: -16, maxZ: 16 }, // West villas
      { minX: 14.2, maxX: 26, minZ: -16, maxZ: 16 },   // East villas
    ];

    this.spawnZoneNPCs('ibiza', state);
    this.spawnRivals('ibiza');
  }

  // ==================== 5. MOSCOU, RÚSSIA (NEW DRAMATIC TWILIGHT HUB!) ====================

  private buildRussia(state: GameState): void {
    this.playerBounds = 17.5;
    this.worldRadius = 21;

    this.scene.background = new THREE.Color(SKY_PRESETS.russia.midColor);

    // 1. Snow-Dusted Red Square Granite Cobblestone Plaza
    const snowSurround = new THREE.Mesh(
      new THREE.CylinderGeometry(42, 44, 1.0, 16),
      this.texMat(getSnowTexture(10, 10), { roughness: 0.85 })
    );
    snowSurround.position.y = -0.5;
    snowSurround.receiveShadow = true;
    this.zoneGroup.add(snowSurround);

    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.16, 32),
      this.texMat(getCobblestoneTexture('moscow', 9, 9), { roughness: 0.72, metalness: 0.12 })
    );
    plaza.position.set(0, 0.05, 0);
    plaza.receiveShadow = true;
    this.zoneGroup.add(plaza);

    // Subtle snow drift banks along plaza borders
    const snowMat = this.texMat(getSnowTexture(3, 1), { roughness: 0.88 });
    for (const sx of [-16.2, 16.2]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 28), snowMat);
      bank.position.set(sx, 0.2, 0);
      this.zoneGroup.add(bank);
    }

    // 2. Red-Brick Kremlin Wall & Ruby Star Spasskaya-Style Parapet
    const kremlinBrick = this.texMat(getBrickTexture('kremlin', 8, 2), { roughness: 0.8 });
    const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(16, 4.2, 1.4), kremlinBrick);
    wallLeft.position.set(-14.5, 2.1, -16.5);
    wallLeft.castShadow = true;
    const wallRight = new THREE.Mesh(new THREE.BoxGeometry(16, 4.2, 1.4), kremlinBrick);
    wallRight.position.set(14.5, 2.1, -16.5);
    wallRight.castShadow = true;
    this.zoneGroup.add(wallLeft, wallRight);

    // Swallowtail battlements with snow caps
    for (let bx = -21; bx <= 21; bx += 2.2) {
      if (Math.abs(bx) < 6.8) continue;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.45), kremlinBrick);
      merlon.position.set(bx, 4.6, -16.5);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 1.5), snowMat);
      cap.position.set(bx, 5.1, -16.5);
      this.zoneGroup.add(merlon, cap);
    }

    // 3. Stylized Red-Square-Inspired Colorful & Gold Onion-Dome Cathedral!
    const cathedral = new THREE.Group();
    cathedral.position.set(0, 0, -18.2);

    const cathBase = new THREE.Mesh(new THREE.BoxGeometry(12.2, 4.4, 7.6), kremlinBrick);
    cathBase.position.y = 2.2;
    cathBase.castShadow = true;
    cathBase.receiveShadow = true;
    cathedral.add(cathBase);

    const goldMat = this.polyMat(0xfbbf24, 0xd97706, 0.45, 0.22, 0.85);
    const whiteTrim = this.polyMat(0xf1f5f9, 0x000000, 0, 0.65);

    const addOnionTower = (
      tx: number,
      tz: number,
      radius: number,
      height: number,
      domeColor: number,
      bandColor: number
    ): void => {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.88, radius, height, 8), kremlinBrick);
      tower.position.set(tx, 4.2 + height * 0.5, tz);
      tower.castShadow = true;

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 0.76, 1.6, 8), whiteTrim);
      drum.position.set(tx, 4.2 + height + 0.8, tz);

      // Iconic bulbous ribbed onion dome
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 1.08, 10, 8),
        this.polyMat(domeColor, domeColor, 0.28, 0.26, 0.55)
      );
      bulb.scale.set(1, 1.25, 1);
      bulb.position.set(tx, 4.2 + height + 2.35, tz);
      bulb.castShadow = true;

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.96, 0.14, 6, 12),
        this.polyMat(bandColor, bandColor, 0.35, 0.25, 0.6)
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(tx, 4.2 + height + 2.3, tz);

      const finial = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.48, 2.3, 8), goldMat);
      finial.position.set(tx, 4.2 + height + 4.35, tz);

      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        this.polyMat(0xfef08a, 0xf59e0b, 1.5)
      );
      star.position.set(tx, 4.2 + height + 5.65, tz);

      cathedral.add(tower, drum, bulb, band, finial, star);
    };

    // Central grand golden tent tower + 4 surrounding colorful onion domes!
    addOnionTower(0, 0, 1.85, 8.2, 0xfbbf24, 0xfef08a);          // Center Royal Gold
    addOnionTower(-3.8, 1.4, 1.35, 5.2, 0x10b981, 0xfacc15);     // Emerald & Gold
    addOnionTower(3.8, 1.4, 1.35, 5.2, 0x2563eb, 0xf8fafc);      // Cobalt & White
    addOnionTower(-4.5, -1.8, 1.2, 4.2, 0xdc2626, 0xfbbf24);     // Crimson & Gold
    addOnionTower(4.5, -1.8, 1.2, 4.2, 0xe11d48, 0x38bdf8);      // Ruby & Ice

    // Warm cathedral architectural uplight
    const cathLight = new THREE.PointLight(0xfbbf24, 5.2, 32);
    cathLight.position.set(0, 7.5, 5.2);
    cathedral.add(cathLight);
    this.zoneGroup.add(cathedral);

    // 4. Dark Obsidian & Crimson Oligarch Skyscrapers (Moscow-City Backdrop)
    const crimsonGlass = this.texMat(getGlassFacadeTexture('crimson', 1, 3), {
      roughness: 0.18,
      metalness: 0.72,
    });
    const crimsonLed = this.polyMat(0xef4444, 0xf43f5e, 1.65, 0.2);

    const oligarchTowers: [number, number, number, number][] = [
      [-21.5, -12.0, 26, 5.6],
      [-24.0, 2.0, 20, 5.2],
      [21.5, -12.0, 28, 5.8],
      [24.0, 2.0, 22, 5.2],
      [-15.5, -25.0, 32, 6.2],
      [15.5, -25.0, 30, 6.0],
    ];
    for (const [tx, tz, th, tw] of oligarchTowers) {
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tw), crimsonGlass);
      bldg.position.set(tx, th / 2, tz);
      bldg.castShadow = true;

      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.25, 0.36, tw + 0.25), crimsonLed);
      topTrim.position.set(tx, th - 1.0, tz);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.2, 4.5, 6), crimsonLed);
      spire.position.set(tx, th + 2.2, tz);

      this.zoneGroup.add(bldg, topTrim, spire);
    }

    // 5. Parked Matte-Black Armored SUVs with Headlights ON!
    const suv1 = this.buildArmoredSUVMesh();
    suv1.position.set(-12.2, 0.08, 4.5);
    suv1.rotation.y = Math.PI * 0.36;
    this.zoneGroup.add(suv1);

    const suv2 = this.buildArmoredSUVMesh();
    suv2.position.set(12.2, 0.08, 4.5);
    suv2.rotation.y = -Math.PI * 0.36;
    this.zoneGroup.add(suv2);

    const suv3 = this.buildArmoredSUVMesh();
    suv3.position.set(-11.8, 0.08, -11.2);
    suv3.rotation.y = Math.PI * 0.14;
    this.zoneGroup.add(suv3);

    // 6. Classic Warm Moscow Plaza Lamps
    for (const [lx, lz, rot] of [
      [-13.5, -4, 0],
      [13.5, -4, Math.PI],
      [-13.5, 10, 0],
      [13.5, 10, Math.PI],
    ] as [number, number, number][]) {
      this.addStreetLamp(lx, lz, rot, 0xfde68a);
    }

    // 7. Continuous Twinkling Snowfall
    this.addFallingSnow(520, 56, 26);

    this.colliders = [
      { minX: -24, maxX: 24, minZ: -26, maxZ: -14.2 }, // Cathedral & Kremlin Wall
      { minX: -14.6, maxX: -9.8, minZ: 2.0, maxZ: 7.0 }, // West SUV
      { minX: 9.8, maxX: 14.6, minZ: 2.0, maxZ: 7.0 },   // East SUV
      { minX: -14.2, maxX: -9.6, minZ: -13.6, maxZ: -8.8 }, // NW SUV
    ];

    this.spawnZoneNPCs('russia', state);
    this.spawnRivals('russia');
  }

  // ==================== 6. COURCHEVEL 1850 (UPGRADED!) ====================

  private buildCourchevel(state: GameState): void {
    this.playerBounds = 17;
    this.worldRadius = 19;

    this.scene.background = new THREE.Color(SKY_PRESETS.courchevel.horizonColor);

    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(28, 30, 1, 18),
      this.texMat(getSnowTexture(8, 8), { roughness: 0.84 })
    );
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    this.zoneGroup.add(ground);

    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(11.8, 12.2, 0.16, 12),
      this.texMat(getCobblestoneTexture('alpine', 6, 6), { roughness: 0.78 })
    );
    plaza.position.y = 0.04;
    plaza.receiveShadow = true;
    this.zoneGroup.add(plaza);

    // Majestic Snow-Capped Alps Ring with dark rocky lower flanks
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 36 + (i % 3) * 6;
      const h = 20 + (i % 4) * 7.5;
      const baseR = 11.5 + (i % 3) * 3.2;

      const mtnRock = new THREE.Mesh(
        new THREE.ConeGeometry(baseR, h, 5),
        this.polyMat(i % 2 === 0 ? 0x64748b : 0x475569)
      );
      mtnRock.position.set(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r);
      mtnRock.rotation.y = i * 0.7;

      const mtnSnow = new THREE.Mesh(
        new THREE.ConeGeometry(baseR * 0.62, h * 0.62, 5),
        this.polyMat(0xf1f5f9)
      );
      mtnSnow.position.set(Math.cos(a) * r, h * 0.7, Math.sin(a) * r);
      mtnSnow.rotation.y = i * 0.7;

      this.zoneGroup.add(mtnRock, mtnSnow);
    }

    this.addSkiChalet(-12.2, -11.2, 0.45);
    this.addSkiChalet(12.2, -11.2, -0.45);
    this.addSkiChalet(0, -16.2, 0);

    const treeCoords: [number, number][] = [
      [-16, -2], [-15, 7], [-9, 14], [15, -1], [14, 8], [8, 14], [-18, -10], [18, -9],
    ];
    for (const [tx, tz] of treeCoords) {
      this.addSnowPine(tx, tz);
    }

    // Center Alpine Stone Firepit
    const pit = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.85, 0.5, 8),
      this.texMat(getCobblestoneTexture('alpine', 2, 1))
    );
    pit.position.set(0, 0.25, -1);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 1.45, 6),
      this.polyMat(0xf97316, 0xf59e0b, 1.45)
    );
    flame.position.set(0, 0.96, -1);
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 1.0, 5),
      this.polyMat(0xfef08a, 0xfacc15, 1.8)
    );
    innerFlame.position.set(0, 0.88, -1);
    this.fireLight = new THREE.PointLight(0xfb923c, 3.4, 20);
    this.fireLight.position.set(0, 2.0, -1);
    this.zoneGroup.add(pit, flame, innerFlame, this.fireLight);

    this.addFallingSnow(480, 50, 24);

    this.spawnZoneNPCs('courchevel', state);
    this.spawnRivals('courchevel');
  }

  private addSkiChalet(x: number, z: number, rotY: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const timberMat = this.texMat(getWoodPlankTexture('chalet', 2, 2), { roughness: 0.72 });
    const stoneBase = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 1.1, 5.2),
      this.texMat(getCobblestoneTexture('alpine', 3, 1))
    );
    stoneBase.position.y = 0.55;
    stoneBase.receiveShadow = true;

    const base = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.2, 5.0), timberMat);
    base.position.y = 2.6;
    base.castShadow = true;
    base.receiveShadow = true;

    const balcony = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.2), timberMat);
    balcony.position.set(0, 2.25, 2.9);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.7, 3.0, 4), this.texMat(getSnowTexture(2, 2)));
    roof.position.y = 5.65;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.4, 0.8), this.polyMat(0x475569));
    chimney.position.set(1.9, 5.8, -0.8);

    for (const wx of [-1.75, 1.75]) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 1.15, 0.16),
        this.polyMat(0xfef08a, 0xf59e0b, 1.2, 0.2)
      );
      win.position.set(wx, 2.95, 2.52);
      g.add(win);
    }

    g.add(stoneBase, base, balcony, roof, chimney);
    this.zoneGroup.add(g);
  }

  private addSnowPine(x: number, z: number): void {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.4, 6), this.polyMat(0x5c3a21));
    trunk.position.set(x, 0.7, z);
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.7, 7), this.polyMat(0x14532d));
    c1.position.set(x, 2.4, z);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.3, 7), this.polyMat(0x166534));
    c2.position.set(x, 3.85, z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.88, 1.25, 7), this.polyMat(0xf8fafc));
    cap.position.set(x, 4.95, z);
    this.zoneGroup.add(trunk, c1, c2, cap);
  }

  // ==================== 7. SILICON VALLEY (UPGRADED!) ====================

  private buildSiliconValley(state: GameState): void {
    this.playerBounds = 17.5;
    this.worldRadius = 20;

    this.scene.background = new THREE.Color(SKY_PRESETS.silicon_valley.horizonColor);

    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(32, 34, 1, 16),
      this.texMat(getGrassTexture(9, 9, 'california'), { roughness: 0.85 })
    );
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    this.zoneGroup.add(ground);

    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.16, 24),
      this.texMat(getSidewalkTexture(6, 6), { color: 0xf8fafc, roughness: 0.65 })
    );
    plaza.position.y = 0.04;
    plaza.receiveShadow = true;
    this.zoneGroup.add(plaza);

    // Rolling Santa Cruz golden-green hills ring
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = 46 + (i % 2) * 8;
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(16 + (i % 3) * 4, 10, 7),
        this.polyMat(i % 2 === 0 ? 0x65a30d : 0xa16207, 0x000000, 0, 0.9)
      );
      hill.scale.set(1.4, 0.45, 1.0);
      hill.position.set(Math.cos(a) * r, -1.8, Math.sin(a) * r);
      this.zoneGroup.add(hill);
    }

    // Sleek Glass Sand Hill Road VC Pavilions
    const svGlass = this.texMat(getGlassFacadeTexture('sv', 2, 1), {
      roughness: 0.14,
      metalness: 0.62,
    });
    const woodSlats = this.texMat(getWoodPlankTexture('teak', 2, 1), { roughness: 0.58 });
    for (const [bx, bz] of [[-11.8, -11.8], [11.8, -11.8], [0, -16.0]] as [number, number][]) {
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(8.0, 4.8, 5.4), svGlass);
      bldg.position.set(bx, 2.4, bz);
      bldg.castShadow = true;
      bldg.receiveShadow = true;

      const roof = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.36, 6.4), this.polyMat(0xf8fafc));
      roof.position.set(bx, 4.95, bz);
      roof.castShadow = true;

      const woodEdge = new THREE.Mesh(new THREE.BoxGeometry(9.25, 0.18, 6.45), woodSlats);
      woodEdge.position.set(bx, 4.72, bz);

      this.zoneGroup.add(bldg, roof, woodEdge);
    }

    // Kinetic Floating AI Neural Sculpture Monument
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.15, 0.65, 12), this.polyMat(0x334155));
    base.position.set(0, 0.32, -2);
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.18, 0),
      this.polyMat(0x38bdf8, 0x0ea5e9, 0.9, 0.14, 0.65)
    );
    orb.position.set(0, 2.55, -2);
    this.svOrbMesh = orb;

    for (let r = 0; r < 2; r++) {
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.75 + r * 0.42, 0.06, 6, 24),
        this.polyMat(r === 0 ? 0xf59e0b : 0x38bdf8, r === 0 ? 0xf59e0b : 0x38bdf8, 1.2)
      );
      orbitRing.position.set(0, 2.55, -2);
      this.zoneGroup.add(orbitRing);
      this.svOrbitRings.push(orbitRing);
    }
    this.zoneGroup.add(base, orb);

    for (const [px, pz] of [[-14.8, 0], [-13.8, 9.8], [14.8, 0], [13.8, 9.8], [-7.5, 13.8], [7.5, 13.8]] as [
      number,
      number,
    ][]) {
      this.addCoconutPalm(px, pz, 5.6, 0.12, px * 0.3);
    }

    this.spawnZoneNPCs('silicon_valley', state);
    this.spawnRivals('silicon_valley');
  }

  // ==================== 8. SHENZHEN, CHINA (UPGRADED!) ====================

  private buildChina(state: GameState): void {
    this.playerBounds = 17.5;
    this.worldRadius = 20;

    this.scene.background = new THREE.Color(SKY_PRESETS.china.topColor);

    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(30, 32, 1, 16),
      this.texMat(getCobblestoneTexture('shenzhen', 8, 8), { roughness: 0.52, metalness: 0.25 })
    );
    ground.position.y = -0.5;
    ground.receiveShadow = true;
    this.zoneGroup.add(ground);

    const goldRing = new THREE.Mesh(
      new THREE.RingGeometry(10.5, 11.4, 16),
      this.polyMat(0xfacc15, 0xf59e0b, 0.95)
    );
    goldRing.rotation.x = -Math.PI / 2;
    goldRing.position.y = 0.06;
    this.zoneGroup.add(goldRing);

    // Ornate Cyber-Red Paifang Gate Arch with Golden Eaves
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, -13.8);
    const lacqRed = this.polyMat(0xb91c1c, 0x7f1d1d, 0.2, 0.35, 0.25);
    const goldEave = this.polyMat(0xfacc15, 0xd97706, 0.65, 0.25, 0.7);
    for (const px of [-4.2, 4.2]) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), this.polyMat(0x334155));
      plinth.position.set(px, 0.45, 0);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 6.8, 8), lacqRed);
      col.position.set(px, 3.6, 0);
      col.castShadow = true;
      archGroup.add(plinth, col);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.78, 0.95), lacqRed);
    beam.position.set(0, 6.1, 0);
    const roof1 = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.48, 2.0), goldEave);
    roof1.position.set(0, 6.85, 0);
    const roof2 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.42, 1.5), goldEave);
    roof2.position.set(0, 7.65, 0);
    archGroup.add(beam, roof1, roof2);
    this.zoneGroup.add(archGroup);

    // Glowing Cyber-Glass Shenzhen Skyscrapers
    const cyberGlass = this.texMat(getGlassFacadeTexture('cyber', 1, 3), {
      roughness: 0.16,
      metalness: 0.72,
    });
    const towers: [number, number, number, number][] = [
      [-14.8, -10.8, 17, 0xf43f5e],
      [14.8, -10.8, 19, 0xfacc15],
      [-18.5, 4, 14, 0x22d3ee],
      [18.5, 4, 15, 0xf43f5e],
      [-10.8, -19.5, 24, 0xa855f7],
      [10.8, -19.5, 22, 0x22d3ee],
    ];
    for (const [tx, tz, th, neon] of towers) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(5.0, th, 5.0), cyberGlass);
      t.position.set(tx, th / 2, tz);
      t.castShadow = true;
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(5.22, 0.36, 5.22),
        this.polyMat(neon, neon, 1.45)
      );
      strip.position.set(tx, th - 1.1, tz);
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.18, 4.0, 6),
        this.polyMat(neon, neon, 1.4)
      );
      spire.position.set(tx, th + 2.0, tz);
      this.zoneGroup.add(t, strip, spire);
    }

    // Gently Swaying Hanging Red Lanterns
    for (const [lx, lz] of [[-6, -9.5], [6, -9.5], [-10.5, 2], [10.5, 2]] as [number, number][]) {
      const lg = new THREE.Group();
      lg.position.set(lx, 4.1, lz);
      const lantern = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 0),
        this.polyMat(0xef4444, 0xef4444, 1.45)
      );
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 6), goldEave);
      cap.position.y = 0.56;
      const pt = new THREE.PointLight(0xf43f5e, 2.0, 14);
      pt.position.y = -0.3;
      lg.add(lantern, cap, pt);
      this.zoneGroup.add(lg);
      this.animatedLanterns.push(lg);
    }

    this.spawnZoneNPCs('china', state);
    this.spawnRivals('china');
  }

  // ==================== NPCS & RIVALS ====================

  private spawnZoneNPCs(zone: ZoneId, state?: GameState): void {
    const list = DEAL_NPCS.filter((n) => n.zone === zone);
    const isWinter = state ? getSeasonFromMonth(state.month) === 'Inverno' : true;
    for (const def of list) {
      const rig = this.createCharacterMesh(def.coatColor, def.accentColor, false, {
        sunglasses: zone === 'ibiza' || zone === 'trancoso' || zone === 'florianopolis',
      });
      rig.group.position.set(def.position[0], 0, def.position[1]);

      const aura = new THREE.Mesh(
        new THREE.RingGeometry(0.75, 1.08, 12),
        new THREE.MeshBasicMaterial({
          color: def.accentColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
        })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.07;
      rig.group.add(aura);

      const visible = def.winterOnly ? isWinter : true;
      rig.group.visible = visible;
      this.zoneGroup.add(rig.group);
      this.npcs.push({ def, rig, visible });
    }
  }

  private spawnRivals(zone: ZoneId): void {
    const list = RIVAL_FOUNDERS.filter((r) => r.zone === zone);
    list.forEach((r, idx) => {
      const rig = this.createCharacterMesh(r.color, 0xf8fafc, false);
      const startX = (idx % 2 === 0 ? -1 : 1) * (5.5 + idx * 2.5);
      const startZ = 2 + idx * 2.2;
      rig.group.position.set(startX, 0, startZ);
      this.zoneGroup.add(rig.group);
      this.rivals.push({
        id: r.id,
        handle: r.handle,
        startup: r.startup,
        level: r.level,
        rig,
        target: new THREE.Vector3(startX, 0, startZ),
        waitTimer: 1 + idx * 1.5,
        chatLines: r.chatLines,
        chatTimer: 3 + idx * 4,
        activeChat: '',
      });
    });
  }

  private getNearestInteractableNPC(): DealNPCDef | null {
    const activePos = this.inCar ? this.carPos : this.playerPos;
    let best: DealNPCDef | null = null;
    let bestDist = 4.6;
    for (const npc of this.npcs) {
      if (!npc.visible) continue;
      const d = activePos.distanceTo(npc.rig.group.position);
      if (d < bestDist) {
        bestDist = d;
        best = npc.def;
      }
    }
    return best;
  }

  private getNearestLandmark(): LandmarkId | null {
    if (this.currentZone !== 'city') return null;
    const activePos = this.inCar ? this.carPos : this.playerPos;
    let bestId: LandmarkId | null = null;
    let bestDist = Infinity;
    for (const b of this.beacons) {
      const d = Math.hypot(activePos.x - b.def.x, activePos.z - b.def.z);
      const maxR = Math.max(b.def.radius, 6.8);
      if (d <= maxR && d < bestDist) {
        bestDist = d;
        bestId = b.def.id;
      }
    }
    return bestId;
  }

  // ==================== MAIN UPDATE LOOP (60 FPS) ====================

  public update(dt: number, elapsed: number, state: GameState): { labels: LabelData[]; telemetry: WorldTelemetry } {
    this.latestState = state;
    const safeDt = Math.min(dt, 0.05);

    if (this.currentZone === 'city') {
      this.syncCityUpgrades(state);
      this.syncPlayerCar(state);
    }

    if (this.keys['q']) {
      this.camYaw += 1.9 * safeDt;
      this.manualCamTimer = 1.6;
    }
    if (this.keys['z']) {
      this.camYaw -= 1.9 * safeDt;
      this.manualCamTimer = 1.6;
    }
    if (this.manualCamTimer > 0) {
      this.manualCamTimer = Math.max(0, this.manualCamTimer - safeDt);
    }

    // 1. Movement
    let speedKmh = 0;
    if (this.inCar && this.currentZone === 'city' && this.playerCarRig && this.playerCarDef) {
      speedKmh = this.updateCarDriving(safeDt, this.playerCarDef);
      this.playerPos.copy(this.carPos);
      this.playerYaw = this.carYaw;
    } else {
      if (this.playerCarRig && Math.abs(this.carSpeed) > 0.05) {
        this.carSpeed *= Math.max(0, 1 - safeDt * 4.5);
        this.carPos.x = THREE.MathUtils.clamp(
          this.carPos.x + Math.sin(this.carYaw) * this.carSpeed * safeDt,
          -this.playerBounds,
          this.playerBounds
        );
        this.carPos.z = THREE.MathUtils.clamp(
          this.carPos.z + Math.cos(this.carYaw) * this.carSpeed * safeDt,
          -this.playerBounds,
          this.playerBounds
        );
        this.resolveCollisions(this.carPos, 1.8);
        this.playerCarRig.group.position.copy(this.carPos);
      }
      this.updateOnFootMovement(safeDt, elapsed);
    }

    // 2. Bodyguard Escort Squad Formation & Car Boarding
    this.updateBodyguards(safeDt, elapsed, state);

    // 3. GTA Third-Person Orbit + Chase Camera + Sky Dome Lock
    this.updateCamera(safeDt, speedKmh);
    this.skyDome.mesh.position.copy(this.camera.position);
    this.skyDome.uniforms.uTime.value = elapsed;

    // 4. Visual Police / Threat Siren Strobes
    this.updateThreatSirens(elapsed, state);

    // 5. Zone Animations (Waves, Superyachts, Club Lasers, Snow, Traffic, Singularity)
    if (this.currentZone === 'city') {
      this.updateCityAnimations(safeDt, elapsed, state);
      if (this.pedestrians) {
        // Reutiliza o array (sem alocação por frame). Carro só conta se estiver visível na cidade.
        this.pedAvoid.length = 0;
        this.pedAvoid.push({ x: this.playerPos.x, z: this.playerPos.z, r: 1.25 });
        if (this.playerCarRig?.group.visible) this.pedAvoid.push({ x: this.carPos.x, z: this.carPos.z, r: 2.6 });
        this.pedestrians.update(safeDt, elapsed, this.pedAvoid);
      }
    } else {
      this.updateInternationalAnimations(safeDt, elapsed);
    }
    this.updateAmbientWorldFX(safeDt, elapsed);

    // 6. Deal NPCs & Rival Founders
    this.updateNPCsAndRivals(safeDt, elapsed);

    // 7. Claude Code Pulse Feedback
    this.updateClaudePulse(safeDt, elapsed);

    // 7b. Sol/sombra seguem o jogador; IBL e janelas acompanham o céu (hub + singularidade)
    this.updateSunShadow(this.inCar ? this.carPos : this.playerPos);
    const singRatioForSky =
      this.currentZone !== 'city'
        ? 0
        : state.singularityAchieved
          ? 1
          : THREE.MathUtils.clamp(state.singularityProgress / 100, 0, 1);
    this.refreshEnvironment(singRatioForSky);
    this.updateWindowGlow(singRatioForSky);

    // 8. Render Frame
    this.renderer.render(this.scene, this.camera);

    // 9. Telemetry & 2D Screen Labels
    const nearLandmark = this.getNearestLandmark();
    const nearNPC = this.getNearestInteractableNPC();
    const hasCar = this.currentZone === 'city' && this.playerCarRig !== null;
    const nearCar = hasCar && !this.inCar && this.playerPos.distanceTo(this.carPos) <= 6.2;

    const telemetry: WorldTelemetry = {
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerYaw: this.playerYaw,
      inCar: this.inCar,
      speedKmh,
      carX: hasCar ? this.carPos.x : null,
      carZ: hasCar ? this.carPos.z : null,
      nearLandmark,
      nearCar,
      nearNPC,
      worldRadius: this.worldRadius,
    };

    const labels = this.buildScreenLabels(state, nearLandmark, nearCar);
    return { labels, telemetry };
  }

  private updateOnFootMovement(dt: number, elapsed: number): void {
    const forwardInput =
      (this.keys['w'] || this.keys['arrowup'] ? 1 : 0) -
      (this.keys['s'] || this.keys['arrowdown'] ? 1 : 0);
    const rightInput =
      (this.keys['d'] || this.keys['arrowright'] ? 1 : 0) -
      (this.keys['a'] || this.keys['arrowleft'] ? 1 : 0);

    const camFwdX = -Math.sin(this.camYaw);
    const camFwdZ = -Math.cos(this.camYaw);
    const camRightX = Math.cos(this.camYaw);
    const camRightZ = -Math.sin(this.camYaw);

    this.tmpVecA.set(
      camFwdX * forwardInput + camRightX * rightInput,
      0,
      camFwdZ * forwardInput + camRightZ * rightInput
    );

    const isSprinting = Boolean(this.keys['shift']);
    const walkSpeed = isSprinting ? 13.0 : 9.4;
    let isMoving = false;

    if (this.tmpVecA.lengthSq() > 0.001) {
      this.tmpVecA.normalize();
      this.playerTarget = null;
      this.clickMarker.visible = false;
      this.playerPos.addScaledVector(this.tmpVecA, walkSpeed * dt);
      const targetYaw = Math.atan2(this.tmpVecA.x, this.tmpVecA.z);
      this.playerYaw = this.lerpAngle(this.playerYaw, targetYaw, Math.min(1, dt * 14));
      isMoving = true;
    } else if (this.playerTarget) {
      this.tmpVecB.copy(this.playerTarget).sub(this.playerPos);
      this.tmpVecB.y = 0;
      const dist = this.tmpVecB.length();
      if (dist > 0.3) {
        this.tmpVecB.divideScalar(dist);
        this.playerPos.addScaledVector(this.tmpVecB, Math.min(walkSpeed * dt, dist));
        const targetYaw = Math.atan2(this.tmpVecB.x, this.tmpVecB.z);
        this.playerYaw = this.lerpAngle(this.playerYaw, targetYaw, Math.min(1, dt * 12));
        isMoving = true;
      } else {
        this.playerTarget = null;
        this.clickMarker.visible = false;
      }
    }

    this.resolveCollisions(this.playerPos, 0.75);
    this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, -this.playerBounds, this.playerBounds);
    this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, -this.playerBounds, this.playerBounds);

    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.animateRig(this.playerRig, isMoving, elapsed * (isSprinting ? 14 : 10.5));
  }

  private updateCarDriving(dt: number, carDef: CarDef): number {
    const rig = this.playerCarRig;
    if (!rig) return 0;

    const maxWorldSpeed = THREE.MathUtils.clamp(carDef.maxSpeed, 12, 36);
    const accelRate = Math.max(12, carDef.accel * 0.85);
    const handlingRate = THREE.MathUtils.clamp(carDef.handling * 0.8, 1.9, 3.6);

    const throttle = this.keys['w'] || this.keys['arrowup'] ? 1 : 0;
    const brakeRev = this.keys['s'] || this.keys['arrowdown'] ? 1 : 0;
    const steerInput =
      (this.keys['a'] || this.keys['arrowleft'] ? 1 : 0) -
      (this.keys['d'] || this.keys['arrowright'] ? 1 : 0);

    let isBraking = false;
    if (throttle > 0) {
      if (this.carSpeed < 0) {
        this.carSpeed += accelRate * 2.2 * dt;
        isBraking = true;
      } else {
        this.carSpeed += accelRate * dt;
      }
    } else if (brakeRev > 0) {
      if (this.carSpeed > 0.6) {
        this.carSpeed -= accelRate * 2.5 * dt;
        isBraking = true;
      } else {
        this.carSpeed -= accelRate * 0.72 * dt;
      }
    } else {
      const drag = Math.max(0, 1 - dt * 1.95);
      this.carSpeed *= drag;
      if (Math.abs(this.carSpeed) < 0.08) this.carSpeed = 0;
    }

    this.carSpeed = THREE.MathUtils.clamp(this.carSpeed, -maxWorldSpeed * 0.42, maxWorldSpeed);

    const speedMag = Math.abs(this.carSpeed);
    const steerEffectiveness = Math.min(1, speedMag / 4.2) * (1 - speedMag / (maxWorldSpeed * 2.4));
    const reverseSign = this.carSpeed >= -0.05 ? 1 : -1;
    const angularDelta = steerInput * handlingRate * steerEffectiveness * reverseSign * dt;
    this.carYaw = this.wrapAngle(this.carYaw + angularDelta);

    const fwdX = Math.sin(this.carYaw);
    const fwdZ = Math.cos(this.carYaw);
    const desiredVx = fwdX * this.carSpeed;
    const desiredVz = fwdZ * this.carSpeed;
    const grip = Math.min(1, dt * (5.2 + handlingRate * 1.1));
    this.carVelX = THREE.MathUtils.lerp(this.carVelX, desiredVx, grip);
    this.carVelZ = THREE.MathUtils.lerp(this.carVelZ, desiredVz, grip);

    this.carPos.x += this.carVelX * dt;
    this.carPos.z += this.carVelZ * dt;

    const hitBuilding = this.resolveCollisions(this.carPos, 1.85);
    const clampedX = THREE.MathUtils.clamp(this.carPos.x, -this.playerBounds, this.playerBounds);
    const clampedZ = THREE.MathUtils.clamp(this.carPos.z, -this.playerBounds, this.playerBounds);
    const hitEdge = clampedX !== this.carPos.x || clampedZ !== this.carPos.z;
    this.carPos.x = clampedX;
    this.carPos.z = clampedZ;

    if (hitBuilding || hitEdge) {
      this.carSpeed *= 0.45;
      this.carVelX *= 0.35;
      this.carVelZ *= 0.35;
    }

    this.wheelSpin += (this.carSpeed * dt) / 0.36;
    for (const w of rig.wheels) {
      w.rotation.x = this.wheelSpin;
    }

    this.carSteerAngle = THREE.MathUtils.lerp(this.carSteerAngle, steerInput * 0.42, Math.min(1, dt * 12));
    for (const pivot of rig.frontSteerPivots) {
      pivot.rotation.y = this.carSteerAngle;
    }

    const targetRoll = -steerInput * Math.min(1, speedMag / 16) * 0.075 * reverseSign;
    const targetPitch = throttle ? -0.032 : isBraking ? 0.048 : 0;
    rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(rig.bodyGroup.rotation.z, targetRoll, Math.min(1, dt * 8));
    rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(rig.bodyGroup.rotation.x, targetPitch, Math.min(1, dt * 8));

    const tailIntensity = isBraking || brakeRev > 0 ? 2.8 : 0.75;
    for (const mat of rig.tailLightMats) {
      mat.emissiveIntensity = tailIntensity;
    }

    rig.group.position.copy(this.carPos);
    rig.group.rotation.y = this.carYaw;

    return Math.min(240, Math.round((Math.hypot(this.carVelX, this.carVelZ) / 36) * 240));
  }

  private getScenicLookLift(): number {
    if (this.inCar || this.currentZone === 'city') return 0;
    const horizonFactor = THREE.MathUtils.clamp(1 - (this.camPitch - 0.34) / 0.45, 0, 1);
    return (this.currentZone === 'russia' ? 3.2 : 1.5) * horizonFactor;
  }

  private updateCamera(dt: number, speedKmh: number): void {
    const focusX = this.inCar ? this.carPos.x : this.playerPos.x;
    const focusZ = this.inCar ? this.carPos.z : this.playerPos.z;
    const baseLookY = this.inCar ? 1.35 : 1.65;
    const targetLookY = baseLookY + this.getScenicLookLift();

    if (this.inCar) {
      const speedRatio = speedKmh / 240;
      if (this.manualCamTimer <= 0 && this.carSpeed > 0.6) {
        const behindCarYaw = this.wrapAngle(this.carYaw + Math.PI);
        const alignSpeed = 2.6 + speedRatio * 3.2;
        this.camYaw = this.lerpAngle(this.camYaw, behindCarYaw, Math.min(1, dt * alignSpeed));
        this.camPitch = THREE.MathUtils.lerp(this.camPitch, 0.34, Math.min(1, dt * 2.2));
      }
      const desiredFov = 48 + speedRatio * 11;
      if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, desiredFov, Math.min(1, dt * 5));
        this.camera.updateProjectionMatrix();
      }
    } else if (Math.abs(this.camera.fov - 48) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 48, Math.min(1, dt * 5));
      this.camera.updateProjectionMatrix();
    }

    const effectiveDist = this.inCar ? this.camDist + (speedKmh / 240) * 2.6 : this.camDist;
    const horizDist = effectiveDist * Math.cos(this.camPitch);
    const vertDist = effectiveDist * Math.sin(this.camPitch);

    this.tmpVecC.set(
      focusX + Math.sin(this.camYaw) * horizDist,
      Math.max(1.4, baseLookY + vertDist),
      focusZ + Math.cos(this.camYaw) * horizDist
    );

    let camSmooth = Math.min(1, dt * (this.inCar ? 9.5 : 8.0));
    if (this.arrivalBlend > 0) {
      // Glide de chegada: suavização começa lenta (1.4/s) e volta ao normal conforme o blend zera.
      this.arrivalBlend = Math.max(0, this.arrivalBlend - dt / ARRIVAL_SECONDS);
      const eased = this.arrivalBlend * this.arrivalBlend;
      camSmooth = Math.min(1, dt * THREE.MathUtils.lerp(this.inCar ? 9.5 : 8.0, 1.4, eased));
    }
    this.camera.position.lerp(this.tmpVecC, camSmooth);
    this.camLookTarget.lerp(this.tmpVecB.set(focusX, targetLookY, focusZ), Math.min(1, dt * 11));
    this.camera.lookAt(this.camLookTarget);
  }

  private updateAmbientWorldFX(dt: number, elapsed: number): void {
    // 1. Animated Shimmering 3D Ocean Waves + UV Caustic Scroll + Shoreline Foam Swell
    for (const w of this.waterSurfaces) {
      w.texture.offset.x = (elapsed * w.scrollX) % 1;
      w.texture.offset.y = (elapsed * w.scrollY) % 1;

      const posAttr = w.geometry.getAttribute('position') as THREE.BufferAttribute;
      const nrmAttr = w.geometry.getAttribute('normal') as THREE.BufferAttribute;
      const pos = posAttr.array as Float32Array;
      const nrm = nrmAttr.array as Float32Array;
      const base = w.basePositions;
      const t = elapsed * w.speed;
      const ampZ = w.amp * 0.65;
      // Altura h(x,z) = A·sin(0.14x + t) + 0.65A·cos(0.18z − 0.85t). A normal sai analiticamente
      // de (−∂h/∂x, 1, −∂h/∂z) — substitui o computeVertexNormals() por frame (que varria todos os
      // triângulos e normalizava de novo), com o mesmo resultado suave.
      for (let i = 0; i < posAttr.count; i++) {
        const i3 = i * 3;
        const ax = base[i3] * 0.14 + t;
        const az = base[i3 + 2] * 0.18 - t * 0.85;
        pos[i3 + 1] = Math.sin(ax) * w.amp + Math.cos(az) * ampZ;
        const dhdx = Math.cos(ax) * w.amp * 0.14;
        const dhdz = -Math.sin(az) * ampZ * 0.18;
        const inv = 1 / Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
        nrm[i3] = -dhdx * inv;
        nrm[i3 + 1] = inv;
        nrm[i3 + 2] = -dhdz * inv;
      }
      posAttr.needsUpdate = true;
      nrmAttr.needsUpdate = true;

      if (w.foamMesh && w.foamBaseZ !== undefined) {
        const swell = Math.sin(elapsed * 1.9);
        w.foamMesh.position.z = w.foamBaseZ + swell * 0.9;
        (w.foamMesh.material as THREE.MeshBasicMaterial).opacity = 0.32 + (swell * 0.5 + 0.5) * 0.28;
      }
    }

    // 2. Gently Bobbing Luxury Superyachts
    for (const b of this.bobbingBoats) {
      b.group.position.y = b.baseY + Math.sin(elapsed * 1.45 + b.phase) * b.amp;
      b.group.rotation.z = Math.sin(elapsed * 1.15 + b.phase) * 0.032;
      b.group.rotation.x = Math.cos(elapsed * 0.95 + b.phase) * 0.02;
    }

    // 3. Swaying Coastal Palm Trees
    for (const p of this.swayingPalms) {
      p.crown.rotation.z = Math.sin(elapsed * 1.65 + p.phase) * p.amp;
      p.crown.rotation.x = Math.cos(elapsed * 1.25 + p.phase) * (p.amp * 0.65);
    }

    // 4. Sweeping Club Lasers, Spotlights, Neon Beat & Dancers (City Club Zero + Ibiza Beach Club!)
    for (let i = 0; i < this.clubLasers.length; i++) {
      const laser = this.clubLasers[i];
      laser.rotation.z = Math.sin(elapsed * 2.1 + i * 1.65) * 0.68;
      laser.rotation.x = 0.22 + Math.cos(elapsed * 1.55 + i * 1.2) * 0.34;
    }
    for (let i = 0; i < this.clubSpotlights.length; i++) {
      const sp = this.clubSpotlights[i];
      sp.rotation.z = Math.sin(elapsed * 2.2 + i * 2.1) * 0.55;
      sp.rotation.x = Math.cos(elapsed * 1.7 + i * 1.3) * 0.28;
    }
    const beat = 0.5 + 0.5 * Math.sin(elapsed * 8.4);
    for (let i = 0; i < this.clubNeonMats.length; i++) {
      this.clubNeonMats[i].emissiveIntensity = 1.2 + beat * 0.95;
    }
    if (this.clubDiscoLight) {
      this.clubDiscoLight.intensity = 2.6 + beat * 2.2;
      this.clubDiscoLight.color.setHSL((elapsed * 0.22) % 1, 0.9, 0.6);
    }
    for (const d of this.clubDancers) {
      const hop = Math.abs(Math.sin(elapsed * 4.2 + d.phase));
      d.rig.group.position.y = d.baseY + hop * 0.24;
      d.rig.leftArm.rotation.x = -2.3 + Math.sin(elapsed * 8.4 + d.phase) * 0.45;
      d.rig.rightArm.rotation.x = -2.3 - Math.sin(elapsed * 8.4 + d.phase) * 0.45;
      d.rig.leftLeg.rotation.x = Math.sin(elapsed * 8.4 + d.phase) * 0.32;
      d.rig.rightLeg.rotation.x = -Math.sin(elapsed * 8.4 + d.phase) * 0.32;
    }

    // 5. Swaying Shenzhen Lanterns
    for (let i = 0; i < this.animatedLanterns.length; i++) {
      this.animatedLanterns[i].rotation.z = Math.sin(elapsed * 1.8 + i * 1.5) * 0.1;
    }

    // 6. Falling Snow (Courchevel & Moscow)
    if (this.snowParticles) {
      const attr = this.snowParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - dt * 2.7;
        const x = attr.getX(i) + Math.sin(elapsed * 0.9 + i) * dt * 0.35;
        if (y < 0) y = 24;
        attr.setY(i, y);
        attr.setX(i, x);
      }
      attr.needsUpdate = true;
    }
  }

  private updateCityAnimations(dt: number, elapsed: number, state: GameState): void {
    // 1. Dynamic Sky Dome & Singularity Atmosphere Shift
    const singRatio = state.singularityAchieved
      ? 1
      : THREE.MathUtils.clamp(state.singularityProgress / 100, 0, 1);

    this.skyDome.uniforms.uTopColor.value.copy(this.tmpSkyTopA).lerp(this.tmpSkyTopB, singRatio);
    this.skyDome.uniforms.uMidColor.value.copy(this.tmpSkyMidA).lerp(this.tmpSkyMidB, singRatio);
    this.skyDome.uniforms.uHorizonColor.value.copy(this.tmpSkyHorA).lerp(this.tmpSkyHorB, singRatio);
    this.skyDome.uniforms.uStarIntensity.value = singRatio * SINGULARITY_SKY_PRESET.starIntensity;

    if (this.scene.background instanceof THREE.Color) {
      this.tmpColorA.copy(this.tmpColorSkyDay).lerp(this.tmpColorSkySingularity, singRatio * 0.92);
      this.scene.background.copy(this.tmpColorA);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.tmpColorB.copy(this.tmpColorFogDay).lerp(this.tmpColorFogSingularity, singRatio * 0.9);
      this.scene.fog.color.copy(this.tmpColorB);
    }
    this.sunLight.color.copy(this.tmpColorSunDay).lerp(this.tmpColorSunSingularity, singRatio * 0.65);
    this.dataGrid.update(elapsed, singRatio);

    // 2. Landmark Ground Beacons
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      const pulse = 1 + Math.sin(elapsed * 3.4 + i) * 0.08;
      b.ring.scale.setScalar(pulse);
      b.innerRing.rotation.z = elapsed * 0.8 + i;
      b.beam.rotation.y = elapsed * 0.5;
    }

    // 3. Dealership Rotating Supercar Pedestals
    for (let i = 0; i < this.dealershipTurntables.length; i++) {
      this.dealershipTurntables[i].rotation.y = elapsed * (i === 0 ? 0.65 : -0.55);
    }

    // 4. Airport Aviation Beacons
    const blinkOn = Math.sin(elapsed * 4.5) > 0.2;
    for (const mat of this.airportBeaconLights) {
      mat.emissiveIntensity = blinkOn ? 2.2 : 0.25;
    }

    // 5. HQ Unicorn Crown rotation
    if (this.hqCrownMesh) {
      this.hqCrownMesh.rotation.y = elapsed * 0.9;
      this.hqCrownMesh.position.y = 21.4 + Math.sin(elapsed * 2.4) * 0.35;
    }

    // 6. Data Center & Singularity Core / Sky Beam / Shockwave
    for (let i = 0; i < this.serverLedMats.length; i++) {
      this.serverLedMats[i].emissiveIntensity = 0.95 + 0.65 * Math.sin(elapsed * 4.0 + i * 1.1);
    }
    if (this.singularityCoreMesh) {
      this.singularityCoreMesh.rotation.y = elapsed * 1.4;
      this.singularityCoreMesh.rotation.x = elapsed * 0.8;
    }
    for (let i = 0; i < this.singularityRings.length; i++) {
      const r = this.singularityRings[i];
      r.rotation.x += dt * (0.9 + i * 0.35);
      r.rotation.y += dt * (1.2 - i * 0.25);
    }
    if (this.singularityBeamMesh && this.singularityOuterBeam) {
      const beamScale = 0.75 + singRatio * 0.65 + Math.sin(elapsed * 6) * 0.12;
      this.singularityBeamMesh.scale.set(beamScale, 1, beamScale);
      this.singularityOuterBeam.scale.set(beamScale * 1.15, 1, beamScale * 1.15);
      this.singularityOuterBeam.rotation.y = elapsed * 1.1;
    }
    if (this.singularityParticles) {
      const attr = this.singularityParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + dt * (8 + (i % 5) * 2.5);
        if (y > 55) y = 1;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
      this.singularityParticles.rotation.y = elapsed * 0.7;
    }
    if (this.singularityShockwave) {
      if (state.singularityAchieved) {
        this.singularityShockwave.visible = true;
        const wavePhase = (elapsed * 0.34) % 1;
        const radius = 3 + wavePhase * 52;
        this.singularityShockwave.scale.setScalar(radius);
        const mat = this.singularityShockwave.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - wavePhase) * 0.42;
        mat.color.setHex(wavePhase < 0.5 ? 0xfde047 : 0xc084fc);
      } else {
        this.singularityShockwave.visible = false;
      }
    }

    // 7. Player Car Underglow & Headlight Beam Intensity
    if (this.playerCarRig) {
      if (this.playerCarRig.underglowMesh) {
        const mat = this.playerCarRig.underglowMesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.42 + 0.24 * Math.sin(elapsed * 5.2);
      }
      const beamOp = this.inCar ? 0.095 + singRatio * 0.035 : 0.085 + singRatio * 0.025;
      for (const beam of this.playerCarRig.headlightBeams) {
        (beam.material as THREE.MeshBasicMaterial).opacity = beamOp;
      }
    }

    // 8. Ambient Traffic Cars
    for (const tc of this.trafficCars) {
      tc.progress = (tc.progress + tc.speed * tc.direction * dt + 1) % 1;
      const baseYaw = this.sampleSquareLoop(tc.progress, tc.laneRadius, this.tmpVecA);
      const yaw = tc.direction === 1 ? baseYaw : this.wrapAngle(baseYaw + Math.PI);
      tc.group.position.copy(this.tmpVecA);
      tc.group.rotation.y = this.lerpAngle(tc.group.rotation.y, yaw, Math.min(1, dt * 10));
      for (const w of tc.wheels) {
        w.rotation.x += dt * 14;
      }
    }
  }

  private updateInternationalAnimations(dt: number, elapsed: number): void {
    if (this.fireLight) {
      this.fireLight.intensity = 2.8 + Math.sin(elapsed * 14) * 0.6;
    }
    if (this.svOrbMesh) {
      this.svOrbMesh.rotation.y = elapsed * 0.85;
      this.svOrbMesh.rotation.x = Math.sin(elapsed * 0.6) * 0.35;
      this.svOrbMesh.position.y = 2.55 + Math.sin(elapsed * 2.2) * 0.22;
    }
    for (let i = 0; i < this.svOrbitRings.length; i++) {
      this.svOrbitRings[i].rotation.x += dt * (0.9 + i * 0.4);
      this.svOrbitRings[i].rotation.y += dt * (1.1 - i * 0.3);
    }
  }

  private updateNPCsAndRivals(dt: number, elapsed: number): void {
    const activePos = this.inCar ? this.carPos : this.playerPos;

    for (const npc of this.npcs) {
      if (!npc.visible) continue;
      this.tmpVecA.copy(activePos).sub(npc.rig.group.position);
      if (this.tmpVecA.lengthSq() < 100) {
        npc.rig.group.rotation.y = Math.atan2(this.tmpVecA.x, this.tmpVecA.z);
      }
      npc.rig.group.position.y = Math.sin(elapsed * 2.5 + npc.def.position[0]) * 0.035;
    }

    const wanderRange = this.currentZone === 'city' ? 22 : 11;
    for (const r of this.rivals) {
      r.waitTimer -= dt;
      const pos = r.rig.group.position;
      this.tmpVecA.copy(r.target).sub(pos);
      this.tmpVecA.y = 0;
      const dist = this.tmpVecA.length();
      if (dist > 0.35) {
        this.tmpVecA.divideScalar(dist);
        pos.addScaledVector(this.tmpVecA, 3.0 * dt);
        this.resolveCollisions(pos, 0.7);
        r.rig.group.rotation.y = Math.atan2(this.tmpVecA.x, this.tmpVecA.z);
        this.animateRig(r.rig, true, elapsed * 7.5);
      } else {
        this.animateRig(r.rig, false, elapsed);
        if (r.waitTimer <= 0) {
          r.waitTimer = 2.5 + Math.random() * 4;
          r.target.set(
            (Math.random() - 0.5) * wanderRange * 2,
            0,
            (Math.random() - 0.5) * wanderRange * 2
          );
        }
      }

      r.chatTimer -= dt;
      if (r.chatTimer <= 0) {
        if (r.activeChat) {
          r.activeChat = '';
          r.chatTimer = 6 + Math.random() * 7;
        } else if (r.chatLines.length > 0) {
          r.activeChat = r.chatLines[Math.floor(Math.random() * r.chatLines.length)];
          r.chatTimer = 4.8;
        } else {
          r.chatTimer = 8;
        }
      }
    }
  }

  private updateClaudePulse(dt: number, elapsed: number): void {
    if (this.claudePulseTimer > 0) {
      this.claudePulseTimer = Math.max(0, this.claudePulseTimer - dt);
      const t = 1 - this.claudePulseTimer / 0.45;
      const anchor = this.inCar ? this.carPos : this.playerPos;
      this.playerPulseRing.visible = true;
      this.playerPulseRing.position.set(anchor.x, 0.16, anchor.z);
      this.playerPulseRing.scale.setScalar(1 + t * 2.8);
      (this.playerPulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;

      if (this.hqClaudeSignMat) {
        this.hqClaudeSignMat.emissiveIntensity = 2.8;
      }
    } else {
      this.playerPulseRing.visible = false;
      if (this.hqClaudeSignMat) {
        this.hqClaudeSignMat.emissiveIntensity = 1.05 + Math.sin(elapsed * 4) * 0.25;
      }
    }
  }

  private animateRig(rig: CharacterRig, moving: boolean, phase: number): void {
    if (moving) {
      rig.leftLeg.rotation.x = Math.sin(phase) * 0.68;
      rig.rightLeg.rotation.x = -Math.sin(phase) * 0.68;
      rig.leftArm.rotation.x = -Math.sin(phase) * 0.56;
      rig.rightArm.rotation.x = Math.sin(phase) * 0.56;
    } else {
      rig.leftLeg.rotation.x *= 0.84;
      rig.rightLeg.rotation.x *= 0.84;
      rig.leftArm.rotation.x *= 0.84;
      rig.rightArm.rotation.x *= 0.84;
    }
  }

  // ==================== 2D SCREEN PROJECTION LABELS ====================

  private projectPoint(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    this.tmpVecA.set(x, y, z).project(this.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    return {
      x: (this.tmpVecA.x * 0.5 + 0.5) * w,
      y: (-this.tmpVecA.y * 0.5 + 0.5) * h,
      visible: this.tmpVecA.z < 1 && this.tmpVecA.z > -1,
    };
  }

  private buildScreenLabels(
    state: GameState,
    nearLandmark: LandmarkId | null,
    nearCar: boolean
  ): LabelData[] {
    const labels: LabelData[] = [];
    const activePos = this.inCar ? this.carPos : this.playerPos;

    // 1. Player nameplate
    const pProj = this.projectPoint(activePos.x, this.inCar ? 2.45 : 2.65, activePos.z);
    labels.push({
      id: 'player',
      x: pProj.x,
      y: pProj.y,
      visible: pProj.visible,
      kind: 'player',
      title: `${state.founderName} • ${state.startupName}`,
      subtitle: this.inCar && this.playerCarDef ? this.playerCarDef.name : undefined,
      badge: `LV.${state.level}`,
      dist: 0,
    });

    // 2. Parked Player Car label in City
    if (this.currentZone === 'city' && this.playerCarRig && this.playerCarDef && !this.inCar) {
      const cProj = this.projectPoint(this.carPos.x, 2.25, this.carPos.z);
      labels.push({
        id: 'player_car',
        x: cProj.x,
        y: cProj.y,
        visible: cProj.visible,
        kind: 'car',
        title: this.playerCarDef.name,
        subtitle: nearCar ? 'Aperte [F] para dirigir' : 'Seu Veículo',
        canInteract: nearCar,
        accentColor: '#38bdf8',
        dist: Math.hypot(this.carPos.x - activePos.x, this.carPos.z - activePos.z),
      });
    }

    // 3. City Landmark Labels
    if (this.currentZone === 'city') {
      for (const b of this.beacons) {
        const isNear = nearLandmark === b.def.id;
        const proj = this.projectPoint(b.def.x, 3.8, b.def.z);
        labels.push({
          id: `lm_${b.def.id}`,
          x: proj.x,
          y: proj.y,
          visible: proj.visible,
          kind: 'landmark',
          landmarkId: b.def.id,
          title: b.def.label,
          subtitle: isNear ? 'Aperte [E] para acessar' : undefined,
          canInteract: isNear,
          accentColor: b.def.color,
          dist: Math.hypot(b.def.x - activePos.x, b.def.z - activePos.z),
        });
      }
    }

    // 4. Deal NPCs
    for (const npc of this.npcs) {
      if (!npc.visible) continue;
      const np = npc.rig.group.position;
      const proj = this.projectPoint(np.x, 2.7, np.z);
      const dist = activePos.distanceTo(np);
      labels.push({
        id: npc.def.id,
        x: proj.x,
        y: proj.y,
        visible: proj.visible,
        kind: 'npc',
        title: npc.def.name,
        subtitle: npc.def.company,
        badge: '★'.repeat(npc.def.difficulty),
        canInteract: dist < 4.6,
        completed: state.completedDeals.includes(npc.def.id),
        dist,
      });
    }

    // 5. Rival Founders
    for (const r of this.rivals) {
      const rp = r.rig.group.position;
      const proj = this.projectPoint(rp.x, 2.6, rp.z);
      labels.push({
        id: r.id,
        x: proj.x,
        y: proj.y,
        visible: proj.visible,
        kind: 'rival',
        title: r.handle,
        subtitle: r.startup,
        badge: `LV.${r.level}`,
        chatBubble: r.activeChat || undefined,
        dist: Math.hypot(rp.x - activePos.x, rp.z - activePos.z),
      });
    }

    return labels;
  }
}
