// The stop picker on the /route page ("Plan your stops"). Buyers tick the sales they want
// to visit, and the stop list shows them in order, grouped by day.
// The picks themselves live in RouteProvider.js, so they're kept after a refresh and shared with other pages.
// "use client" is needed because ticking boxes changes what's on screen. The server page
// (src/app/route/page.js) loads the sales and passes them in.
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import pageStyles from "@/styles/page.module.css";
import buttonStyles from "@/styles/buttons.module.css";
import styles from "./RoutePlanner.module.css";
import { formatShortDate, formatTime, formatTimeRange, getDateBadge, getTodayString } from "@/lib/formatSale";
import { planDayRoute } from "@/lib/planRoute";
import { buildDirectionsUrls } from "@/lib/mapsLink";
import { useLocation } from "./LocationProvider";
import { useRoute } from "./RouteProvider";

// Sort rule for stops: earlier date first, then earlier start time on the same day.
// groupByDay needs each day's sales next to each other. planDayRoute then picks the actual visiting order.
// Takes: two sales. Returns: a negative number if `a` goes first, positive if `b` does, 0 if tied.
// Dates ("2026-11-15") and times ("09:00:00") sort correctly as plain text.
function compareStops(a, b) {
  const byDate = (a.sale_date || "").localeCompare(b.sale_date || "");
  if (byDate !== 0) return byDate;
  return (a.start_time || "").localeCompare(b.start_time || "");
}

// Splits the sorted stops into one group per day, so each day gets its own numbered list.
// Takes: stops already sorted by compareStops.
// Returns: [{ date: "2026-11-15", stops: [...] }, ...] in the same order.
function groupByDay(stops) {
  const groups = [];
  stops.forEach((sale) => {
    const last = groups[groups.length - 1];
    // Sorted input means all sales for one day sit next to each other
    if (last && last.date === sale.sale_date) {
      last.stops.push(sale);
    } else {
      groups.push({ date: sale.sale_date, stops: [sale] });
    }
  });
  return groups;
}

// True if the sale has map coordinates, which planDayRoute needs to measure distances.
// Takes: a sale. Returns: true or false.
// Uses != null (not a truthy check) because 0 is a valid latitude or longitude.
// != null catches both null (sale not geocoded) and undefined (column not selected).
function hasCoordinates(sale) {
  return sale.latitude != null && sale.longitude != null;
}

// The current time in the "HH:MM:SS" format planDayRoute uses, e.g. "14:05:09".
// Takes nothing. Returns: the time on this device's clock.
function getCurrentTimeString() {
  const now = new Date();
  return [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, "0")).join(":");
}

// Why planDayRoute left a sale out of the route, in words the buyer understands.
// Takes: the sale, whether its day is today, and the time the plan was made ("HH:MM:SS", or null).
// Returns: the reason text shown after "Skipped <title>:".
// A sale today that has already ended isn't a routing problem, so it gets its own message.
// Times compare correctly as plain text ("09:30:00" < "14:00:00"). The end_time check guards against a missing time.
function getSkipReason(sale, isToday, plannedTime) {
  if (isToday && sale.end_time && sale.end_time <= plannedTime) {
    return "Already over today";
  }
  return "Can't reach it before it closes";
}

