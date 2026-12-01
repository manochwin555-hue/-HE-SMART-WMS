import * as THREE from 'three';
import { StorageZone } from '../../types';

export interface WalkwayPoint {
  x: number;
  z: number;
  label: string;
  bayNumber?: number;
  groupNumber?: number;
  railNumber?: number;
  headingYaw?: number; // radians
}

export interface WalkwayAisle {
  id: string;
  name: string;
  shortName: string;
  category: 'RACK_AISLE' | 'MAIN_ROAD' | 'STAGING_PATH' | 'OUTFEED' | 'INFEED';
  zone: StorageZone | 'A4_UNIFIED';
  color: string;
  points: WalkwayPoint[];
}

// ----------------------------------------------------
// 1. CY3 OUTDOOR TENT WALKWAYS (4 Racks x 25 Bays)
// ----------------------------------------------------
const createCY3RoadCenterPoints = (isEn = false): WalkwayPoint[] => {
  const points: WalkwayPoint[] = [];
  for (let b = 1; b <= 25; b++) {
    const x = (b - 13) * 2.4;
    points.push({
      x,
      z: 0,
      label: isEn ? `Center Road (Bay ${String(b).padStart(2, '0')})` : `ถนนกลาง (เสา ${String(b).padStart(2, '0')})`,
      bayNumber: b,
      headingYaw: Math.PI / 2
    });
  }
  return points;
};

const createCY3AisleAPoints = (isEn = false): WalkwayPoint[] => {
  const points: WalkwayPoint[] = [];
  for (let b = 1; b <= 25; b += 2) {
    const x = (b - 13) * 2.4;
    points.push({
      x,
      z: -8.2,
      label: isEn ? `North Lane Row A (Bay A-${String(b).padStart(2, '0')})` : `ทางเดินนอก แถว A (เสา A-${String(b).padStart(2, '0')})`,
      bayNumber: b,
      headingYaw: Math.PI / 2
    });
  }
  return points;
};

const createCY3AisleDPoints = (isEn = false): WalkwayPoint[] => {
  const points: WalkwayPoint[] = [];
  for (let b = 1; b <= 25; b += 2) {
    const x = (b - 13) * 2.4;
    points.push({
      x,
      z: 8.2,
      label: isEn ? `South Lane Row D (Bay D-${String(b).padStart(2, '0')})` : `ทางเดินนอก แถว D (เสา D-${String(b).padStart(2, '0')})`,
      bayNumber: b,
      headingYaw: Math.PI / 2
    });
  }
  return points;
};

export const getCY3Walkways = (isEn = false): WalkwayAisle[] => [
  {
    id: 'CY3_ROAD_CENTER',
    name: isEn ? 'Center Roadway (Rack B & C)' : 'ถนนกลางตรวจแร็ค B & C (Central Roadway)',
    shortName: isEn ? 'Center Road (B & C)' : 'ถนนกลาง (B & C)',
    category: 'MAIN_ROAD',
    zone: 'CY3-A',
    color: '#f59e0b',
    points: createCY3RoadCenterPoints(isEn)
  },
  {
    id: 'CY3_AISLE_A',
    name: isEn ? 'North Walkway (Row A)' : 'ทางเดินตรวจแร็คแถว A (North Walkway)',
    shortName: isEn ? 'Row A Walkway' : 'ทางเดินแถว A',
    category: 'RACK_AISLE',
    zone: 'CY3-A',
    color: '#3b82f6',
    points: createCY3AisleAPoints(isEn)
  },
  {
    id: 'CY3_AISLE_D',
    name: isEn ? 'South Walkway (Row D)' : 'ทางเดินตรวจแร็คแถว D (South Walkway)',
    shortName: isEn ? 'Row D Walkway' : 'ทางเดินแถว D',
    category: 'RACK_AISLE',
    zone: 'CY3-A',
    color: '#8b5cf6',
    points: createCY3AisleDPoints(isEn)
  }
];

export const CY3_WALKWAYS: WalkwayAisle[] = getCY3Walkways(false);

