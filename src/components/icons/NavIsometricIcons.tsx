import React from 'react';

export interface IsoNavIconProps {
  className?: string;
  active?: boolean;
}

/**
 * 1. ผังรวมทั้งหมด — 3D Isometric Multi-Building Warehouse Campus Cluster
 */
export const IsoCampusOverviewIcon: React.FC<IsoNavIconProps> = ({ className = 'w-6 h-6', active }) => {
  const accent = active ? '#7DD3FC' : '#38BDF8';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Ground slab */}
      <path d="M12 21.5L2 16L12 10.5L22 16L12 21.5Z" fill={accent} fillOpacity="0.16" stroke={accent} strokeOpacity="0.55" strokeWidth="1.1" strokeLinejoin="round" />
      {/* Rear Left Building (A2) */}
      <path d="M7.5 11.2L3.8 9.2L7.5 7.2L11.2 9.2L7.5 11.2Z" fill="#FFFFFF" fillOpacity="0.92" />
      <path d="M3.8 9.2V13L7.5 15V11.2L3.8 9.2Z" fill="#CBD5E1" fillOpacity="0.72" stroke="#FFFFFF" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M11.2 9.2V13L7.5 15V11.2L11.2 9.2Z" fill={accent} fillOpacity="0.75" stroke="#FFFFFF" strokeWidth="0.8" strokeLinejoin="round" />
      {/* Center Tall Hall (A4) */}
      <path d="M13 8.4L9 6.2L13 4L17 6.2L13 8.4Z" fill="#FFFFFF" />
      <path d="M9 6.2V11.4L13 13.6V8.4L9 6.2Z" fill="#E2E8F0" fillOpacity="0.85" stroke="#FFFFFF" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M17 6.2V11.4L13 13.6V8.4L17 6.2Z" fill={accent} fillOpacity="0.88" stroke="#FFFFFF" strokeWidth="0.9" strokeLinejoin="round" />
      {/* Right Tent Cluster (A5/CY3) */}
      <path d="M14.5 14.5C15.8 12.2 18.2 12.2 19.5 14.5V16.8L17 18.2L14.5 16.8V14.5Z" fill="#FFFFFF" fillOpacity="0.22" stroke="#FFFFFF" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M14.5 14.5L17 15.8L19.5 14.5" stroke={accent} strokeWidth="1.1" />
    </svg>
  );
};

/**
 * 2. A4 วางพื้น — 3D Isometric Floor Staging Grid & Pallet Blocks
 */
export const IsoA4FloorIcon: React.FC<IsoNavIconProps> = ({ className = 'w-6 h-6', active }) => {
  const accent = active ? '#7DD3FC' : '#38BDF8';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Isometric Marked Floor Grid Slab */}
      <path d="M12 20.5L2.5 15.2L12 9.8L21.5 15.2L12 20.5Z" fill={accent} fillOpacity="0.18" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="1.2" strokeLinejoin="round" />
      {/* Floor Bay Grid Lines */}
      <path d="M7.2 12.5L16.7 17.8M16.8 12.5L7.3 17.8" stroke={accent} strokeOpacity="0.7" strokeWidth="1" />
      {/* 3D Floor Pallet Stack 1 (Back) */}
      <path d="M12 10.6L9 8.9L12 7.2L15 8.9L12 10.6Z" fill="#FFFFFF" />
      <path d="M9 8.9V12.2L12 13.9V10.6L9 8.9Z" fill="#CBD5E1" fillOpacity="0.85" stroke="#FFFFFF" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M15 8.9V12.2L12 13.9V10.6L15 8.9Z" fill={accent} stroke="#FFFFFF" strokeWidth="0.8" strokeLinejoin="round" />
      {/* 3D Floor Pallet Stack 2 (Front Right) */}
      <path d="M15.8 14L13.3 12.6L15.8 11.2L18.3 12.6L15.8 14Z" fill="#FFFFFF" />
      <path d="M13.3 12.6V15.3L15.8 16.7V14L13.3 12.6Z" fill="#E2E8F0" fillOpacity="0.82" stroke="#FFFFFF" strokeWidth="0.75" strokeLinejoin="round" />
      <path d="M18.3 12.6V15.3L15.8 16.7V14L18.3 12.6Z" fill={accent} fillOpacity="0.9" stroke="#FFFFFF" strokeWidth="0.75" strokeLinejoin="round" />
    </svg>
  );
};

