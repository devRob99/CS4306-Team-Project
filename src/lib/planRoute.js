// Plans the visiting order for ONE day's yard sales.
// Pure function: no React, no Supabase, no network. Same input always gives the same output, so it's easy to test.
// This is the Traveling Salesman Problem with Time Windows (NP-hard);
// exact backtracking for small inputs, nearest-neighbor heuristic for larger ones.

import { distanceInMiles } from "./distance.js";

// Above this many stops, exact search (up to n! orderings) gets too slow, so we switch to the heuristic.
// 9! = 362,880 orderings (fast). 12! = ~479 million (too slow).
const MAX_EXACT_STOPS = 9;

const DEFAULT_AVERAGE_MPH = 25;
const DEFAULT_MINUTES_PER_STOP = 15;

// Converts "HH:MM:SS" (or "HH:MM") into minutes after midnight, so times can be added and compared as numbers.
// Takes: a time string. Returns: a number of minutes, e.g. "08:30:00" -> 510.
function toMinutes(time) {
    const [hours, minutes, seconds = 0] = time.split(":").map(Number);
    return hours * 60 + minutes + seconds / 60;
}

// Converts minutes after midnight back into "HH:MM:SS", the same format the database uses.
// Takes: a number of minutes (may have a fraction). Returns: a time string, e.g. 510 -> "08:30:00".
function toTimeString(totalMinutes) {
    const totalSeconds = Math.round(totalMinutes * 60);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":");
}

// Works out one leg of the trip: driving from `from` to `stop`, leaving at `currentTime`.
// Takes: from ({ latitude, longitude }, or null if there's no starting point yet),
//          stop (internal shape { sale, open, close } with times in minutes),
//          currentTime (minutes after midnight), settings ({ averageMph, minutesPerStop }).
// Returns: { miles, arrival, leaveAt } if you'd get there before it closes, or null if you can't make it.
function travelTo(from, stop, currentTime, settings) {
    // No starting point means this is the first stop and the day begins here, so there's no driving.
    const miles = from ? distanceInMiles(from, stop.sale) : 0;

    // time = distance / speed gives hours; x 60 converts to minutes.
    const arrival = currentTime + (miles / settings.averageMph) * 60;

    // Rule: you can't arrive at or after closing. Returning null here is what prunes the search.
    if (arrival >= stop.close) {
        return null;
    }

    // If you're early, you wait until it opens, then spend minutesPerStop browsing.
    const leaveAt = Math.max(arrival, stop.open) + settings.minutesPerStop;

    return { miles, arrival, leaveAt };
}

// Exact search: tries every visiting order, abandoning hopeless ones early (backtracking + branch and bound).
// Goal: visit as many stops as possible; among routes with that many stops, use the fewest miles.
// Takes: stops (internal shape), start ({ latitude, longitude } or null), departAt (minutes), settings.
// Returns: { route: [{ stop, arrival }, ...], miles }.
// Time: O(n!) in the worst case, so it's only used when n <= MAX_EXACT_STOPS.
function searchExact(stops, start, departAt, settings) {
    let best = { route: [], miles: 0};
    const visited = new Array(stops.length).fill(false);
    const route = [];

    // Recursive helper. from/time/miles describe where we are at the end of the current partial route.
    function explore(from, time, miles) {
        // Every partial route is a valid plan, so record it if it's better: more stops wins; on a tie, fewer miles wins.
        if (
            route.length > best.route.length || (route.length === best.route.length && miles < best.miles)
        ) {
            // Copy, because `route` keeps changing as we backtrack.
            best = { route: [...route], miles };
        }

        // Work out the leg to every unvisited stop once, so the bound and the loop below share the results.
        // legs[i] is null if stop i is already visited or can't be reached before it closes.
        // Safe to compute up front: the loop only flips visited[i] temporarily and restores it before moving on.
        const legs = stops.map((stop, i) => (visited[i] ? null : travelTo(from, stop, time, settings)));

        // Bound: an upper limit on how many stops any route in this branch can reach. It must never be too low,
        // or we'd prune the best route. A stop we can't reach now stays unreachable for the rest of this route:
        // time only moves forward (driving, waiting and browsing all add time), and by the triangle inequality
        // a detour through other stops is never shorter than driving straight there.
        // So only stops reachable right now can still be added.
        const reachableCount = legs.filter((leg) => leg !== null).length;
        const maxPossibleStops = route.length + reachableCount;
        if (maxPossibleStops < best.route.length) return;
        // Same stop count as the best at most, so we can only win on miles. Miles only grow as we add legs, so if
        // we're already at or past best.miles, nothing in this branch can win.
        if (maxPossibleStops === best.route.length && miles >= best.miles) return;

        for (let i = 0; i < stops.length; i++) {
            // Reuse the leg computed above. null covers both "already visited" and the time-window prune
            // (this stop, and every route through it from here, is impossible).
            const leg = legs[i];
            if (leg === null) continue;

            // Choose
            visited[i] = true;
            route.push({ stop: stops[i], arrival: leg.arrival });

            // Explore everything that can follow this choice
            explore(stops[i].sale, leg.leaveAt, miles + leg.miles);

            // Un-choose (backtrack) so the next loop iteration starts from the same state
            route.pop();
            visited[i] = false;
        }
    }

    explore(start, departAt, 0);
    return best;
}

