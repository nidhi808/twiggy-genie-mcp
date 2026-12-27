export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatRupees(paise: number): string {
  const r = paiseToRupees(paise);
  return `₹${Number.isInteger(r) ? r : r.toFixed(2)}`;
}
