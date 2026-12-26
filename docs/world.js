import * as T from './lib/three.module.min.js';
import { clamp } from './track.js?v=2.1';
import { riders, altitude, paceBoost } from './race.js?v=2.1';
import { makeBike, CHASE_ONLY, REAR_ONLY } from './bike.js?v=2.3';
import { createCity } from './city.js?v=2.3';
import { Lighting } from './lighting.js?v=2.3.1';
import { createItems } from './pickups.js?v=2.1';

export class World {
  constructor(canvas) {
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.small = matchMedia('(pointer:coarse)').matches;
    this.renderer = new T.WebGLRenderer({ canvas, alpha: false, powerPreference: 'high-performance' });
    this.camera = new T.PerspectiveCamera(61, 1, 0.12, 1300);
    this.rear = new T.PerspectiveCamera(38, 3.54, 0.12, 1300);
    this.camera.layers.enable(CHASE_ONLY);
    this.rear.layers.enable(REAR_ONLY);
    this.city = new T.Group();
    const scene = (this.scene = new T.Scene());
    scene.add(this.city);
    scene.fog = new T.FogExp2(0x794e78, 0.0049);
    scene.background = new T.Color(0x221f4b);
    this.lights = new Lighting(this.renderer, scene, this.small);
    const sun = new T.DirectionalLight(0xffceac, 2.65);
    sun.position.set(30, 60, -90);
    const fill = new T.DirectionalLight(0xfe6d96, 1.1);
    fill.position.set(-38, 55, 47);
    scene.add(sun, fill, new T.HemisphereLight(0xd9e4ff, 0xa47c9a, 1.55));
    this.bikes = riders.map(([, color]) => makeBike(scene, color));
    this.items = createItems(scene);
    this.resize();
  }
  reset(track) {
    this.speedZoom = this.roll = this.steer = 0;
    if (this.current === track.level) return;
    this.disposeCity?.();
    this.disposeCity = createCity(this.city, track, this.lights.road);
    this.current = track.level;
  }
  resize() {
    const ratio = Math.min(
      window.devicePixelRatio,
      1.75,
      Math.sqrt((this.small ? 1350000 : 3000000) / (innerWidth * innerHeight)),
    );
    // Do not reallocate the drawing buffer between the warm-up frame and "go".
    if (this.width === innerWidth && this.height === innerHeight && this.renderer.getPixelRatio() === ratio)
      return;
    this.width = innerWidth;
    this.height = innerHeight;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    const { width, height } = this.renderer.domElement;
    this.lights.resize(width, height);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }
  draw(r, dt, particles, rear = false) {
    const b = r.player,
      cam = this.camera,
      { track } = r;
    for (const bike of r.bikes) this.bikes[bike.id](bike, b, track);
    this.items(r, particles);
    const f = track.at(b.d);
    const speed = b.v / 101;
    const steady = this.reduced.matches;
    this.speedZoom += ((paceBoost(b) ? 8 : 0) + speed * 6 - this.speedZoom) * (1 - Math.exp(-dt * 5));
    this.roll += (b.lean * 0.039 + f.bank * 0.22 - this.roll) * (1 - Math.exp(-dt * 5));
    this.steer += (b.vx * 0.049 - this.steer) * (1 - Math.exp(-dt * 6));
    const narrow = Math.max(0, 1 - cam.aspect);
    const x = clamp(b.x - this.steer, -8.1, 8.1);
    const shake = particles && !steady ? b.hit * 0.14 : 0;
    const h = altitude(b);
    cam.position.copy(track.point(b.d - 5.8 - narrow * 3.4, x, 2.79 + narrow * 0.78 + speed * 0.48 + h * 0.8 + Math.random() * shake));
    const aim = track.point(
      b.d + 11 + 10 * speed,
      b.x * (0.84 - 0.22 * speed) + 0.19 * this.steer,
      0.52 + h * 0.31 + Math.random() * shake,
    );
    cam.fov = 59 + (steady ? 3 : this.speedZoom) + narrow * 16;
    cam.up.set(0, 1, 0);
    cam.lookAt(aim);
    if (!steady) cam.rotateZ(this.roll);
    cam.updateProjectionMatrix();
    this.lights.render(this.scene, cam, track, b, particles && !steady ? Math.max(0, (speed - 0.58) * 1.6) : 0);
    if (rear) {
      const width = Math.floor(Math.min(innerWidth * 0.36, innerHeight * 0.44)),
        height = Math.round(width / 3.54);
      const renderer = this.renderer;
      const side = Math.round((innerWidth - width) / 2),
        bottom = Math.floor(innerHeight * 0.968) - height;
      // Centre the mirror on the rider and flip the texture left to right.
      this.rear.position.copy(track.point(b.d + 0.45, b.x * 0.96, 2.45 + h * 0.55));
      this.rear.lookAt(track.point(b.d - 15, b.x * 0.8, 0.48));
      renderer.setRenderTarget(this.lights.rearView);
      this.lights.road.uniforms.reflectionStrength.value = 0;
      renderer.render(this.scene, this.rear);
      this.lights.road.uniforms.reflectionStrength.value = 1;
      renderer.setRenderTarget(null);
      renderer.setViewport(side, bottom, width, height);
      renderer.setScissor(side, bottom, width, height);
      renderer.setScissorTest(true);
      renderer.render(this.lights.flip, this.lights.postCamera);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, innerWidth, innerHeight);
    }
  }
}
