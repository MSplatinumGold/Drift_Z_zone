import * as THREE from 'three';

const MAX_MARKS = 450;

function createSkidAlphaTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 128);
  // Мягкие края протектора, чтобы след выглядел резиной, а не прямоугольником
  const gx = ctx.createLinearGradient(0, 0, 64, 0);
  gx.addColorStop(0, 'rgba(255,255,255,0)');
  gx.addColorStop(0.18, 'rgba(255,255,255,0.85)');
  gx.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  gx.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  gx.addColorStop(0.82, 'rgba(255,255,255,0.85)');
  gx.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, 64, 128);

  const gy = ctx.createLinearGradient(0, 0, 0, 128);
  gy.addColorStop(0, 'rgba(0,0,0,0)');
  gy.addColorStop(0.2, 'rgba(0,0,0,1)');
  gy.addColorStop(0.8, 'rgba(0,0,0,1)');
  gy.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = gy;
  ctx.fillRect(0, 0, 64, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Пул следов от шин (InstancedMesh).
 * По требованию пользователя следы рисуются ТОЛЬКО при торможении
 * либо при езде не по обычному асфальту / грунту.
 */
export class SkidmarkSystem {
  mesh: THREE.InstancedMesh;
  private geo: THREE.PlaneGeometry;
  private tex: THREE.CanvasTexture;
  private mat: THREE.MeshBasicMaterial;
  private cursor = 0;
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.geo = new THREE.PlaneGeometry(0.28, 1.05);
    this.geo.rotateX(-Math.PI / 2);
    this.tex = createSkidAlphaTexture();
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.tex,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, MAX_MARKS);
    this.mesh.frustumCulled = false;

    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.set(0.001, 0.001, 0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX_MARKS; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.color.setHex(0x181a1f));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  addMark(x: number, y: number, z: number, yawRad: number, hexColor: string, width = 0.24): void {
    this.dummy.position.set(x, y + 0.016, z);
    this.dummy.rotation.set(0, yawRad, 0);
    this.dummy.scale.set(width / 0.28, 1, 1);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(this.cursor, this.dummy.matrix);
    this.color.set(hexColor);
    this.mesh.setColorAt(this.cursor, this.color);
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.cursor = (this.cursor + 1) % MAX_MARKS;
  }

  clear(): void {
    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.set(0.001, 0.001, 0.001);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX_MARKS; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.tex.dispose();
    this.mat.dispose();
  }
}
