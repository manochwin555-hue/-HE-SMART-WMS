import * as THREE from 'three';

export interface SearchHighlight3DResources {
  boxMat: THREE.MeshStandardMaterial;
  edgeMat: THREE.LineBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
  beaconTexture: THREE.CanvasTexture;
  beaconMat: THREE.SpriteMaterial;
  dispose: () => void;
}

export interface SearchMarkerTarget {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotZ?: number;
  labelText?: string;
}

function createFloatingPinTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, 160, 160);

    // Outer emerald neon glow aura
    const grad = ctx.createRadialGradient(80, 68, 12, 80, 68, 72);
    grad.addColorStop(0, 'rgba(52, 211, 153, 0.92)');
    grad.addColorStop(0.55, 'rgba(16, 185, 129, 0.42)');
    grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(80, 68, 72, 0, Math.PI * 2);
    ctx.fill();

    // Map Pin Drop Silhouette
    ctx.save();
    ctx.beginPath();
    ctx.arc(80, 58, 34, Math.PI * 0.85, Math.PI * 2.15, false);
    ctx.quadraticCurveTo(106, 94, 80, 134);
    ctx.quadraticCurveTo(54, 94, 48, 72);
    ctx.closePath();
    ctx.fillStyle = '#10B981';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ECFDF5';
    ctx.stroke();
    ctx.restore();

    // Inner bright search-target diamond / circle core
    ctx.beginPath();
    ctx.arc(80, 58, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(80, 58, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#065F46';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared resources for highlighting matched cargo blocks in Three.js scenes:
 * - High-contrast emerald-lime box fill
 * - Glowing bright mint border wireframe
 * - Pulsing halo ring
 * - Floating locator pin sprite
 */
export function createSearchHighlight3DResources(): SearchHighlight3DResources {
  const boxMat = new THREE.MeshStandardMaterial({
    color: '#10B981',
    emissive: '#34D399',
    emissiveIntensity: 0.72,
    roughness: 0.25,
    metalness: 0.3,
  });

  const edgeMat = new THREE.LineBasicMaterial({
    color: '#A7F3D0',
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
  });

  const haloMat = new THREE.MeshBasicMaterial({
    color: '#34D399',
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const beaconTexture = createFloatingPinTexture();
  const beaconMat = new THREE.SpriteMaterial({
    map: beaconTexture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  return {
    boxMat,
    edgeMat,
    haloMat,
    beaconTexture,
    beaconMat,
    dispose: () => {
      boxMat.dispose();
      edgeMat.dispose();
      haloMat.dispose();
      beaconMat.dispose();
      beaconTexture.dispose();
    },
  };
}

/**
 * Safely disposes child geometries inside the dedicated searchHighlightGroup.
 */
export function clearSearchHighlightGroup(group: THREE.Group): void {
  const toDisposeGeos: THREE.BufferGeometry[] = [];
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh || (obj as THREE.LineSegments).isLineSegments) {
      const geo = (obj as THREE.Mesh).geometry;
      if (geo) toDisposeGeos.push(geo);
    }
  });
  group.clear();
  toDisposeGeos.forEach((g) => g.dispose());
}

/**
 * Adds glowing wireframe box + top halo ring + floating pin beacon sprite for a matched 3D slot.
 * Pass `boxCenterY` as the world Y center of the highlighted cargo box, and `boxHeight` as its height.
 */
export function addSearchMatchMarkerToGroup(
  group: THREE.Group,
  resources: SearchHighlight3DResources,
  opts: {
    x: number;
    boxCenterY: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotZ?: number;
    beaconScale?: number;
    beaconLift?: number;
  }
): void {
  const {
    x,
    boxCenterY,
    z,
    w,
    h,
    d,
    rotZ = 0,
    beaconScale = 1.05,
    beaconLift = 0.85,
  } = opts;

  const markerGrp = new THREE.Group();
  markerGrp.position.set(x, boxCenterY, z);
  if (rotZ !== 0) markerGrp.rotation.z = rotZ;

  // 1. Glowing outer wireframe around the matched cargo box
  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.08, h + 0.08, d + 0.08));
  const edgeLines = new THREE.LineSegments(edgeGeo, resources.edgeMat);
  markerGrp.add(edgeLines);

  // 2. Pulsing halo ring hovering around the base/top
  const ringRadius = Math.max(w, d) * 0.62;
  const ringGeo = new THREE.RingGeometry(ringRadius * 0.78, ringRadius, 28);
  const ringMesh = new THREE.Mesh(ringGeo, resources.haloMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = h / 2 + 0.06;
  ringMesh.userData.isHaloRing = true;
  markerGrp.add(ringMesh);

  // 3. Floating 3D Pin Beacon Sprite above the block
  const sprite = new THREE.Sprite(resources.beaconMat);
  const baseY = h / 2 + beaconLift;
  sprite.position.set(0, baseY, 0);
  sprite.scale.set(beaconScale, beaconScale, 1);
  sprite.renderOrder = 25;
  sprite.userData.isFloatingBeacon = true;
  sprite.userData.baseY = baseY;
  markerGrp.add(sprite);

  group.add(markerGrp);
}

/**
 * Animates glowing edges, pulsing rings, and floating pins smoothly inside requestAnimationFrame.
 */
export function animateSearchHighlightGroup(group: THREE.Group, elapsedTime: number): void {
  if (!group || group.children.length === 0) return;

  const bobOffset = Math.sin(elapsedTime * 4.2) * 0.14;
  const haloScale = 1 + Math.sin(elapsedTime * 4.2) * 0.09;

  group.traverse((obj) => {
    if (obj.userData?.isFloatingBeacon && typeof obj.userData.baseY === 'number') {
      obj.position.y = obj.userData.baseY + bobOffset;
    } else if (obj.userData?.isHaloRing) {
      obj.scale.set(haloScale, haloScale, 1);
    }
  });
}
