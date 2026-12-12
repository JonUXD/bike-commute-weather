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

// The same service without coordinates guesses the place from the internet connection (IP),
// city or region level, with no permission popup. Used once, on the very first visit.
export const ipUrl = () => "https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=en";

export function placeFromIp(r) {
  if (typeof r?.latitude !== "number" || typeof r?.longitude !== "number") return null;
  const place = reverseLabel(r);
  if (!place) return null;
  return { lat: +r.latitude.toFixed(4), lon: +r.longitude.toFixed(4), place };
}

// "New York City, New York, United States of America" -> "New York City" (for the summary line).
export const shortPlace = place => String(place).split(",")[0].trim();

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

// First visit: guess the place from the connection. Gives up after a few seconds (then the
// app keeps its default place).
export async function guessPlace(ms = 4000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(ipUrl(), { signal: ctl.signal });
    return res.ok ? placeFromIp(await res.json()) : null;
  } catch (e) { return null; }
  finally { clearTimeout(t); }
}
