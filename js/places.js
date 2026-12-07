// Place search and naming. URL builders and formatters are pure (tested in test/places.test.js);
// the two fetch helpers at the bottom are thin wrappers around them.

export const MIN_SEARCH_CHARS = 3;   // Open-Meteo: 1 char finds nothing, 2 only exact names

// Open-Meteo Geocoding: towns and cities (and postcodes), no key. Data from GeoNames (CC BY 4.0).
export function searchUrl(query, count = 8) {
  return "https://geocoding-api.open-meteo.com/v1/search?" +
    new URLSearchParams({ name: query.trim(), count, language: "en", format: "json" });
}

// "Springfield, Illinois, United States": enough to tell two Springfields apart.
// The state is kept even when it repeats the city ("New York, New York"); a country that
// repeats the city or state is dropped ("Monaco", not "Monaco, Monaco").
export function placeLabel(r) {
  const parts = [r.name];
  if (r.admin1) parts.push(r.admin1);
  if (r.country && r.country !== r.name && r.country !== r.admin1) parts.push(r.country);
  return parts.join(", ");
}

export function toPlace(r) {
  return { lat: r.latitude, lon: r.longitude, place: placeLabel(r) };
}

// BigDataCloud free client-side reverse geocoding. Their rules: call it from the browser only,
// with the device's current location from the Geolocation API (never stored or typed coordinates).
export function reverseUrl(lat, lon) {
  return "https://api.bigdatacloud.net/data/reverse-geocode-client?" +
    new URLSearchParams({ latitude: lat, longitude: lon, localityLanguage: "en" });
}

export function reverseLabel(r) {
  const parts = [r.city || r.locality, r.principalSubdivision, r.countryName].filter(Boolean);
  return [...new Set(parts)].join(", ");
}

// Escape text from an API before putting it into HTML.
export const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export async function searchPlaces(query, signal) {
  if (query.trim().length < MIN_SEARCH_CHARS) return [];
  const res = await fetch(searchUrl(query), { signal });
  if (!res.ok) throw new Error("place search said " + res.status);
  return (await res.json()).results || [];   // no matches = no "results" key at all
}

export async function nameForCoords(lat, lon) {
  const res = await fetch(reverseUrl(lat, lon));
  if (!res.ok) throw new Error("reverse geocoding said " + res.status);
  return reverseLabel(await res.json()) || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
}