// ----------------------------------------------------
// 2. A4 WAREHOUSE UNIFIED WALKWAYS (Selective B-K & Staging X1-X8)
// ----------------------------------------------------
const createA4MainAvenuePoints = (isEn = false): WalkwayPoint[] => {
  const pts: WalkwayPoint[] = [];
  const xStops = [-15, -8, 0, 4.5, 12, 17.5, 23.5, 29.5, 34, 38, 44, 48];
  xStops.forEach((x, idx) => {
    pts.push({
      x,
      z: -9.5,
      label: isEn ? `A4 Main Avenue (Node ${idx + 1})` : `ถนนสายหลักอาคาร A4 (จุดเชื่อมต่อ ${idx + 1})`,
      headingYaw: Math.PI / 2
    });
  });
  return pts;
};

const createA4AislePoints = (xPos: number, aisleName: string, maxBays: number, startZ: number, spanZ: number, isEn = false): WalkwayPoint[] => {
  const pts: WalkwayPoint[] = [];
  for (let b = 1; b <= maxBays; b++) {
    const z = startZ - (b - 1) * spanZ;
    pts.push({
      x: xPos,
      z,
      label: isEn ? `Aisle ${aisleName} (Bay ${String(b).padStart(2, '0')})` : `ซอย ${aisleName} (เสา ${String(b).padStart(2, '0')})`,
      bayNumber: b,
      headingYaw: Math.PI
    });
  }
  return pts;
};

const createA4FloorPathPoints = (zPos: number, labelPrefix: string, cols: number[], isEn = false): WalkwayPoint[] => {
  return cols.map((x, i) => ({
    x,
    z: zPos,
    label: isEn ? `${labelPrefix} (Point ${i + 1})` : `${labelPrefix} (จุดตรวจ ${i + 1})`,
    headingYaw: Math.PI / 2
  }));
};

export const getA4Walkways = (isEn = false): WalkwayAisle[] => [
  {
    id: 'A4_MAIN_AVENUE',
    name: isEn ? 'Main Cross-Aisle Avenue' : 'ถนนสายหลักคั่นกลาง (Main Cross-Aisle Avenue)',
    shortName: isEn ? 'Main Avenue' : 'ถนนหลักคั่นกลาง',
    category: 'MAIN_ROAD',
    zone: 'A4_UNIFIED',
    color: '#38bdf8',
    points: createA4MainAvenuePoints(isEn)
  },
  {
    id: 'A4_AISLE_BC',
    name: isEn ? 'Rack Aisle B-C (Bay 01-12)' : 'ซอยทางเดินแร็ค B-C (เสา 01-12)',
    shortName: isEn ? 'Aisle B-C' : 'ซอยแร็ค B-C',
    category: 'RACK_AISLE',
    zone: 'A4_UNIFIED',
    color: '#3b82f6',
    points: createA4AislePoints(4.5, isEn ? 'Rack B-C' : 'แร็ค B-C', 12, -12.0, 2.3, isEn)
  },
  {
    id: 'A4_AISLE_DE',
    name: isEn ? 'Rack Aisle D-E (Bay 01-12)' : 'ซอยทางเดินแร็ค D-E (เสา 01-12)',
    shortName: isEn ? 'Aisle D-E' : 'ซอยแร็ค D-E',
    category: 'RACK_AISLE',
    zone: 'A4_UNIFIED',
    color: '#2563eb',
    points: createA4AislePoints(17.5, isEn ? 'Rack D-E' : 'แร็ค D-E', 12, -12.0, 2.3, isEn)
  },
  {
    id: 'A4_AISLE_FG',
    name: isEn ? 'Rack Aisle F-G (Bay 01-12)' : 'ซอยทางเดินแร็ค F-G (เสา 01-12)',
    shortName: isEn ? 'Aisle F-G' : 'ซอยแร็ค F-G',
    category: 'RACK_AISLE',
    zone: 'A4_UNIFIED',
    color: '#6366f1',
    points: createA4AislePoints(29.5, isEn ? 'Rack F-G' : 'แร็ค F-G', 12, -12.0, 2.3, isEn)
  },
  {
    id: 'A4_AISLE_HI',
    name: isEn ? 'Rack Aisle H-I (Bay 01-05)' : 'ซอยทางเดินแร็ค H-I (เสา 01-05)',
    shortName: isEn ? 'Aisle H-I' : 'ซอยแร็ค H-I',
    category: 'RACK_AISLE',
    zone: 'A4_UNIFIED',
    color: '#8b5cf6',
    points: createA4AislePoints(38.0, isEn ? 'Rack H-I' : 'แร็ค H-I', 5, -23.5, 2.3, isEn)
  },
  {
    id: 'A4_AISLE_JK',
    name: isEn ? 'Rack Aisle J-K (Bay 01-05)' : 'ซอยทางเดินแร็ค J-K (เสา 01-05)',
    shortName: isEn ? 'Aisle J-K' : 'ซอยแร็ค J-K',
    category: 'RACK_AISLE',
    zone: 'A4_UNIFIED',
    color: '#a855f7',
    points: createA4AislePoints(46.0, isEn ? 'Rack J-K' : 'แร็ค J-K', 5, -23.5, 2.3, isEn)
  },
  {
    id: 'A4_FLOOR_X5X8',
    name: isEn ? 'Floor Path X5-X8 (L-Shape)' : 'ทางเดินหน้าลานวางพื้น X5-X8 (รูปตัว L)',
    shortName: isEn ? 'Floor X5-X8' : 'ทางเดินลาน X5-X8',
    category: 'STAGING_PATH',
    zone: 'A4_UNIFIED',
    color: '#f59e0b',
    points: createA4FloorPathPoints(-1.0, isEn ? 'Floor X5-X8' : 'ทางเดินหน้าลาน X5-X8', [-12, -4, 4, 12, 20, 28, 36], isEn)
  },
  {
    id: 'A4_FLOOR_X1X4',
    name: isEn ? 'Floor Path X1-X4' : 'ทางเดินหน้าลานวางพื้น X1-X4',
    shortName: isEn ? 'Floor X1-X4' : 'ทางเดินลาน X1-X4',
    category: 'STAGING_PATH',
    zone: 'A4_UNIFIED',
    color: '#10b981',
    points: createA4FloorPathPoints(10.5, isEn ? 'Floor X1-X4' : 'ทางเดินหน้าลาน X1-X4', [-12, -5, 3, 11, 19], isEn)
  }
];

