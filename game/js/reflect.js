// Planar reflections: the scene seen in a flat mirror, used by the lakes and by the polished racing line under the cars.
import * as THREE from 'three';
const BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), P = new THREE.Plane(), V = new THREE.Vector3(), Q = new THREE.Vector4(), C = new THREE.Vector4();
export class Mirror {
  constructor(layer) { this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(layer); this.M = new THREE.Matrix4(); this.rt = null; }
  draw(r, scene, cam, y, w, h, ca = 0) {
    w = Math.max(64, w | 0); h = Math.max(64, h | 0); if (!this.rt || this.rt.width !== w || this.rt.height !== h) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); }
    const c = this.cam, e = cam.matrixWorld.elements; c.position.setFromMatrixPosition(cam.matrixWorld); c.position.y = 2 * y - c.position.y; c.up.set(e[4], -e[5], e[6]); V.set(c.position.x - e[8], c.position.y + e[9], c.position.z - e[10]); c.lookAt(V); c.updateMatrixWorld();
    c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); this.M.multiplyMatrices(BIAS, c.projectionMatrix).multiply(c.matrixWorldInverse);
    // nothing below the mirror may show in it: tilt the near plane onto the surface
    P.set(V.set(0, 1, 0), -y); P.applyMatrix4(c.matrixWorldInverse); C.set(P.normal.x, P.normal.y, P.normal.z, P.constant); const m = c.projectionMatrix.elements; Q.set((Math.sign(C.x) + m[8]) / m[0], (Math.sign(C.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); C.multiplyScalar(2 / C.dot(Q)); m[2] = C.x; m[6] = C.y; m[10] = C.z + 1 - .002; m[14] = C.w;
    const bg = scene.background; scene.background = null; r.getClearColor(this.k ||= new THREE.Color()); const a = r.getClearAlpha(); r.setClearColor(0, ca); r.setRenderTarget(this.rt); r.clear(); r.render(scene, c); r.setRenderTarget(null); r.setClearColor(this.k, a); scene.background = bg; return this.rt.texture;
  }
}