// Heuristic: from wherever you are, go to the closest stop you can still reach before it closes. Repeat.
// Fast but not guaranteed optimal: a greedy early choice can force a long drive or a missed stop later.
// Takes and returns the same shapes as searchExact, so planDayRoute can swap between them.
// Time: O(n^2): up to n rounds, each scanning up to n stops.
function searchNearestNeighbor(stops, start, departAt, settings) {
    const visited = new Array(stops.length).fill(false);
    const route = [];
    let from = start;
    let time = departAt;
    let miles = 0;

    while (true) {
        let bestIndex = -1;
        let bestLeg = null;

        for (let i = 0; i < stops.length; i++) {
            if (visited[i]) continue;

            const leg = travelTo(from, stops[i], time, settings);
            if (leg === null) continue; // Can't make it before closing.

            // Closest wins. On a tie (e.g. no start location, so every first leg is 0 miles),
            // pick the stop that closes soonest so it doesn't get missed.
            if (
                bestLeg === null ||
                leg.miles < bestLeg.miles ||
                (leg.miles === bestLeg.miles && stops[i].close < stops[bestIndex].close)
            ) {
                bestIndex = i;
                bestLeg = leg;
            }
        }

        // No remaining stop is reachable in time; whatever is left gets skipped.
        if (bestIndex === -1) break;

        visited[bestIndex] = true;
        route.push({ stop: stops[bestIndex], arrival: bestLeg.arrival });
        from = stops[bestIndex].sale;
        time = bestLeg.leaveAt;
        miles += bestLeg.miles;
    }
    return { route, miles };
}

// Orders ONE day's yard sales to minimize total travel distance while respecting each sale's open hours.
// Takes: stops (sale objects with latitude, longitude, start_time, end_time as "HH:MM:SS"),
//          options { start?: { latitude, longitude }, averageMph = 25, minutesPerStop = 15, departTime?: "HH:MM:SS" }.
// Returns: { order: [...sales in visiting order, each with arrivalTime], totalMiles, skipped: [...sales that can't fit] }.
export function planDayRoute(stops, options = {}) {
    if (!Array.isArray(stops) || stops.length === 0) {
        return { order: [], totalMiles: 0, skipped: [] };
    }

    // ?? (not ||) so a caller can pass 0 for minutesPerStop and have it respected.
    const settings = {
        averageMph: options.averageMph ?? DEFAULT_AVERAGE_MPH,
        minutesPerStop: options.minutesPerStop ?? DEFAULT_MINUTES_PER_STOP,
    };
    // A speed of 0 or less would make travel time Infinity or NaN and silently break the time checks.
    if (!(settings.averageMph > 0)) {
        throw new RangeError("averageMph must be greater than 0");
    }
    const start = options.start ?? null;

    // Convert times to minutes once, up front, instead of on every search step.
    const internalStops = stops.map((sale) => ({
        sale,
        open: toMinutes(sale.start_time),
        close: toMinutes(sale.end_time),
    }));

    // Default departure: the earliest time any sale opens.
    const departAt = options.departTime
        ? toMinutes(options.departTime)
        : Math.min(...internalStops.map((stop) => stop.open));

    // Pick the algorithm: exact when it's affordable, heuristic when it isn't
    const search = internalStops.length <= MAX_EXACT_STOPS ? searchExact :
        searchNearestNeighbor;
    const { route, miles } = search(internalStops, start, departAt, settings);

    // Any sale not in the route couldn't fit.
    const visitedSales = new Set(route.map((entry) => entry.stop.sale));
    const skipped = stops.filter((sale) => !visitedSales.has(sale));

    // Copy each sale and add arrivalTime, so we never mutate the caller's objects (keeps the function pure).
    const order = route.map((entry) => ({
        ...entry.stop.sale,
        arrivalTime: toTimeString(entry.arrival),
    }));

    return {
        order,
        // Round to 2 decimals so it's display-ready and free of floating-point noise like 3.0000000004.
        totalMiles: Math.round(miles * 100) / 100,
        skipped,
    };
}