export const A4_WALKWAYS: WalkwayAisle[] = getA4Walkways(false);

// ----------------------------------------------------
// 3. A5 CANOPY TENTS WALKWAYS (4 Tents x 7 Groups)
// ----------------------------------------------------
const createA5CrossroadPoints = (isEn = false): WalkwayPoint[] => {
  const pts: WalkwayPoint[] = [];
  for (let z = -24; z <= 24; z += 6) {
    pts.push({
      x: 0,
      z,
      label: isEn ? `Center Crossway (Z: ${z}m)` : `ถนนกากบาทกลางเต็นท์ (จุดแยก Z: ${z}m)`,
      headingYaw: 0
    });
  }
  return pts;
};

const createA5TentAislePoints = (tentId: number, zCenter: number, xStart: number, xEnd: number, isEn = false): WalkwayPoint[] => {
  const pts: WalkwayPoint[] = [];
  const count = 7;
  const step = (xEnd - xStart) / (count - 1);
  for (let g = 1; g <= count; g++) {
    const x = xStart + (g - 1) * step;
    pts.push({
      x,
      z: zCenter,
      label: isEn ? `Tent ${tentId} (Group G0${g})` : `เต็นท์ผ้าใบ ${tentId} (ทางเดินหน้ากลุ่ม G0${g})`,
      groupNumber: g,
      headingYaw: Math.PI / 2
    });
  }
  return pts;
};

