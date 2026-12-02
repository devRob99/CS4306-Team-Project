// Server-only helper that turns a street address into map coordinates (latitude/longitude)
// using the Geoapify Geocoding API.
// It is server-only because it uses our secret GEOAPIFY_API_KEY. The import below makes
// the build fail if anyone imports this file into browser ('use client') code.
// LATER: call this when a sale is created, so each sale can be shown on a map.

import "server-only";

// Geoapify scores each match from 0 (a guess) to 1 (an exact match).
// Below this score we treat the address as "not found" rather than risk a pin in the wrong place.
const MIN_CONFIDENCE = 0.5;

export async function geocodeAddress(address) {
    // Blank or missing input: nothing to look up, so don't use up an API request.
    if (typeof address !== "string" || address.trim() === "") {
        return null;
    }

    const apiKey = process.env.GEOAPIFY_API_KEY;
    if (!apiKey) {
        // This is a setup bug, not a bad address, so fail loudly instead of returning null.
        throw new Error("GEOAPIFY_API_KEY is not set. Add it to .env.local.");
    }
    const params = new URLSearchParams({
        text: address.trim(),
        format: "json",
        limit: "1",
        filter: "countrycode:us",
        apiKey,
    });
    const url = `https://api.geoapify.com/v1/geocode/search?${params}`;
    // Never log `url`: it contains the secret key.

    let res;
    try {
        res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    } catch (err) {
        throw new Error("Could not reach Geoapify (network error or timeout).", { cause: err });
    }

    if (!res.ok) {
        const hint = res.status === 401 ? " Check GEOAPIFY_API_KEY." : "";
        throw new Error(`Geoapify request failed with HTTP ${res.status}.${hint}`);
    }

    let data;
    try {
        data = await res.json();
    } catch (err) {
        throw new Error("Geoapify sent a response that isn't valid JSON.", { cause: err });
    }

    const best = data.results?.[0];
    if (!best) {
        return null;
    }

    const confidence = best.rank?.confidence ?? 0;
    if (confidence < MIN_CONFIDENCE) {
        return null;
    }

    return { latitude: best.lat, longitude: best.lon };
}