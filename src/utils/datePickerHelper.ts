import React from 'react';

/**
 * Opens native browser date picker immediately when clicking anywhere inside an editable <input type="date">,
 * so users do not have to aim specifically at the small calendar icon on the right edge.
 */
export function openDatePickerOnClick(e: React.MouseEvent<HTMLInputElement>): void {
  const input = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
  if (input.disabled || input.readOnly) return;
  try {
    input.showPicker?.();
  } catch {
    // Ignore browsers that already open natively or disallow programmatic invocation
  }
}