export const getA5Walkways = (isEn = false): WalkwayAisle[] => [
  {
    id: 'A5_CROSS_ROAD',
    name: isEn ? 'Central Crossway (Tents 1-4)' : 'ถนนสี่แยกกากบาทกลางเต็นท์ 1-4 (Central Crossway)',
    shortName: isEn ? 'Central Crossway' : 'สี่แยกกลางเต็นท์',
    category: 'MAIN_ROAD',
    zone: 'A5-1',
    color: '#38bdf8',
    points: createA5CrossroadPoints(isEn)
  },
  {
    id: 'A5_TENT_1',
    name: isEn ? 'Tent 1 Aisle (G01-G07)' : 'ทางเดินในเต็นท์ 1 (กลุ่ม G01-G07)',
    shortName: isEn ? 'Tent 1 Aisle' : 'ทางเดินเต็นท์ 1',
    category: 'RACK_AISLE',
    zone: 'A5-1',
    color: '#7c3aed',
    points: createA5TentAislePoints(1, -7.5, -28, -7, isEn)
  },
  {
    id: 'A5_TENT_2',
    name: isEn ? 'Tent 2 Aisle (G01-G07)' : 'ทางเดินในเต็นท์ 2 (กลุ่ม G01-G07)',
    shortName: isEn ? 'Tent 2 Aisle' : 'ทางเดินเต็นท์ 2',
    category: 'RACK_AISLE',
    zone: 'A5-2',
    color: '#8b5cf6',
    points: createA5TentAislePoints(2, 7.5, -28, -7, isEn)
  },
  {
    id: 'A5_TENT_3',
    name: isEn ? 'Tent 3 Aisle (G01-G07)' : 'ทางเดินในเต็นท์ 3 (กลุ่ม G01-G07)',
    shortName: isEn ? 'Tent 3 Aisle' : 'ทางเดินเต็นท์ 3',
    category: 'RACK_AISLE',
    zone: 'A5-3',
    color: '#a855f7',
    points: createA5TentAislePoints(3, -7.5, 7, 28, isEn)
  },
  {
    id: 'A5_TENT_4',
    name: isEn ? 'Tent 4 Aisle (G01-G07)' : 'ทางเดินในเต็นท์ 4 (กลุ่ม G01-G07)',
    shortName: isEn ? 'Tent 4 Aisle' : 'ทางเดินเต็นท์ 4',
    category: 'RACK_AISLE',
    zone: 'A5-4',
    color: '#c084fc',
    points: createA5TentAislePoints(4, 7.5, 7, 28, isEn)
  }
];

export const A5_WALKWAYS: WalkwayAisle[] = getA5Walkways(false);

// ----------------------------------------------------
// 4. A2 FLOW RAIL WALKWAYS (13 Rails x 8 Positions)
// ----------------------------------------------------
const createA2RailTrackPoints = (xPos: number, aisleName: string, isEn = false): WalkwayPoint[] => {
  const pts: WalkwayPoint[] = [];
  for (let r = 1; r <= 13; r++) {
    const z = (r - 7) * 1.85;
    pts.push({
      x: xPos,
      z,
      label: isEn ? `${aisleName} (Rail R${String(r).padStart(2, '0')})` : `${aisleName} (ราง R${String(r).padStart(2, '0')})`,
      railNumber: r,
      headingYaw: xPos < 0 ? Math.PI / 2 : -Math.PI / 2
    });
  }
  return pts;
};

export const getA2Walkways = (isEn = false): WalkwayAisle[] => [
  {
    id: 'A2_OUTFEED',
    name: isEn ? 'Outfeed Lane (First-Out to HE Line)' : 'ทางเดินหน้าไลน์ Outfeed (First-Out สู่ไลน์ประกอบ HE)',
    shortName: isEn ? 'Outfeed Lane' : 'ทางเดินหน้าไลน์ Outfeed',
    category: 'OUTFEED',
    zone: 'A2',
    color: '#f59e0b',
    points: createA2RailTrackPoints(-12.5, isEn ? 'Outfeed Lane' : 'ทางเดินหน้าไลน์ Outfeed', isEn)
  },
  {
    id: 'A2_INFEED',
    name: isEn ? 'Infeed Lane (First-In Pallet Drop)' : 'ทางเดินท้ายราง Infeed (First-In จุดป้อนรับเข้าพาเลท)',
    shortName: isEn ? 'Infeed Lane' : 'ทางเดินรับเข้า Infeed',
    category: 'INFEED',
    zone: 'A2',
    color: '#10b981',
    points: createA2RailTrackPoints(12.5, isEn ? 'Infeed Lane' : 'ทางเดินท้ายราง Infeed', isEn)
  },
  {
    id: 'A2_CENTER_CROSS',
    name: isEn ? 'Head Cross-Walkway (R01-R13)' : 'ทางเดินเชื่อมต่อหัวราง R01-R13',
    shortName: isEn ? 'Head Crossway' : 'ทางเชื่อมหัวราง',
    category: 'MAIN_ROAD',
    zone: 'A2',
    color: '#38bdf8',
    points: [
      { x: -12.5, z: -14.5, label: isEn ? 'Outfeed North Corner' : 'มุม Outfeed เหนือ' },
      { x: -6.0, z: -14.5, label: isEn ? 'Head Crossway Mid-Left' : 'ทางเดินหัวราง กลาง-ซ้าย' },
      { x: 0, z: -14.5, label: isEn ? 'Head Crossway Center R01' : 'กึ่งกลางหัวราง R01' },
      { x: 6.0, z: -14.5, label: isEn ? 'Head Crossway Mid-Right' : 'ทางเดินหัวราง กลาง-ขวา' },
      { x: 12.5, z: -14.5, label: isEn ? 'Infeed North Corner' : 'มุม Infeed เหนือ' }
    ]
  }
];