// Shows the list of sales to pick from and the stop list built from the picked ones.
// Takes: `sales`, the array of sale rows loaded by the Route server page.
export default function RoutePlanner({ sales }) {
  // The buyer's picks, shared with other pages and saved in the browser by RouteProvider: [{ id, date }, ...]
  const { picks, toggleSale, clearPicks } = useRoute();

  // The ids of the picked sales, in the order they were picked, keeping only ones in `sales`.
  // A saved pick can point at a sale that's no longer in the list (deleted, or over since it was saved),
  // and it must not count as a stop. useMemo keeps the same array between renders, so the
  // expensive `days` calculation below doesn't rerun on every render.
  const selectedIds = useMemo(() => {
    const loadedIds = new Set(sales.map((sale) => sale.id));
    return picks.map((pick) => pick.id).filter((id) => loadedIds.has(id));
  }, [picks, sales]);

  // When the plan was last made: { date: "YYYY-MM-DD", time: "HH:MM:SS" }, or null until the page opens.
  // A route for today can't start before this moment. Kept in state (not read during render) so the plan
  // only changes when the buyer changes their picks or clicks "Update times", not on every re-render.
  const [plannedAt, setPlannedAt] = useState(null);

  // When the page opens, plan from "now". Picks can be saved from an earlier visit (even yesterday),
  // so without this a route for today could start before the buyer even opened the page.
  // It runs in useEffect because the server's clock and time zone can differ from the buyer's.
  useEffect(() => {
    // Setting "now" once after the page loads is the one-time sync this rule warns about
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlannedAt({ date: getTodayString(), time: getCurrentTimeString() });
  }, []);

  // The buyer's location, shared with the Browse page through LocationProvider.
  // `location` is { latitude, longitude } or null. When set, every day's route starts from it.
  const { location, status: locationStatus, requestLocation, clearLocation } = useLocation();

  // The ticked sales grouped by day, with each day's stops put in route order by planDayRoute.
  // Each day: { date, isToday, order, totalMiles, leaveBy, directionsUrls, skipped: [{ sale, reason }] }.
  // useMemo only redoes this when the sales, the ticks or the location change. That matters because the
  // exact search can try hundreds of thousands of orderings per day.
  const days = useMemo(() => {
    const chosen = new Set(selectedIds);
    const sorted = sales.filter((sale) => chosen.has(sale.id)).sort(compareStops);

    return groupByDay(sorted).map((day) => {
      // Sales without coordinates can't be measured, so they don't go into the algorithm
      const mappable = day.stops.filter(hasCoordinates);
      const unmappable = day.stops.filter((sale) => !hasCoordinates(sale));

      // With a location, each day starts there, so the drive to the first stop counts in the miles and times.
      // Without one (start is null), the day begins at the first stop.
      // Today the buyer can't leave before the moment they made the plan, so pass that time.
      // A future day has no such limit: a bare time like "14:05:09" has no date, so on Saturday it would wrongly
      // mean "not before 2:05 PM" and skip morning sales. Leaving it out lets the buyer arrive as the first stop opens.
      const isToday = plannedAt !== null && day.date === plannedAt.date;
      const plan = planDayRoute(mappable, {
        start: location,
        departTime: isToday ? plannedAt.time : undefined,
      });

      return {
        date: day.date,
        isToday,
        order: plan.order,
        totalMiles: plan.totalMiles,
        leaveBy: plan.leaveBy,
        // Google Maps driving links through the stops in our order. More than one if the day is too long for one link.
        // The first link starts at `location`, like the plan, so desktop browsers don't leave the start blank.
        // Without a location (null), no origin is set and Google picks the start
        directionsUrls: buildDirectionsUrls(plan.order, location),
        // Every ticked sale lands either in the route or here, so nothing disappears silently
        skipped: [
          ...plan.skipped.map((sale) => ({ sale, reason: getSkipReason(sale, isToday, plannedAt?.time) })),
          ...unmappable.map((sale) => ({ sale, reason: "No map location for this address" })),
        ],
      };
    });
  }, [sales, selectedIds, location, plannedAt]);

  // Records "now" as the moment the picks changed. Called by every change to the picks.
  function markPlannedNow() {
    setPlannedAt({ date: getTodayString(), time: getCurrentTimeString() });
  }

  // Ticks a sale if it isn't picked yet, or unticks it if it is (RouteProvider saves the change).
  // Takes: the sale (RouteProvider needs its id and date). Used by the checkboxes and the × buttons.
  function toggleStop(sale) {
    toggleSale(sale);
    markPlannedNow();
  }

  // Unticks every sale. Used by the Clear all button.
  function clearAll() {
    clearPicks();
    markPlannedNow();
  }

  const count = selectedIds.length;

  // True when one of the routes is for today. Only today's times depend on the clock (via plannedAt),
  // so only then is the "Times planned at … · Update times" line useful.
  const hasTodayRoute = days.some((day) => day.isToday);

  // A route covers one day, so after the first tick the picker only offers sales on that same date.
  // Every ticked sale shares that date, so the first one is enough. null means nothing is ticked yet.
  // Unticking everything (or "Clear all") sets this back to null and every date shows again.
  const pickedDate = count > 0 ? sales.find((sale) => sale.id === selectedIds[0])?.sale_date ?? null : null;
  const pickable = pickedDate ? sales.filter((sale) => sale.sale_date === pickedDate) : sales;

  // Friendly line when asking for the location didn't work. null means show nothing.
  const locationMessages = {
    denied:
      "No problem! Routes start at your first stop. To start from where you are, allow location access for this site in your browser settings.",
    error: "We couldn't find your location, so routes start at your first stop. Please try again.",
  };
  const locationMessage = locationMessages[locationStatus] ?? null;

  return (
    <div className={styles.layout}>
      <section aria-labelledby="pick-heading">
        <h2 className={pageStyles.heading} id="pick-heading">Pick sales</h2>
        {/* Explains why other dates disappeared and how to get them back */}
        {pickedDate ? (
          <p className={styles.meta} role="status">
            Showing sales on {formatShortDate(pickedDate)} only. Untick them all, or use Clear all, to pick another day.
          </p>
        ) : null}
        <ul className={styles.pickList}>
          {pickable.map((sale) => {
            const checked = selectedIds.includes(sale.id);
            const badge = getDateBadge(sale.sale_date);
            return (
              <li
                // Picked cards get a sage border and tint so it's easy to see what's chosen
                className={`${styles.pickCard} ${checked ? styles.picked : ""}`}
                key={sale.id}
              >
                {/* The whole label is clickable, so tapping anywhere on the card ticks the box */}
                <label className={styles.choice}>
                  <input
                    className={styles.checkbox}
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleStop(sale)}
                  />
                  {badge ? (
                    <span className={styles.badge} aria-hidden="true">
                      <span className={styles.badgeSmall}>{badge.month}</span>
                      <span className={styles.badgeDay}>{badge.day}</span>
                    </span>
                  ) : null}
                  <span className={styles.info}>
                    <span className={styles.pickTitle}>{sale.title}</span>
                    <span className={styles.meta}>
                      {formatShortDate(sale.sale_date)} · {formatTimeRange(sale.start_time, sale.end_time)}
                    </span>
                    <span className={styles.meta}>{sale.address}</span>
                  </span>
                </label>
                {/* Kept outside the label so clicking it opens the sale instead of ticking the box */}
                <Link className={styles.detailsLink} href={`/sales/${sale.id}`}>
                  Details →
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* aria-live makes screen readers announce changes to the stop list */}
      <section className={styles.stops} aria-labelledby="stops-heading" aria-live="polite">
        <div className={styles.stopsHeader}>
          <h2 className={pageStyles.heading} id="stops-heading">Your stops</h2>
          {count > 0 ? (
            <button className={styles.clearAll} type="button" onClick={clearAll}>
              Clear all
            </button>
          ) : null}
        </div>

        {/* Where each day's route starts. The browser only asks for location after the button click */}
        {location ? (
          <p className={styles.meta}>
            Starting from your current location ·{" "}
            <button
              className={styles.clearAll}
              type="button"
              onClick={clearLocation}
              aria-label="Stop starting routes from your current location"
            >
              Remove
            </button>
          </p>
        ) : (
          <div>
            <button
              className={`${buttonStyles.button} ${buttonStyles.secondary}`}
              type="button"
              onClick={requestLocation}
              // Disabled while waiting so a second click can't start a second request
              disabled={locationStatus === "locating"}
            >
              {locationStatus === "locating" ? "Finding your location…" : "Add current location"}
            </button>
            {/* role="status" makes screen readers announce the message when it appears */}
            {locationMessage ? (
              <p className={pageStyles.meta} role="status">
                {locationMessage}
              </p>
            ) : null}
          </div>
        )}

        {/* One stop is enough: the planner still gives "Leave by", the arrival time and a Maps link from
            the buyer's location. This matters since "+ Add to route" on Browse often adds just one sale */}
        {count === 0 ? (
          <div className={styles.stopsEmpty}>
            <p className={pageStyles.stateTitle}>No stops yet</p>
            <p className={pageStyles.meta}>
              Tick a sale to start your route, or use &quot;+ Add to route&quot; on the Browse page.
            </p>
          </div>
        ) : (
          <>
            {/* "1 stop." on its own; "3 stops, in driving order." once there's an order to speak of */}
            <p className={styles.summary}>
              {count === 1
                ? "1 stop."
                : `${count} stops${days.length > 1 ? ` over ${days.length} days` : ""}, in driving order.`}
            </p>

            {/* Today's times are worked out from when the picks last changed. A tab left open goes stale,
                so the button re-plans from right now (same markPlannedNow used by every tick) */}
            {hasTodayRoute && plannedAt ? (
              <p className={styles.meta}>
                Times planned at {formatTime(plannedAt.time)} ·{" "}
                <button className={styles.clearAll} type="button" onClick={markPlannedNow}>
                  Update times
                </button>
              </p>
            ) : null}

            {/* LATER: show these stops as a path on a map */}
            {days.map((day) => (
              <div className={styles.day} key={day.date}>
                {/* Miles are straight-line distance between stops, so real driving will be a bit longer */}
                <h3 className={styles.dayHeading}>
                  {formatShortDate(day.date)} · {day.totalMiles.toFixed(1)} mi
                </h3>
                {/* Only with a start location: without one there's no drive to the first stop to plan for */}
                {location && day.leaveBy ? (
                  <p className={styles.meta}>Leave by {formatTime(day.leaveBy)}</p>
                ) : null}
                {/* Without a location, say how to get "Leave by" instead of leaving a silent gap */}
                {!location && day.order.length > 0 ? (
                  <p className={styles.meta}>Add your current location above to see when to leave.</p>
                ) : null}

                {/* Skip the list when every stop that day was skipped, so there's no empty <ol> */}
                {day.order.length > 0 ? (
                  <ol className={styles.ordered}>
                    {day.order.map((sale, index) => (
                      <li className={styles.stop} key={sale.id}>
                        {/* Number circle; the <ol> already tells screen readers the order */}
                        <span className={pageStyles.stepNumber} aria-hidden="true">{index + 1}</span>
                        <div className={styles.stopInfo}>
                          <Link className={styles.stopTitle} href={`/sales/${sale.id}`}>
                            {sale.title}
                          </Link>
                          {/* Same wording on every stop so the list is easy to scan. Arriving before opening is
                              fine: the route waits until it opens, and the wait is added on the end */}
                          <span className={styles.meta}>
                            Arrive {formatTime(sale.arrivalTime)} · Open {formatTimeRange(sale.start_time, sale.end_time)}
                            {sale.waitMinutes > 0 ? ` · ${sale.waitMinutes} min wait` : ""}
                          </span>
                          <span className={styles.meta}>{sale.address}</span>
                        </div>
                        <button
                          className={styles.remove}
                          type="button"
                          onClick={() => toggleStop(sale)}
                          aria-label={`Remove ${sale.title} from your stops`}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : null}

                {/* Opens turn-by-turn directions in the Maps app (phone) or a new tab (computer).
                    A plain <a>, not <Link>, because it leaves our site */}
                {day.directionsUrls.map((url, index) => (
                  <a
                    className={styles.mapsLink}
                    href={url}
                    key={url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open in Google Maps
                    {day.directionsUrls.length > 1 ? ` (part ${index + 1} of ${day.directionsUrls.length})` : ""} ↗
                  </a>
                ))}

                {/* Ticked sales that didn't fit, with the reason, so they don't vanish silently */}
                {day.skipped.map(({ sale, reason }) => (
                  <p className={styles.meta} key={sale.id}>
                    Skipped {sale.title}: {reason}
                  </p>
                ))}
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