/**
 * 3. A4 แร็ค — 3D Isometric Multi-Tier Selective Steel Rack with Pallets
 */
export const IsoA4RackIcon: React.FC<IsoNavIconProps> = ({ className = 'w-6 h-6', active }) => {
  const accent = active ? '#7DD3FC' : '#38BDF8';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Rack Uprights (Front & Back Isometric Posts) */}
      <path d="M4.5 7.5V20M12 11.5V22M19.5 7.5V20M12 3.5V11.5" stroke="#FFFFFF" strokeWidth="1.35" strokeLinecap="round" />
      {/* Bottom & Mid & Top Rack Beams */}
      <path d="M4.5 17L12 21L19.5 17" stroke={accent} strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M4.5 12.2L12 16.2L19.5 12.2" stroke="#FFFFFF" strokeOpacity="0.9" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M4.5 7.5L12 11.5L19.5 7.5L12 3.5L4.5 7.5Z" stroke="#FFFFFF" strokeWidth="1.2" strokeLinejoin="round" />
      {/* 3D Pallets on Mid Shelf */}
      <path d="M9.6 10.6L7.1 9.2L9.6 7.8L12.1 9.2L9.6 10.6Z" fill="#FFFFFF" />
      <path d="M7.1 9.2V11.8L9.6 13.2V10.6L7.1 9.2Z" fill="#CBD5E1" fillOpacity="0.88" />
      <path d="M12.1 9.2V11.8L9.6 13.2V10.6L12.1 9.2Z" fill={accent} />
      {/* 3D Pallets on Lower Right Bay */}
      <path d="M14.8 14.9L12.4 13.6L14.8 12.3L17.2 13.6L14.8 14.9Z" fill="#FFFFFF" />
      <path d="M12.4 13.6V16.1L14.8 17.4V14.9L12.4 13.6Z" fill="#E2E8F0" fillOpacity="0.88" />
      <path d="M17.2 13.6V16.1L14.8 17.4V14.9L17.2 13.6Z" fill={accent} />
    </svg>
  );
};

/**
 * 4. A2 รางเลื่อน — 3D Isometric Flow-Rail Lanes with Shuttle Rollers & Pallets
 */
export const IsoA2FlowRailIcon: React.FC<IsoNavIconProps> = ({ className = 'w-6 h-6', active }) => {
  const accent = active ? '#7DD3FC' : '#38BDF8';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Inclined Flow Rail Track Base */}
      <path d="M3 13.2L14 7L21 10.8L10 17L3 13.2Z" fill={accent} fillOpacity="0.16" stroke="#FFFFFF" strokeWidth="1.2" strokeLinejoin="round" />
      {/* Twin Parallel Guide Rails */}
      <path d="M5.2 14.3L16.2 8.1M7.8 15.8L18.8 9.6" stroke={accent} strokeWidth="1.35" strokeLinecap="round" />
      {/* Support Legs */}
      <path d="M4.5 14.1V18.5M10 17V21M19.5 11.4V15.8" stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="1.2" strokeLinecap="round" />
      {/* Sliding 3D Pallet #1 */}
      <path d="M14.5 9.2L12 7.8L14.5 6.4L17 7.8L14.5 9.2Z" fill="#FFFFFF" />
      <path d="M12 7.8V10.1L14.5 11.5V9.2L12 7.8Z" fill="#CBD5E1" fillOpacity="0.85" />
      <path d="M17 7.8V10.1L14.5 11.5V9.2L17 7.8Z" fill={accent} />
      {/* Sliding 3D Pallet #2 */}
      <path d="M9.6 12L7.1 10.6L9.6 9.2L12.1 10.6L9.6 12Z" fill="#FFFFFF" />
      <path d="M7.1 10.6V12.9L9.6 14.3V12L7.1 10.6Z" fill="#CBD5E1" fillOpacity="0.85" />
      <path d="M12.1 10.6V12.9L9.6 14.3V12L12.1 10.6Z" fill={accent} />
    </svg>
  );
};

