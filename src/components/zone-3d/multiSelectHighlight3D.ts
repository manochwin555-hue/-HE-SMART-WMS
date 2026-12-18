import * as THREE from 'three';

export interface MultiSelectNode3D {
  locator: string;
  x: number;
  centerY: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotZ?: number;
  markerParent?: THREE.Group;
}

export interface MultiSelectHighlight3DResources {
  unitBoxGeo: THREE.BoxGeometry;
  unitEdgesGeo: THREE.EdgesGeometry;
  ringGeo: THREE.RingGeometry;
  fillMat: THREE.MeshBasicMaterial;
  edgeMat: THREE.LineBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createMultiSelectHighlight3DResources(): MultiSelectHighlight3DResources {
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const unitEdgesGeo = new THREE.EdgesGeometry(unitBoxGeo);
  const ringGeo = new THREE.RingGeometry(0.42, 0.54, 28);

  const fillMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
  });

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  return {
    unitBoxGeo,
    unitEdgesGeo,
    ringGeo,
    fillMat,
    edgeMat,
    ringMat,
    dispose: () => {
      unitBoxGeo.dispose();
      unitEdgesGeo.dispose();
      ringGeo.dispose();
      fillMat.dispose();
      edgeMat.dispose();
      ringMat.dispose();
    },
  };
}

function createSelectionMarkerForNode(
  node: MultiSelectNode3D,
  resources: MultiSelectHighlight3DResources
): THREE.Group {
  const slotGrp = new THREE.Group();
  slotGrp.position.set(node.x, node.centerY, node.z);
  if (node.rotZ) {
    slotGrp.rotation.z = node.rotZ;
  }

  const fillMesh = new THREE.Mesh(resources.unitBoxGeo, resources.fillMat);
  fillMesh.scale.set(node.w + 0.04, node.h + 0.04, node.d + 0.04);
  fillMesh.renderOrder = 18;
  slotGrp.add(fillMesh);

  const edgeLines = new THREE.LineSegments(resources.unitEdgesGeo, resources.edgeMat);
  edgeLines.scale.set(node.w + 0.08, node.h + 0.08, node.d + 0.08);
  edgeLines.renderOrder = 19;
  slotGrp.add(edgeLines);

  const ringScale = Math.max(node.w, node.d) * 0.95;
  const ringMesh = new THREE.Mesh(resources.ringGeo, resources.ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = -node.h / 2 + 0.03;
  ringMesh.scale.set(ringScale, ringScale, 1);
  ringMesh.renderOrder = 20;
  slotGrp.add(ringMesh);

  return slotGrp;
}

export function rebuildSelectedHighlightGroup(
  group: THREE.Group | null,
  nodes: MultiSelectNode3D[],
  selectedLocators: string[],
  resources: MultiSelectHighlight3DResources | null
): void {
  if (!group || !resources) return;
  group.clear();
  if (!selectedLocators || selectedLocators.length === 0) return;

  const selectedSet = new Set(selectedLocators.map((loc) => loc.trim().toUpperCase()));

  for (const node of nodes) {
    if (!selectedSet.has(node.locator.trim().toUpperCase())) continue;
    group.add(createSelectionMarkerForNode(node, resources));
  }
}

export function clearParentedSelectedMarkers(groups: THREE.Group[]): THREE.Group[] {
  for (const grp of groups) {
    grp.clear();
    grp.parent?.remove(grp);
  }
  return [];
}

export function rebuildParentedSelectedMarkers(
  existingGroups: THREE.Group[],
  nodes: MultiSelectNode3D[],
  selectedLocators: string[],
  resources: MultiSelectHighlight3DResources | null
): THREE.Group[] {
  clearParentedSelectedMarkers(existingGroups);
  if (!resources || !selectedLocators || selectedLocators.length === 0) return [];

  const selectedSet = new Set(selectedLocators.map((loc) => loc.trim().toUpperCase()));
  const created: THREE.Group[] = [];

  for (const node of nodes) {
    if (!node.markerParent) continue;
    if (!selectedSet.has(node.locator.trim().toUpperCase())) continue;
    const markerGrp = createSelectionMarkerForNode(node, resources);
    node.markerParent.add(markerGrp);
    created.push(markerGrp);
  }

  return created;
}
