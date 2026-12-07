// Builds "Open in Google Maps" links for a day's route, using Google Maps URLs.
// Safe in client code: it only builds link text. No API key, no network calls.
// Docs: https://developers.google.com/maps/documentation/urls/get-started

// Google allows at most 9 waypoints (stops between the origin and the destination) in one link.
// The origin and destination are separate parameters, so they don't count toward the 9
const MAX_WAYPOINTS = 9;

// Turns a point into the "latitude,longitude" text Google Maps expects.
// Takes: anything with latitude and longitude (a sale or the buyer's location). Returns: text like "33.749,-84.388".
function toLatLng(point) {
  return `${point.latitude},${point.longitude}`;
}

// Builds one driving-directions link through the stops, in the order given.
// Takes: stops (at least one) and an optional origin ({ latitude, longitude }, or null).
// With no origin, Google picks the start itself: the phone app uses the device's
// location, but a desktop browser often leaves the start blank.
// Returns: the URL as text.
function buildDirectionsUrl(stops, origin) {
  // URLSearchParams escapes "," as %2C and "|" as %7C, so we never encode by hand
  const params = new URLSearchParams({ api: "1", travelmode: "driving" });
  if (origin) params.set("origin", toLatLng(origin));

  // The last stop is the destination. Every stop before it is a waypoint, in route order
  params.set("destination", toLatLng(stops[stops.length - 1]));
  const waypoints = stops.slice(0, -1);
  if (waypoints.length > 0) {
    params.set("waypoints", waypoints.map(toLatLng).join("|"));
  }

  return `https://www.google.com/maps/dir/?${params}`;
}

// Splits a day's route into as few directions links as possible.
// Takes: the day's stops in visiting order (planDayRoute's `order`), and an optional
// `start` ({ latitude, longitude }, or null) where the day begins, such as the buyer's location.
// Returns: an array of URLs, usually one. It's empty when there are no stops.
// One link fits 9 waypoints + 1 destination = 10 stops. Only the first link starts at `start`.
// Each later link starts at the stop where the previous link ended, so the legs join up.
export function buildDirectionsUrls(stops, start = null) {
  const urls = [];
  // With a start, the first link begins there on every device. With null, no origin is
  // set and Google picks the start, as described above buildDirectionsUrl
  let origin = start;

  for (let first = 0; first < stops.length; first += MAX_WAYPOINTS + 1) {
    const leg = stops.slice(first, first + MAX_WAYPOINTS + 1);
    urls.push(buildDirectionsUrl(leg, origin));
    origin = leg[leg.length - 1];
  }

  return urls;
}