/**
 * 5. A5 เต็นท์ — 3D Isometric Arched Canopy Yard Tent with Pallet Bays
 */
export const IsoA5TentIcon: React.FC<IsoNavIconProps> = ({ className = 'w-6 h-6', active }) => {
  const accent = active ? '#7DD3FC' : '#38BDF8';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Ground Yard Slab */}
      <path d="M3 16.5L12 21.2L21 16.5" stroke={accent} strokeOpacity="0.7" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
      {/* Front Arch Frame */}
      <path d="M3.5 16.2V11.2C3.5 7.5 10.5 7.5 10.5 11.2V19.6" stroke="#FFFFFF" strokeWidth="1.3" strokeLinejoin="round" />
      {/* Rear Arch + Canopy Ridge */}
      <path d="M10.5 19.6L20.5 14.4V9.4C20.5 5.9 13.8 5.9 13.5 9.1" stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="1.25" strokeLinejoin="round" />
      <path d="M6.8 8.4L16.8 3.6C18.5 3.6 20.5 5.4 20.5 9.4L10.5 14.2" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="1.2" strokeLinejoin="round" />
      {/* Internal Yard Pallet Row */}
      <path d="M10.5 15.8L8.2 14.5L10.5 13.2L12.8 14.5L10.5 15.8Z" fill="#FFFFFF" />
      <path d="M8.2 14.5V16.6L10.5 17.9V15.8L8.2 14.5Z" fill="#CBD5E1" />
      <path d="M12.8 14.5V16.6L10.5 17.9V15.8L12.8 14.5Z" fill={accent} />
    </svg>
  );
};

/**
 * 6. CY3 แร็คเต็นท์ — 3D Isometric High-Bay Tent Enclosing Tall 4-Tier Steel Racks
 */
export const IsoCY3HighBayTentIcon: React.FC<IsoNavIconProps> = ({ className = 'w-6 h-6', active }) => {
  const accent = active ? '#7DD3FC' : '#38BDF8';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Translucent X-Ray High-Bay Arched Roof Canopy */}
      <path d="M2.5 9.5C2.5 4.8 10 4.8 10 9.5L21.5 4.5C21.5 1.8 14 1.8 12 3.8L2.5 9.5Z" fill={accent} fillOpacity="0.18" stroke={accent} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M2.5 9.5V16.5L10 20.8V9.5M21.5 4.5V14.5L10 20.8" stroke="#FFFFFF" strokeOpacity="0.82" strokeWidth="1.2" strokeLinejoin="round" />
      {/* Tall Internal 4-Tier Rack Silhouette */}
      <path d="M6.2 10.6V17.6M13.8 8.2V17.4M17.6 6.4V15.6" stroke="#FFFFFF" strokeWidth="1.15" strokeLinecap="round" />
      <path d="M6.2 14.2L10 16.4L17.6 12.2M6.2 11.4L10 13.6L17.6 9.4" stroke={accent} strokeWidth="1.15" strokeLinejoin="round" />
      {/* Top Pallet Cube Inside Rack */}
      <path d="M13.6 11.6L11.6 10.5L13.6 9.4L15.6 10.5L13.6 11.6Z" fill="#FFFFFF" />
      <path d="M11.6 10.5V12.3L13.6 13.4V11.6L11.6 10.5Z" fill="#CBD5E1" />
      <path d="M15.6 10.5V12.3L13.6 13.4V11.6L15.6 10.5Z" fill={accent} />
    </svg>
  );
};

/**
 * 7. สต็อกสินค้า — 3D Isometric Pallet Crate with Inventory Check Badge
 */
