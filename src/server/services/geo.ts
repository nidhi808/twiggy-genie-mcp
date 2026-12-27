export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;
const AVG_SPEED_KMH = 20;

export function haversineKm(a: LatLng, b: LatLng): number {
  if (a.lat === b.lat && a.lng === b.lng) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function travelMinutes(a: LatLng, b: LatLng): number {
  const km = haversineKm(a, b);
  return Math.ceil((km / AVG_SPEED_KMH) * 60);
}

export function etaMinutes(prepMinutes: number, a: LatLng, b: LatLng): number {
  return prepMinutes + travelMinutes(a, b);
}

export const VALID_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Pune",
  "Chennai",
] as const;

export const CITY_CENTERS: Record<(typeof VALID_CITIES)[number], LatLng> = {
  Bengaluru: { lat: 12.968, lng: 77.5871 },
  Mumbai: { lat: 19.059, lng: 72.8782 },
  Delhi: { lat: 28.6225, lng: 77.2146 },
  Hyderabad: { lat: 17.3892, lng: 78.4804 },
  Pune: { lat: 18.5116, lng: 73.8745 },
  Chennai: { lat: 13.0689, lng: 80.2747 },
};

export function matchCity(input: string): (typeof VALID_CITIES)[number] | null {
  const normalized = input.trim().toLowerCase();
  for (const city of VALID_CITIES) {
    if (city.toLowerCase() === normalized) return city;
  }
  if (normalized === "bangalore") return "Bengaluru";
  return null;
}
