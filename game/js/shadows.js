// Two sun shadow maps: a sharp one that follows the car, and one for the whole circuit drawn once.
import * as THREE from 'three';
import { U } from './core.js';
const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
export const NEAR_CAST = 1, FAR_CAST = 3;
export class Shadows {
  constructor(r) { this.r = r; this.cam = new THREE.OrthographicCamera(); this.base = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.size = 0; this.off = new THREE.Vector3(); }
  make(s) { const t = new THREE.WebGLRenderTarget(s, s, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const d = new THREE.DepthTexture(s, s, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; t.depthTexture = d; return t; }
  resize(near, far) { if (this.size === near + far) return false; this.size = near + far; this.t0?.dispose(); this.t1?.dispose(); this.t0 = this.make(near); this.t1 = this.make(far); U.uSh0.value = this.t0.depthTexture; U.uSh1.value = this.t1.depthTexture; U.uShT.value.x = 1 / near; U.uShT.value.y = 1 / far; return true; }
  add(o, stat = true, near = true) { o.traverse(m => { if (m.isMesh) { if (near) m.layers.enable(NEAR_CAST); if (stat) m.layers.enable(FAR_CAST); } }); }
  draw(scene, target, layer, c, hw, hh, depth, mat) {
    const r = this.r, cam = this.cam, s = U.uSun.value; cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.near = 1; cam.far = depth * 2; cam.up.set(0, 1, 0);
    cam.position.copy(c).addScaledVector(s, depth); cam.lookAt(c); cam.updateMatrixWorld();
    // snap to whole texels so edges do not crawl
    const q = new THREE.Vector3().copy(c).applyMatrix4(cam.matrixWorldInverse), tx = 2 * hw / target.width, o = new THREE.Vector3(0, 0, 0).applyMatrix4(cam.matrixWorldInverse); const ax = ((o.x % tx) + tx) % tx, ay = ((o.y % tx) + tx) % tx;
    cam.position.addScaledVector(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), ax).addScaledVector(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), ay); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); cam.layers.set(layer);
    mat.multiplyMatrices(BIAS, cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const sw = []; scene.traverseVisible(m => { if (m.isMesh && m.layers.isEnabled(layer)) { sw.push(m, m.material); m.material = m.userData.dm || this.base; } });
    const bg = scene.background, env = scene.environment; scene.background = null; scene.environment = null; r.setRenderTarget(target); r.clear(); r.render(scene, cam); scene.background = bg; scene.environment = env;
    for (let i = 0; i < sw.length; i += 2) sw[i].material = sw[i + 1]; r.setRenderTarget(null);
  }
  near(scene, c, rad) { U.uShT.value.z = rad / this.t0.width * 3.2; this.draw(scene, this.t0, NEAR_CAST, c, rad, rad, 220, U.uShM0.value); }
  far(scene, b) { const c = new THREE.Vector3((b.x0 + b.x1) / 2, 25, (b.z0 + b.z1) / 2), R = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 * .93; U.uShT.value.w = R / this.t1.width * 2.6; this.draw(scene, this.t1, FAR_CAST, c, R, R, 2200, U.uShM1.value); }
}