export const IsoInventoryIcon: React.FC<IsoNavIconProps> = ({ className = 'w-6 h-6', active }) => {
  const accent = active ? '#7DD3FC' : '#38BDF8';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Main 3D Cargo Box */}
      <path d="M11.5 11.8L4.5 7.9L11.5 4L18.5 7.9L11.5 11.8Z" fill="#FFFFFF" />
      <path d="M4.5 7.9V15.6L11.5 19.5V11.8L4.5 7.9Z" fill="#CBD5E1" fillOpacity="0.78" stroke="#FFFFFF" strokeWidth="1" strokeLinejoin="round" />
      <path d="M18.5 7.9V15.6L11.5 19.5V11.8L18.5 7.9Z" fill={accent} fillOpacity="0.82" stroke="#FFFFFF" strokeWidth="1" strokeLinejoin="round" />
      {/* Box Tape Seam */}
      <path d="M8 5.9L15 9.8" stroke={accent} strokeWidth="1.4" strokeLinecap="round" />
      {/* Pallet Base Runners */}
      <path d="M4.5 17.5L11.5 21.4L18.5 17.5" stroke="#FFFFFF" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
      {/* Inspection Loupe Overlay */}
      <circle cx="17.8" cy="16.8" r="3" fill="#0B111D" stroke="#FFFFFF" strokeWidth="1.3" />
      <path d="M20 19L21.8 20.8" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
};

/**
 * 8. ประวัติรับ-เบิก — 3D Isometric Cargo Cube with Bidirectional IN/OUT Flow Arrows
 */
export const IsoMovementLogIcon: React.FC<IsoNavIconProps> = ({ className = 'w-6 h-6', active }) => {
  const accent = active ? '#7DD3FC' : '#38BDF8';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Center 3D Cargo Cube */}
      <path d="M12 11.6L7.2 8.9L12 6.2L16.8 8.9L12 11.6Z" fill="#FFFFFF" />
      <path d="M7.2 8.9V14.3L12 17V11.6L7.2 8.9Z" fill="#CBD5E1" fillOpacity="0.85" stroke="#FFFFFF" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="M16.8 8.9V14.3L12 17V11.6L16.8 8.9Z" fill={accent} fillOpacity="0.9" stroke="#FFFFFF" strokeWidth="0.9" strokeLinejoin="round" />
      {/* Top-Left Inbound Arrow */}
      <path d="M3.2 4.8H8.2M6.4 3L8.2 4.8L6.4 6.6" stroke="#34D399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      {/* Bottom-Right Outbound Arrow */}
      <path d="M20.8 19.2H15.8M17.6 17.4L15.8 19.2L17.6 21" stroke={accent} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/**
 * 9. ตั้งค่าและข้อมูลหลัก — 3D Isometric Database Cylinder + Precision Gear Facet
 */
export const IsoMasterSettingsIcon: React.FC<IsoNavIconProps> = ({ className = 'w-6 h-6', active }) => {
  const accent = active ? '#7DD3FC' : '#38BDF8';
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* 3D Isometric Database Stack */}
      <ellipse cx="10.5" cy="6.2" rx="6.2" ry="2.6" fill="#FFFFFF" />
      <path d="M4.3 6.2V11.2C4.3 12.6 7.1 13.8 10.5 13.8C13.9 13.8 16.7 12.6 16.7 11.2V6.2" fill={accent} fillOpacity="0.32" stroke="#FFFFFF" strokeWidth="1.2" />
      <path d="M4.3 11.2V16.4C4.3 17.8 7.1 19 10.5 19C12 19 13.4 18.8 14.5 18.4" fill={accent} fillOpacity="0.18" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
      {/* Precision Gear Overlay */}
      <circle cx="17.6" cy="16.6" r="3.2" fill="#0B111D" stroke={accent} strokeWidth="1.4" />
      <circle cx="17.6" cy="16.6" r="1.1" fill="#FFFFFF" />
      <path d="M17.6 12.3V13.4M17.6 19.8V20.9M13.3 16.6H14.4M20.8 16.6H21.9M14.6 13.6L15.4 14.4M19.8 18.8L20.6 19.6" stroke={accent} strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  );
};