export const A2_WALKWAYS: WalkwayAisle[] = getA2Walkways(false);

// Helper: Create Glowing 3D Walkway Visuals Group
export const createWalkwayVisualMeshGroup = (
  walkways: WalkwayAisle[],
  activeAisleId: string,
  currentPointIndex: number,
  onPointClick?: (aisleId: string, pointIdx: number) => void
): THREE.Group => {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'WALKWAY_VISUAL_SYSTEM';

  walkways.forEach(aisle => {
    const isCurrentAisle = aisle.id === activeAisleId;
    const pts = aisle.points;
    if (pts.length < 2) return;

    // 1. Draw glowing dashed/solid walkway lines
    const lineMat = new THREE.LineBasicMaterial({
      color: isCurrentAisle ? '#38bdf8' : '#64748b',
      linewidth: isCurrentAisle ? 3 : 1,
      transparent: true,
      opacity: isCurrentAisle ? 0.85 : 0.4
    });

    const lineGeo = new THREE.BufferGeometry().setFromPoints(
      pts.map(p => new THREE.Vector3(p.x, 0.04, p.z))
    );
    const lineMesh = new THREE.Line(lineGeo, lineMat);
    rootGroup.add(lineMesh);

    // 2. Draw Walkway Waypoint Discs on the floor
    pts.forEach((p, idx) => {
      const isCurrentPoint = isCurrentAisle && idx === currentPointIndex;
      const discColor = isCurrentPoint ? '#22c55e' : isCurrentAisle ? aisle.color : '#94a3b8';
      const discRadius = isCurrentPoint ? 0.45 : isCurrentAisle ? 0.3 : 0.2;

      // Outer ring
      const ringGeo = new THREE.RingGeometry(discRadius * 0.7, discRadius, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: discColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isCurrentPoint ? 0.95 : 0.6
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(p.x, 0.045, p.z);
      ringMesh.userData = { aisleId: aisle.id, pointIdx: idx, clickableWaypoint: true };
      rootGroup.add(ringMesh);

      // Center dot
      const centerGeo = new THREE.CircleGeometry(discRadius * 0.4, 12);
      const centerMat = new THREE.MeshBasicMaterial({
        color: isCurrentPoint ? '#ffffff' : discColor,
        side: THREE.DoubleSide
      });
      const centerMesh = new THREE.Mesh(centerGeo, centerMat);
      centerMesh.rotation.x = -Math.PI / 2;
      centerMesh.position.set(p.x, 0.046, p.z);
      rootGroup.add(centerMesh);
    });
  });

  return rootGroup;
};

// Helper: Create 3D Safety Inspector "Pegman" Avatar
export const createInspectorAvatarMesh = (): THREE.Group => {
  const avatarGroup = new THREE.Group();
  avatarGroup.name = 'INSPECTOR_AVATAR';

  // Body / Torso (High-Vis Safety Orange Vest)
  const bodyGeo = new THREE.CylinderGeometry(0.22, 0.2, 0.7, 12);
  const vestMat = new THREE.MeshStandardMaterial({
    color: '#ea580c', // Bright Orange Vest
    roughness: 0.3,
    metalness: 0.1
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, vestMat);
  bodyMesh.position.y = 0.85;
  avatarGroup.add(bodyMesh);

  // Reflective Safety Silver Strips on Vest
  const stripGeo = new THREE.CylinderGeometry(0.225, 0.225, 0.1, 12);
  const stripMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const stripMesh1 = new THREE.Mesh(stripGeo, stripMat);
  stripMesh1.position.y = 0.95;
  avatarGroup.add(stripMesh1);

  // Head (Skin tone)
  const headGeo = new THREE.SphereGeometry(0.16, 12, 12);
  const headMat = new THREE.MeshStandardMaterial({ color: '#fed7aa', roughness: 0.5 });
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.position.y = 1.35;
  avatarGroup.add(headMesh);

  // Safety Hardhat Helmet (Yellow)
  const helmetGeo = new THREE.SphereGeometry(0.18, 12, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const helmetMat = new THREE.MeshStandardMaterial({
    color: '#eab308', // Safety Yellow Hardhat
    roughness: 0.2,
    metalness: 0.2
  });
  const helmetMesh = new THREE.Mesh(helmetGeo, helmetMat);
  helmetMesh.position.y = 1.4;
  avatarGroup.add(helmetMesh);

  // Helmet Brim
  const brimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.03, 12);
  const brimMesh = new THREE.Mesh(brimGeo, helmetMat);
  brimMesh.position.y = 1.38;
  avatarGroup.add(brimMesh);

  // Legs (Dark Navy work pants)
  const legsGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.5, 12);
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b' });
  const legsMesh = new THREE.Mesh(legsGeo, pantsMat);
  legsMesh.position.y = 0.3;
  avatarGroup.add(legsMesh);

  // Safety boots
  const bootGeo = new THREE.BoxGeometry(0.24, 0.15, 0.35);
  const bootMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });
  const bootMesh = new THREE.Mesh(bootGeo, bootMat);
  bootMesh.position.set(0, 0.08, 0.05);
  avatarGroup.add(bootMesh);

  // Pulsing Directional Indicator Ring on Floor below avatar
  const pulseRingGeo = new THREE.RingGeometry(0.5, 0.65, 24);
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: '#22c55e',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8
  });
  const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.y = 0.03;
  avatarGroup.add(pulseRing);

  // Directional Pointer Arrow
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 0.5);
  arrowShape.lineTo(0.2, 0.1);
  arrowShape.lineTo(-0.2, 0.1);
  arrowShape.closePath();
  const arrowGeo = new THREE.ShapeGeometry(arrowShape);
  const arrowMat = new THREE.MeshBasicMaterial({ color: '#22c55e', side: THREE.DoubleSide });
  const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
  arrowMesh.rotation.x = -Math.PI / 2;
  arrowMesh.position.set(0, 0.035, 0);
  avatarGroup.add(arrowMesh);

  return avatarGroup;
};

