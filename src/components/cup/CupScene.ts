/**
 * The procedural 3D cup of the guided mode (handoff § 3D cup). How it moves: lib/cup.ts.
 */
import * as THREE from "three";
import { stepEase, stepSpring, type Spring } from "@/lib/cup";

export interface CupTarget {
  fill: number; // 0–100
  crema: number; // 0–1
  chocolate: number; // 0–1
}

/** The mockup's light intensities are in three's legacy units; today's physical ones are π times that. */
const LEGACY = Math.PI;
const BOTTOM = 0.07; // liquid floor (inner profile start)
const TOP = 0.8; // 100 % fill height

function token(name: string, fallback: string): THREE.Color {
  const v =
    typeof document !== "undefined"
      ? getComputedStyle(document.documentElement).getPropertyValue(name).trim()
      : "";
  return new THREE.Color(v || fallback);
}

export class CupScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private all = new THREE.Group();
  private cup = new THREE.Group();
  private liquid: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshPhysicalMaterial>;
  private chocolate: THREE.Mesh;
  private inner: THREE.Vector2[];
  private coffee: THREE.Color;
  private crema: THREE.Color;

  private target: CupTarget = { fill: 0, crema: 0, chocolate: 0 };
  private level: Spring = { value: BOTTOM, velocity: 0 };
  private cremaMix = 0;
  private chocMix = 0;
  private builtLevel = -1;

  private reducedMotion: boolean;
  private raf = 0;
  private paused = false;
  private shown = false;
  private last = 0;
  private t = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, { reducedMotion }: { reducedMotion: boolean }) {
    this.reducedMotion = reducedMotion;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = renderer;

    const { clientWidth: w, clientHeight: h } = canvas;
    this.camera = new THREE.PerspectiveCamera(26, (w || 390) / (h || 281), 0.1, 100);
    // ~38° above the rim, not the handoff's ~20°: from there the rim hides the coffee below half
    // full, and the chocolate entirely.
    this.camera.position.set(2.5, 5.4, 6.2);
    this.camera.lookAt(0.05, 0.36, 0);

    this.scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8a7a68, 0.8 * LEGACY));
    const key = new THREE.DirectionalLight(0xffffff, 1.6 * LEGACY);
    key.position.set(3, 6, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffd2b8, 0.7 * LEGACY);
    rim.position.set(-4, 2, -3);
    this.scene.add(rim);
    const spec = new THREE.PointLight(0xffffff, 0.5 * LEGACY, 12, 1);
    spec.position.set(-1.5, 2.5, 3);
    this.scene.add(spec);

    const glaze = new THREE.MeshPhysicalMaterial({
      color: token("--glaze", "#e8492a"),
      roughness: 0.28,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      side: THREE.DoubleSide,
    });
    const ceramic = new THREE.MeshPhysicalMaterial({
      color: token("--paper-raised", "#f6f1e8"),
      roughness: 0.3,
      clearcoat: 0.8,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
    });

    // Cup body: quarter-ellipse bowl + rounded lip; inner wall 0.05 inwards.
    const V = (x: number, y: number) => new THREE.Vector2(x, y);
    const N = 18;
    const H = Math.PI / 2;
    const outer = [V(0, 0), V(0.34, 0), V(0.38, 0.015)];
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * H;
      outer.push(V(0.38 + 0.46 * Math.sin(a), 0.82 * (1 - Math.cos(a))));
    }
    outer.push(V(0.845, 0.845), V(0.832, 0.868), V(0.81, 0.872), V(0.792, 0.856));
    const inner: THREE.Vector2[] = [];
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * H;
      inner.push(V(0.33 + 0.46 * Math.sin(a), 0.07 + 0.78 * (1 - Math.cos(a))));
    }
    this.inner = inner;

    const body = new THREE.Mesh(new THREE.LatheGeometry(outer, 96), glaze);
    body.castShadow = true;
    this.cup.add(body);
    this.cup.add(new THREE.Mesh(new THREE.LatheGeometry([V(0, 0.07), ...inner], 96), ceramic));

    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.065, 32, 64, Math.PI * 1.2),
      glaze,
    );
    handle.rotation.z = (-Math.PI * 1.2) / 2;
    handle.scale.set(1, 1.1, 1);
    handle.position.set(0.86, 0.5, 0);
    handle.castShadow = true;
    this.cup.add(handle);

    this.chocolate = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.1, 0.2),
      new THREE.MeshPhysicalMaterial({
        color: token("--chocolate", "#3b2314"),
        roughness: 0.45,
        clearcoat: 0.3,
      }),
    );
    // On the flat bottom, towards the far wall (away from the camera) so the rim does not hide it.
    this.chocolate.position.set(-0.18, 0.12, -0.13);
    this.chocolate.rotation.y = 0.5;
    this.chocolate.visible = false;
    this.cup.add(this.chocolate);

    this.coffee = token("--coffee", "#3e1e0c");
    this.crema = token("--crema", "#c98848");
    this.liquid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 0.01, 96),
      new THREE.MeshPhysicalMaterial({
        color: this.coffee.clone(),
        roughness: 0.15,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
      }),
    );
    this.liquid.visible = false;
    this.cup.add(this.liquid);

    const saucer = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          V(0, -0.06),
          V(0.6, -0.06),
          V(1.05, -0.01),
          V(1.2, 0.08),
          V(1.23, 0.11),
          V(1.18, 0.11),
          V(1.03, 0.04),
          V(0.6, 0.0),
          V(0, 0.0),
        ],
        96,
      ),
      new THREE.MeshPhysicalMaterial({
        color: token("--saucer", "#fbf8f2"),
        roughness: 0.35,
        clearcoat: 0.7,
        side: THREE.DoubleSide,
      }),
    );
    saucer.receiveShadow = true;
    saucer.castShadow = true;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.ShadowMaterial({ opacity: 0.16 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.07;
    ground.receiveShadow = true;

    this.all.add(this.cup, saucer);
    this.all.rotation.y = -0.55;
    this.scene.add(this.all, ground);

    this.resize(w, h); // starts the frames, if the canvas is on screen
  }

  /** Inner wall radius at height y (linear between profile points). */
  private innerRadius(y: number): number {
    const p = this.inner;
    if (y <= p[0].y) return p[0].x;
    for (let k = 1; k < p.length; k++) {
      if (y <= p[k].y) {
        const a = (y - p[k - 1].y) / (p[k].y - p[k - 1].y);
        return p[k - 1].x + a * (p[k].x - p[k - 1].x);
      }
    }
    return p[p.length - 1].x;
  }

  setTarget(target: CupTarget) {
    this.target = target;
    this.wake();
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced;
    if (reduced) this.all.rotation.y = -0.55;
    if (reduced) this.cup.position.y = 0;
    this.wake();
  }

  /**
   * The canvas's box, 0 × 0 when it is not displayed (a computer hides the app: DesktopGate).
   * Nothing is drawn then: frames that never reach the screen are not held to its pace, so they
   * pile up in the browser's GPU process, which every page shares, and the other pages wait.
   */
  resize(width: number, height: number) {
    this.shown = width > 0 && height > 0;
    if (!this.shown) {
      this.hold();
      return;
    }
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.wake();
  }

  /** Holds the last frame drawn: while leaving the screen, the main thread is the transition's. */
  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) this.hold();
    else this.wake();
  }

  private hold() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private wake() {
    if (!this.raf && !this.disposed && !this.paused && this.shown) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (this.disposed || this.paused) return;
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    this.t += dt;

    const goal = BOTTOM + ((TOP - BOTTOM) * this.target.fill) / 100;
    if (this.reducedMotion) {
      this.level = { value: goal, velocity: 0 };
      this.cremaMix = this.target.crema;
      this.chocMix = this.target.chocolate;
    } else {
      this.level = stepSpring(this.level, goal, dt);
      // Whatever the step asks, the coffee stays between the bottom and the brim.
      if (this.level.value > TOP || this.level.value < BOTTOM) {
        this.level = { value: Math.min(TOP, Math.max(BOTTOM, this.level.value)), velocity: 0 };
      }
      this.cremaMix = stepEase(this.cremaMix, this.target.crema, 0.05, dt);
      this.chocMix = stepEase(this.chocMix, this.target.chocolate, 0.06, dt);
      this.all.rotation.y = -0.55 + Math.sin(this.t * 0.6) * 0.18;
      this.cup.position.y = Math.sin(this.t * 1.3) * 0.02;
    }

    // Liquid: a cylinder rebuilt when its level moves, radius read from the inner wall.
    const level = this.level.value;
    const h = level - BOTTOM;
    this.liquid.visible = h > 0.01;
    if (this.liquid.visible && Math.abs(level - this.builtLevel) > 0.0015) {
      this.liquid.geometry.dispose();
      this.liquid.geometry = new THREE.CylinderGeometry(
        this.innerRadius(level) - 0.006,
        this.innerRadius(BOTTOM + 0.02),
        h,
        96,
      );
      this.liquid.position.y = BOTTOM + h / 2;
      this.builtLevel = level;
    }
    this.liquid.material.color.copy(this.coffee).lerp(this.crema, this.cremaMix);

    const s = Math.max(0.001, this.chocMix);
    this.chocolate.scale.set(s, s, s);
    this.chocolate.visible = this.chocMix > 0.02;

    this.renderer.render(this.scene, this.camera);

    // Keep animating while swaying or until everything has settled.
    const settled =
      Math.abs(goal - level) < 1e-4 &&
      Math.abs(this.level.velocity) < 1e-4 &&
      Math.abs(this.target.crema - this.cremaMix) < 1e-3 &&
      Math.abs(this.target.chocolate - this.chocMix) < 1e-3;
    if (!this.reducedMotion || !settled) this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    this.disposed = true;
    this.hold();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const m = o.material as THREE.Material | THREE.Material[];
        (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
      }
    });
    // No forceContextLoss: under Next's Activity the same canvas is reused when the route shows again.
    this.renderer.dispose();
  }
}
