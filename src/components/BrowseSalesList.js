// Search, filters and the grid of sale cards on the Browse page (src/app/browse/page.js).
// "use client" is needed because the filters react to typing. The server page loads the
// sales from Supabase and passes them in, so this component never talks to the database.
"use client";

import { useMemo, useState } from "react";
import pageStyles from "@/styles/page.module.css";
import buttonStyles from "@/styles/buttons.module.css";
import styles from "./BrowseSalesList.module.css";
import SaleCard from "./SaleCard";
import { formatSaleDate, uniqueTags } from "@/lib/formatSale";
import { distanceInMiles } from "@/lib/distance";
import { useLocation } from "./LocationProvider";

// True when a sale has map coordinates. Sales whose address couldn't be geocoded have null ones.
// Uses != null (not a truthy check) because 0 is a valid latitude or longitude.
function hasCoordinates(sale) {
  return sale.latitude != null && sale.longitude != null;
}

// Shows the filter bar, a "Sort by distance from me" button, a "Showing X of Y" line with chips
// for the active filters, and a card for each matching sale.
// Takes: `sales`, the array of sale rows loaded by the Browse server page (with latitude/longitude).
export default function BrowseSalesList({ sales }) {
  // What the user has typed or picked in each filter. "" means that filter is off.
  const [query, setQuery] = useState("");
  const [date, setDate] = useState("");
  const [tag, setTag] = useState("");

  // The buyer's location, shared with the Route page through LocationProvider.
  // `origin` is { latitude, longitude }, or null if we don't have it (not asked yet, or it failed).
  // `locationStatus` is "idle", "locating", "ready", "denied" or "error" and drives the button text
  // and the friendly message under the filter bar.
  const { location: origin, status: locationStatus, requestLocation } = useLocation();

  // Every tag used by any sale, without repeats and in A-Z order, for the Tag dropdown.
  // useMemo only recalculates this when `sales` changes, not on every keystroke.
  const tags = useMemo(() => {
    const names = new Set();
    sales.forEach((sale) => {
      // uniqueTags lowercases, so "Clothes" and "clothes" become one dropdown option
      uniqueTags(sale.tags).forEach((name) => names.add(name));
    });
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [sales]);

  // The sales that pass every active filter. A sale is dropped as soon as one filter rules it out.
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sales.filter((sale) => {
      // Search looks at the title and address together, ignoring upper/lower case
      const haystack = `${sale.title} ${sale.address}`.toLowerCase();
      if (needle && !haystack.includes(needle)) return false;
      if (date && sale.sale_date !== date) return false;
      // Compare against the cleaned-up tags so it matches the lowercase dropdown options
      if (tag && !uniqueTags(sale.tags).includes(tag)) return false;
      return true;
    });
  }, [sales, query, date, tag]);

  // The filtered sales in the order to show them, each paired with its distance in miles
  // (null when we have no location or the sale has no coordinates).
  // Runs after filtering, so changing a filter re-sorts automatically and the filters never break.
  const visible = useMemo(() => {
    const items = filtered.map((sale) => ({
      sale,
      distance: origin && hasCoordinates(sale) ? distanceInMiles(origin, sale) : null,
    }));
    // No location: keep the normal (earliest date first) order from the server
    if (!origin) return items;

    // Dates stay chronological; within one date, nearest first. Sales without coordinates go last
    // in their day, since we can't tell how far they are. sort() is stable, so ties keep the server order.
    // `items` is a new array, so sorting it never reorders the `sales` prop.
    return items.sort((a, b) => {
      const byDate = (a.sale.sale_date || "").localeCompare(b.sale.sale_date || "");
      if (byDate !== 0) return byDate;
      if (a.distance === null) return b.distance === null ? 0 : 1;
      if (b.distance === null) return -1;
      return a.distance - b.distance;
    });
  }, [filtered, origin]);

  // `visible` split into one group per date, for the per-day sections shown when we have a location.
  // Returns: [{ date: "2026-11-15", items: [{ sale, distance }, ...] }, ...] in date order.
  // `visible` is sorted by date, so each day's sales sit next to each other.
  const days = useMemo(() => {
    const groups = [];
    visible.forEach((item) => {
      const last = groups[groups.length - 1];
      if (last && last.date === item.sale.sale_date) {
        last.items.push(item);
      } else {
        groups.push({ date: item.sale.sale_date, items: [item] });
      }
    });
    return groups;
  }, [visible]);

  const filtersActive = Boolean(query.trim() || date || tag);

  // Friendly line under the distance button for each location status. null means show nothing.
  const locationMessages = {
    ready: "Grouped by day, nearest first within each day. Sales without a map location are listed last in their day.",
    denied:
      "No problem! Sales stay in date order. To sort by distance, allow location access for this site in your browser settings.",
    error: "We couldn't find your location, so sales stay in date order. Please try again.",
  };
  const locationMessage = locationMessages[locationStatus] ?? null;

  // Resets every filter so all sales show again.
  function clearFilters() {
    setQuery("");
    setDate("");
    setTag("");
  }

  return (
    <div className={styles.wrap}>
      {/* role="search" tells screen readers this box is for searching the list */}
      <div className={styles.filterBar} role="search">
        <label className={`${styles.field} ${styles.fieldWide}`}>
          <span className={styles.label}>Search</span>
          <input
            className={styles.input}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Title or address"
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Date</span>
          <input
            className={styles.input}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </label>
        <label className={styles.field}>
          <span className={styles.label}>Tag</span>
          <select
            className={styles.input}
            value={tag}
            onChange={(event) => setTag(event.target.value)}
          >
            <option value="">All tags</option>
            {tags.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Sort by distance. Hidden once we have a location (from this page or the Route page), because
          the list is already sorted then. The browser only asks after this click, never on page load */}
      <div>
        {origin ? null : (
          <button
            className={`${buttonStyles.button} ${buttonStyles.primary}`}
            type="button"
            onClick={requestLocation}
            // Disabled while waiting so a second click can't start a second request
            disabled={locationStatus === "locating"}
          >
            {locationStatus === "locating" ? "Finding your location…" : "Sort by distance from me"}
          </button>
        )}
        {/* role="status" makes screen readers announce the message when it appears */}
        <p className={pageStyles.meta} role="status">
          {locationMessage}
        </p>
      </div>

      <div className={styles.resultsBar}>
        {/* aria-live makes screen readers announce the new count when the filters change */}
        <p className={styles.count} aria-live="polite">
          Showing {filtered.length} of {sales.length} {sales.length === 1 ? "sale" : "sales"}
        </p>

        {/* One chip per active filter. Clicking a chip turns off just that filter */}
        {filtersActive ? (
          <div className={styles.chips}>
            {query.trim() ? (
              <button
                className={styles.chip}
                type="button"
                onClick={() => setQuery("")}
                aria-label={`Remove search "${query.trim()}"`}
              >
                “{query.trim()}” <span className={styles.chipX} aria-hidden="true">×</span>
              </button>
            ) : null}
            {date ? (
              <button
                className={styles.chip}
                type="button"
                onClick={() => setDate("")}
                aria-label={`Remove date filter ${formatSaleDate(date)}`}
              >
                {formatSaleDate(date)} <span className={styles.chipX} aria-hidden="true">×</span>
              </button>
            ) : null}
            {tag ? (
              <button
                className={styles.chip}
                type="button"
                onClick={() => setTag("")}
                aria-label={`Remove tag filter ${tag}`}
              >
                {tag} <span className={styles.chipX} aria-hidden="true">×</span>
              </button>
            ) : null}
            <button className={styles.clearAll} type="button" onClick={clearFilters}>
              Clear all
            </button>
          </div>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className={pageStyles.emptyState}>
          <p className={pageStyles.stateTitle}>No sales match your filters.</p>
          <p className={pageStyles.meta}>Try a different search, or clear the filters to see every sale.</p>
          <div className={pageStyles.actions}>
            <button
              className={`${buttonStyles.button} ${buttonStyles.secondary}`}
              type="button"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          </div>
        </div>
      ) : (
        origin ? (
          // With a location: one spaced-out section per date, each sorted nearest first
          days.map((day) => (
            <section className={pageStyles.section} key={day.date} aria-labelledby={`day-${day.date}`}>
              <h2 className={pageStyles.heading} id={`day-${day.date}`}>
                {formatSaleDate(day.date)}
              </h2>
              <ul className={styles.grid}>
                {day.items.map(({ sale, distance }) => (
                  <li key={sale.id}>
                    <SaleCard sale={sale} distance={distance} />
                  </li>
                ))}
              </ul>
            </section>
          ))
        ) : (
          // No location: one list in date order, as the server sent it
          <ul className={styles.grid}>
            {visible.map(({ sale, distance }) => (
              <li key={sale.id}>
                <SaleCard sale={sale} distance={distance} />
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}
