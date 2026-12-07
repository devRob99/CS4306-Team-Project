// The stop picker on the /route page ("Plan your stops"). Buyers tick the sales they want
// to visit, and the stop list shows them in order, grouped by day.
// "use client" is needed because ticking boxes changes what's on screen. The server page
// (src/app/route/page.js) loads the sales and passes them in.
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import pageStyles from "@/styles/page.module.css";
import styles from "./RoutePlanner.module.css";
import { formatShortDate, formatTime, formatTimeRange, getDateBadge } from "@/lib/formatSale";
import { planDayRoute } from "@/lib/planRoute";
import { buildDirectionsUrls } from "@/lib/mapsLink";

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

// Shows the list of sales to pick from and the stop list built from the picked ones.
// Takes: `sales`, the array of sale rows loaded by the Route server page.
export default function RoutePlanner({ sales }) {
  // The ids of the sales the buyer has ticked, in the order they ticked them
  const [selectedIds, setSelectedIds] = useState([]);

  // The ticked sales grouped by day, with each day's stops put in route order by planDayRoute.
  // Each day: { date, order, totalMiles, directionsUrls, skipped: [{ sale, reason }] }.
  // useMemo only redoes this when the sales or the ticks change. That matters because the
  // exact search can try hundreds of thousands of orderings per day.
  const days = useMemo(() => {
    const chosen = new Set(selectedIds);
    const sorted = sales.filter((sale) => chosen.has(sale.id)).sort(compareStops);

    return groupByDay(sorted).map((day) => {
      // Sales without coordinates can't be measured, so they don't go into the algorithm
      const mappable = day.stops.filter(hasCoordinates);
      const unmappable = day.stops.filter((sale) => !hasCoordinates(sale));

      // No start location yet, so the day begins at the first stop, when the earliest sale opens
      const plan = planDayRoute(mappable);

      return {
        date: day.date,
        order: plan.order,
        totalMiles: plan.totalMiles,
        // Google Maps driving links through the stops in our order. More than one if the day is too long for one link
        directionsUrls: buildDirectionsUrls(plan.order),
        // Every ticked sale lands either in the route or here, so nothing disappears silently
        skipped: [
          ...plan.skipped.map((sale) => ({ sale, reason: "Closes before you could get there" })),
          ...unmappable.map((sale) => ({ sale, reason: "No map location for this address" })),
        ],
      };
    });
  }, [sales, selectedIds]);

  // Ticks a sale if it isn't picked yet, or unticks it if it is.
  // Takes: the sale's id. Used by the checkboxes and the × buttons in the stop list.
  function toggleSale(id) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );
  }

  const count = selectedIds.length;

  return (
    <div className={styles.layout}>
      <section aria-labelledby="pick-heading">
        <h2 className={pageStyles.heading} id="pick-heading">Pick sales</h2>
        <ul className={styles.pickList}>
          {sales.map((sale) => {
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
                    onChange={() => toggleSale(sale.id)}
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
            <button className={styles.clearAll} type="button" onClick={() => setSelectedIds([])}>
              Clear all
            </button>
          ) : null}
        </div>

        {count < 2 ? (
          <div className={styles.stopsEmpty}>
            <p className={pageStyles.stateTitle}>
              {count === 0 ? "No stops yet" : "1 stop picked"}
            </p>
            <p className={pageStyles.meta}>
              Tick at least two sales to build your stop list.
            </p>
          </div>
        ) : (
          <>
            <p className={styles.summary}>
              {count} stops{days.length > 1 ? ` over ${days.length} days` : ""}, in driving order.
            </p>

            {/* LATER: show these stops as a path on a map */}
            {days.map((day) => (
              <div className={styles.day} key={day.date}>
                {/* Miles are straight-line distance between stops, so real driving will be a bit longer */}
                <h3 className={styles.dayHeading}>
                  {formatShortDate(day.date)} · {day.totalMiles.toFixed(1)} mi
                </h3>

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
                          {/* Arriving before opening is fine: the route waits until it opens */}
                          <span className={styles.meta}>
                            Arrive {formatTime(sale.arrivalTime)} · Open {formatTimeRange(sale.start_time, sale.end_time)}
                          </span>
                          <span className={styles.meta}>{sale.address}</span>
                        </div>
                        <button
                          className={styles.remove}
                          type="button"
                          onClick={() => toggleSale(sale.id)}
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