// Helper: Create Google Street View Style Interactive Floor Chevron & Target Ring
export const createStreetViewGroundCursor = (): THREE.Group => {
  const group = new THREE.Group();
  group.name = 'STREET_VIEW_GROUND_CURSOR';

  // Outer translucent radar ring
  const outerRingGeo = new THREE.RingGeometry(0.55, 0.75, 32);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8', // Vibrant Cyan/Sky Blue
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.05;
  group.add(outerRing);

  // Inner pulsing glow disc
  const innerDiscGeo = new THREE.CircleGeometry(0.48, 24);
  const innerDiscMat = new THREE.MeshBasicMaterial({
    color: '#0284c7',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.35
  });
  const innerDisc = new THREE.Mesh(innerDiscGeo, innerDiscMat);
  innerDisc.rotation.x = -Math.PI / 2;
  innerDisc.position.y = 0.052;
  group.add(innerDisc);

  // Forward Navigation Chevron Arrow (Google Street View Style)
  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(0, 0.32);
  chevronShape.lineTo(0.22, 0.05);
  chevronShape.lineTo(0.12, 0.05);
  chevronShape.lineTo(0, 0.2);
  chevronShape.lineTo(-0.12, 0.05);
  chevronShape.lineTo(-0.22, 0.05);
  chevronShape.closePath();

  const chevronGeo = new THREE.ShapeGeometry(chevronShape);
  const chevronMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    side: THREE.DoubleSide
  });
  const chevronMesh = new THREE.Mesh(chevronGeo, chevronMat);
  chevronMesh.rotation.x = -Math.PI / 2;
  chevronMesh.position.set(0, 0.055, 0);
  group.add(chevronMesh);

  group.visible = false;
  return group;
};
