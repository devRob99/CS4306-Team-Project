// Helper that measures the straight-line distance between two map points.
// Used by both the browser and the server.
// Deliberately NOT server-only: it's pure math with no secrets, database or network calls, so it's safe in client code.

// Earth's mean radius in miles. Earth isn't a perfect sphere, so this average gives results within ~0.5%.
const EARTH_RADIUS_MILES = 3958.8;

// Converts an angle from degrees to radians
// Takes: a number in degrees. Returns: the same angle in radians.
function toRadians(degrees) {
    return (degrees * Math.PI) / 180;
}

// Returns the straight-line distance in miles between two points using the haversine formula.
// Takes: two objects shaped like { latitude, longitude } (in degrees). Returns: a number of miles.
export function distanceInMiles(a, b) {
    const lat1 = toRadians(a.latitude);
    const lat2 = toRadians(b.latitude);
    const deltaLat = toRadians(b.latitude - a.latitude);
    const deltaLon = toRadians(b.longitude - a.longitude);

    // h is the "haversine" of the angle between the two points, measured from Earth's center.
    // The cos(lat1) * cos(lat2) part shrinks the longitude difference as you move away from the equator.
    const h =
        Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;

    // Turn h back into the actual angle (in radians) between the two points.
    const centralAngle = 2 * Math.asin(Math.sqrt(h));

    // Arc length = angle (in radians) x radius, so this gives the distance along Earth's surface in miles.
    return EARTH_RADIUS_MILES * centralAngle;
}

