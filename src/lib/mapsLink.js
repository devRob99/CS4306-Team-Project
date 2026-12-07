// Builds "Open in Google Maps" links for a day's route, using Google Maps URLs.
// Safe in client code: it only builds link text. No API key, no network calls.
// Docs: https://developers.google.com/maps/documentation/urls/get-started

// Google allows at most 9 waypoints (stops between the origin and the destination) in one link
const MAX_WAYPOINTS = 9;

// Turns a sale into the "latitude,longitude" text Google Maps expects.
// Takes: a sale with latitude and longitude. Returns: text like "33.749,-84.388".
function toLatLng(sale) {
  return `${sale.latitude},${sale.longitude}`;
}

// Builds one driving-directions link through the stops, in the order given.
// Takes: stops (at least one) and an optional origin sale. With no origin,
// Google starts from the device's current location.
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
// Takes: the day's stops in visiting order (planDayRoute's `order`).
// Returns: an array of URLs, usually one. It's empty when there are no stops.
// One link fits 9 waypoints + 1 destination = 10 stops. Each later link starts at the
// stop where the previous link ended, so the legs join up.
export function buildDirectionsUrls(stops) {
  const urls = [];
  let origin = null; // The first link starts from the device's current location

  for (let start = 0; start < stops.length; start += MAX_WAYPOINTS + 1) {
    const leg = stops.slice(start, start + MAX_WAYPOINTS + 1);
    urls.push(buildDirectionsUrl(leg, origin));
    origin = leg[leg.length - 1];
  }

  return urls;
}
