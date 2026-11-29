import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { KudurPhase } from '../data/sumerianInscriptions';
import {
  computeBreathingScale,
  dampValue,
  evaluateEnergyWave,
  generateFibonacciSpherePoints,
} from '../utils/orbMath';
import {
  createCausticVeilMaterial,
  createCelestialHaloMaterial,
  createEnergyWaveMaterial,
  createFilamentPointsMaterial,
  createInnerCoreMaterial,
  createOuterSphereRimMaterial,
} from './orbShaders';
import { createRadialGlowTexture } from './proceduralTextures';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();

export interface SacredSceneCallbacks {
  onOrbClick?: () => void;
  onOrbHoverChange?: (hovered: boolean) => void;
  onContextLost?: () => void;
}

export class SacredChamberScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private orbGroup: THREE.Group;
  private haloBillboard: THREE.Mesh;
  private orbHitProxy: THREE.Mesh;
  private energyWaveMesh: THREE.Mesh;
  private orbitingDust: THREE.Points;
  private corePointLight: THREE.PointLight;

  private causticVeilMaterial: THREE.ShaderMaterial;
  private outerRimMaterial: THREE.ShaderMaterial;
  private filamentPointsMaterial: THREE.ShaderMaterial;
  private innerCoreMaterial: THREE.ShaderMaterial;
  private haloMaterial: THREE.ShaderMaterial;
  private energyWaveMaterial: THREE.ShaderMaterial;

  private disposables: Array<{ dispose: () => void }> = [];
  private callbacks: SacredSceneCallbacks;

  private frameId = 0;
  private disposed = false;
  private loopRunning = false;
  private lastTimestamp = performance.now();
  private elapsedSeconds = 0;
  private filamentPhase = 0;
  private activationIntensity = 0;

  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerDamped = new THREE.Vector2(0, 0);
  private orbHovered = false;
  private reducedMotion = false;

  private stage: KudurPhase = 'landing';
  private waveTriggerElapsed = -1;

  // Camera state damped smoothly between landing and entering
  private camPos = new THREE.Vector3(0, 0, 6.25);
  private camLook = new THREE.Vector3(0, -0.04, 0);

  constructor(
    container: HTMLElement,
    initialStage: KudurPhase,
    callbacks: SacredSceneCallbacks = {},
  ) {
    this.container = container;
    this.stage = initialStage;
    this.callbacks = callbacks;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.isSoftwareGl = SacredChamberScene.detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    const pixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('data-testid', 'sacred-chamber-canvas');
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    const bgHex = 0x050505;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, 0.085);

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 80);

    if (initialStage !== 'landing' && initialStage !== 'entering') {
      this.camPos.set(0, 0, 1.35);
      this.camLook.set(0, 0, 0);
    } else {
      this.camPos.set(0, 0, 6.25);
      this.camLook.set(0, -0.04, 0);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Studio environment reflection for translucent amber shell
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();
    this.disposables.push(envTarget);

    // Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x273552, 0x060403, 0.48);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffdca3, 1.35);
    keyLight.position.set(3.8, 5.2, 4.0);
    this.scene.add(keyLight);

    this.corePointLight = new THREE.PointLight(0xf3a334, 2.4, 14, 1.7);
    this.corePointLight.position.set(0, 0, 0);
    this.scene.add(this.corePointLight);

    // Build Composite Hero Orb Group (7 coordinated parts)
    this.orbGroup = new THREE.Group();
    this.scene.add(this.orbGroup);

    // 1. Halo billboard behind the orb
    this.haloMaterial = createCelestialHaloMaterial();
    const haloGeo = new THREE.PlaneGeometry(5.6, 5.6);
    this.haloBillboard = new THREE.Mesh(haloGeo, this.haloMaterial);
    this.haloBillboard.position.set(0, 0, -0.4);
    this.haloBillboard.renderOrder = 0;
    this.orbGroup.add(this.haloBillboard);
    this.disposables.push(haloGeo, this.haloMaterial);

    // 2. Radiant Inner Amber Core
    const coreGeo = new THREE.SphereGeometry(0.46, 48, 36);
    this.innerCoreMaterial = createInnerCoreMaterial();
    const innerCoreMesh = new THREE.Mesh(coreGeo, this.innerCoreMaterial);
    innerCoreMesh.renderOrder = 1;
    this.orbGroup.add(innerCoreMesh);
    this.disposables.push(coreGeo, this.innerCoreMaterial);

    // 3. Translucent Molten Amber Glass Shell (restrained dark obsidian-amber tint, no bright studio reflections)
    const shellGeo = new THREE.SphereGeometry(1.38, 72, 54);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x0e0701,
      emissive: 0x0b0400,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.22,
      clearcoatRoughness: 0.35,
      envMapIntensity: 0.08,
      ior: 1.52,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
    });
    const amberShellMesh = new THREE.Mesh(shellGeo, shellMat);
    amberShellMesh.renderOrder = 2;
    this.orbGroup.add(amberShellMesh);
    this.disposables.push(shellGeo, shellMat);

    // 4. Primary Flowing Caustic Silk Veil (inward-folding filaments inside crisp sphere)
    const veilGeo = new THREE.SphereGeometry(1.41, 144, 112);
    this.causticVeilMaterial = createCausticVeilMaterial();
    const causticVeilMesh = new THREE.Mesh(veilGeo, this.causticVeilMaterial);
    causticVeilMesh.renderOrder = 3;
    this.orbGroup.add(causticVeilMesh);
    this.disposables.push(veilGeo, this.causticVeilMaterial);

    // 4b. Crisp Circular Outer Golden Rim Shell (keeps orb perimeter pure & spherical)
    const rimGeo = new THREE.SphereGeometry(1.425, 96, 72);
    this.outerRimMaterial = createOuterSphereRimMaterial();
    const outerRimMesh = new THREE.Mesh(rimGeo, this.outerRimMaterial);
    outerRimMesh.renderOrder = 4;
    this.orbGroup.add(outerRimMesh);
    this.disposables.push(rimGeo, this.outerRimMaterial);

    // 5. Dense Fibonacci Filament Particle Lattice (20,000 stippled golden particles)
    const filamentCount = 20000;
    const filamentGeo = new THREE.BufferGeometry();
    const fibPos = generateFibonacciSpherePoints(filamentCount);
    const seeds = new Float32Array(filamentCount);
    for (let i = 0; i < filamentCount; i++) {
      seeds[i] = (Math.sin(i * 19.37) * 43758.5453) % 1;
    }
    filamentGeo.setAttribute('position', new THREE.BufferAttribute(fibPos, 3));
    filamentGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    this.filamentPointsMaterial = createFilamentPointsMaterial(pixelRatio);
    const filamentPoints = new THREE.Points(filamentGeo, this.filamentPointsMaterial);
    filamentPoints.renderOrder = 4;
    this.orbGroup.add(filamentPoints);
    this.disposables.push(filamentGeo, this.filamentPointsMaterial);

    // 6. Delicate Orbiting Celestial Dust Motes
    const dustCount = 280;
    const dustGeo = new THREE.BufferGeometry();
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 1.62 + ((i * 0.6180339) % 1) * 1.45;
      const theta = i * 2.3999632;
      const tilt = ((i % 19) / 19 - 0.5) * 1.4;
      dustPositions[i * 3] = Math.cos(theta) * r;
      dustPositions[i * 3 + 1] = Math.sin(theta * 0.7) * tilt;
      dustPositions[i * 3 + 2] = Math.sin(theta) * r;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const glowTex = createRadialGlowTexture(64);
    const dustMat = new THREE.PointsMaterial({
      size: 0.045,
      map: glowTex,
      color: 0xf6c768,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.orbitingDust = new THREE.Points(dustGeo, dustMat);
    this.orbitingDust.renderOrder = 5;
    this.orbGroup.add(this.orbitingDust);
    this.disposables.push(dustGeo, dustMat, glowTex);

    // 7. Expanding Luminous Energy Wave Sphere
    const waveGeo = new THREE.SphereGeometry(1.42, 64, 48);
    this.energyWaveMaterial = createEnergyWaveMaterial();
    this.energyWaveMesh = new THREE.Mesh(waveGeo, this.energyWaveMaterial);
    this.energyWaveMesh.visible = false;
    this.energyWaveMesh.renderOrder = 6;
    this.orbGroup.add(this.energyWaveMesh);
    this.disposables.push(waveGeo, this.energyWaveMaterial);

    // Dedicated Layer-1 Raycast Proxy Sphere for Orb Interaction
    const proxyGeo = new THREE.SphereGeometry(1.52, 24, 18);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
    this.orbHitProxy = new THREE.Mesh(proxyGeo, proxyMat);
    this.orbHitProxy.layers.set(1);
    this.orbGroup.add(this.orbHitProxy);
    this.disposables.push(proxyGeo, proxyMat);

    // Event bindings
    this.bindEvents(canvas);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private static detectSoftwareWebGL(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) ?? '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private bindEvents(canvas: HTMLCanvasElement): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('click', this.handleCanvasClick);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pr);
    this.filamentPointsMaterial.uniforms.uPixelRatio.value = pr;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    this.pointerTarget.set(
      THREE.MathUtils.clamp(nx, -1, 1),
      THREE.MathUtils.clamp(ny, -1, 1),
    );

    if (this.stage === 'landing') {
      _pointerNdc.set(nx, ny);
      _raycaster.layers.set(1);
      _raycaster.setFromCamera(_pointerNdc, this.camera);
      const hits = _raycaster.intersectObject(this.orbHitProxy, false);
      const nowHovered = hits.length > 0;
      if (nowHovered !== this.orbHovered) {
        this.orbHovered = nowHovered;
        this.renderer.domElement.style.cursor = nowHovered ? 'pointer' : 'default';
        this.callbacks.onOrbHoverChange?.(nowHovered);
      }
    } else if (this.orbHovered) {
      this.orbHovered = false;
      this.renderer.domElement.style.cursor = 'default';
      this.callbacks.onOrbHoverChange?.(false);
    }
  };

  private handleCanvasClick = (e: MouseEvent): void => {
    if (this.stage !== 'landing') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    _pointerNdc.set(nx, ny);
    _raycaster.layers.set(1);
    _raycaster.setFromCamera(_pointerNdc, this.camera);
    const hits = _raycaster.intersectObject(this.orbHitProxy, false);
    if (hits.length > 0) {
      this.callbacks.onOrbClick?.();
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  public setStage(nextStage: KudurPhase): void {
    this.stage = nextStage;
    if (nextStage !== 'landing' && this.orbHovered) {
      this.orbHovered = false;
      this.renderer.domElement.style.cursor = 'default';
      this.callbacks.onOrbHoverChange?.(false);
    }

    const active = nextStage === 'landing' || nextStage === 'entering';
    if (active && !this.loopRunning && !this.disposed) {
      this.startLoop();
    } else if (!active) {
      this.orbGroup.visible = false;
      this.renderer.render(this.scene, this.camera);
    }
  }

  public triggerEnergyWave(): void {
    this.waveTriggerElapsed = 0;
    this.energyWaveMesh.visible = true;
  }

  private startLoop(): void {
    if (this.loopRunning || this.disposed) return;
    const active = this.stage === 'landing' || this.stage === 'entering';
    if (!active) {
      this.orbGroup.visible = false;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.loopRunning = true;
    this.lastTimestamp = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const stillActive = this.stage === 'landing' || this.stage === 'entering';
      if (!stillActive) {
        this.loopRunning = false;
        this.orbGroup.visible = false;
        this.renderer.render(this.scene, this.camera);
        return;
      }

      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      // Render first frame synchronously then pace subsequent frames with afterDraw
      this.update(0.016);
      this.renderer.render(this.scene, this.camera);
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    const motionFactor = this.reducedMotion ? 0.15 : 1.0;
    this.elapsedSeconds += dt * motionFactor;

    const targetActivation = this.stage === 'entering' ? 1.0 : 0.0;
    this.activationIntensity = dampValue(this.activationIntensity, targetActivation, 3.2, dt);

    // Smoothly accelerate golden filament flow during orb activation without phase snapping
    const filamentSpeedMultiplier = 1.0 + this.activationIntensity * 3.4;
    this.filamentPhase += dt * motionFactor * filamentSpeedMultiplier;

    // Damped cursor responsiveness
    this.pointerDamped.x = dampValue(this.pointerDamped.x, this.pointerTarget.x, 4.5, dt);
    this.pointerDamped.y = dampValue(this.pointerDamped.y, this.pointerTarget.y, 4.5, dt);

    // Slow breathing scale
    const breath = computeBreathingScale(this.elapsedSeconds, 6.4, this.reducedMotion ? 0.004 : 0.022);

    // Energy wave envelope
    let waveIntensity = 0;
    if (this.waveTriggerElapsed >= 0) {
      this.waveTriggerElapsed += dt;
      const env = evaluateEnergyWave(this.waveTriggerElapsed, 1.35);
      if (env.active) {
        waveIntensity = env.intensity;
        this.energyWaveMesh.scale.setScalar(env.radius);
        this.energyWaveMaterial.uniforms.uIntensity.value = env.intensity;
        this.energyWaveMaterial.uniforms.uProgress.value = env.progress;
      } else {
        this.waveTriggerElapsed = -1;
        this.energyWaveMesh.visible = false;
        this.energyWaveMaterial.uniforms.uIntensity.value = 0;
      }
    }

    // Update orb shader uniforms
    this.causticVeilMaterial.uniforms.uTime.value = this.filamentPhase;
    this.causticVeilMaterial.uniforms.uPointer.value.copy(this.pointerDamped);
    this.causticVeilMaterial.uniforms.uBreath.value = breath;
    this.causticVeilMaterial.uniforms.uWaveIntensity.value = waveIntensity;
    this.causticVeilMaterial.uniforms.uActivationIntensity.value = this.activationIntensity;

    this.outerRimMaterial.uniforms.uBreath.value = breath;
    this.outerRimMaterial.uniforms.uWaveIntensity.value = waveIntensity;
    this.outerRimMaterial.uniforms.uActivationIntensity.value = this.activationIntensity;

    this.filamentPointsMaterial.uniforms.uTime.value = this.filamentPhase;
    this.filamentPointsMaterial.uniforms.uPointer.value.copy(this.pointerDamped);
    this.filamentPointsMaterial.uniforms.uBreath.value = breath;
    this.filamentPointsMaterial.uniforms.uWaveIntensity.value = waveIntensity;

    this.innerCoreMaterial.uniforms.uTime.value = this.filamentPhase;
    this.innerCoreMaterial.uniforms.uPulse.value = 0.92 + (breath - 1.0) * 6.0;
    this.innerCoreMaterial.uniforms.uWaveIntensity.value = waveIntensity;
    this.innerCoreMaterial.uniforms.uActivationIntensity.value = this.activationIntensity;

    this.haloMaterial.uniforms.uBreath.value = breath;
    this.haloMaterial.uniforms.uWaveIntensity.value = waveIntensity + this.activationIntensity * 0.45;

    // Subtle rotation & cursor tilt of the orb assembly
    const hoverLift = this.orbHovered ? 0.06 : 0;
    this.orbGroup.rotation.y = this.filamentPhase * 0.08 + this.pointerDamped.x * 0.22;
    this.orbGroup.rotation.x = Math.sin(this.elapsedSeconds * 0.21) * 0.06 - this.pointerDamped.y * 0.18;
    this.orbGroup.position.y = dampValue(
      this.orbGroup.position.y,
      Math.sin(this.elapsedSeconds * 0.7) * 0.045 + hoverLift,
      5,
      dt,
    );

    // Orbiting celestial dust drift
    this.orbitingDust.rotation.y = -this.filamentPhase * 0.06;
    this.orbitingDust.rotation.z = Math.sin(this.elapsedSeconds * 0.14) * 0.12;

    // Core point light surge during wave
    this.corePointLight.intensity = 2.4 + (breath - 1.0) * 14.0 + waveIntensity * 5.2 + this.activationIntensity * 2.0;

    // Orb visibility fades gracefully once past entering
    this.orbGroup.visible = this.stage === 'landing' || this.stage === 'entering';

    // Camera transition: centered orb on landing, smooth glide forward into the orb on entering
    if (this.stage === 'landing') {
      _vec3A.set(this.pointerDamped.x * 0.16, this.pointerDamped.y * 0.12, 6.25);
      _vec3B.set(0, -0.04, 0);
    } else if (this.stage === 'entering') {
      _vec3A.set(this.pointerDamped.x * 0.08, this.pointerDamped.y * 0.06, 1.85);
      _vec3B.set(0, 0, 0);
    } else {
      _vec3A.set(0, 0, 1.35);
      _vec3B.set(0, 0, 0);
    }

    const camLambda = this.stage === 'entering' ? 2.8 : 3.6;
    this.camPos.x = dampValue(this.camPos.x, _vec3A.x, camLambda, dt);
    this.camPos.y = dampValue(this.camPos.y, _vec3A.y, camLambda, dt);
    this.camPos.z = dampValue(this.camPos.z, _vec3A.z, camLambda, dt);

    this.camLook.x = dampValue(this.camLook.x, _vec3B.x, camLambda, dt);
    this.camLook.y = dampValue(this.camLook.y, _vec3B.y, camLambda, dt);
    this.camLook.z = dampValue(this.camLook.z, _vec3B.z, camLambda, dt);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Keep halo billboard facing camera
    this.haloBillboard.quaternion.copy(this.camera.quaternion);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('click', this.handleCanvasClick);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);

    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables = [];

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
