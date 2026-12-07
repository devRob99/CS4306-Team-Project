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

  // The user's location for "Sort by distance from me", as { latitude, longitude }.
  // null means we don't have it (not asked yet, or it failed), so the list keeps its normal order.
  const [origin, setOrigin] = useState(null);
  // Where the location request is: "idle", "locating", "ready", "denied" or "error".
  // Drives the button text and the friendly message under the filter bar.
  const [locationStatus, setLocationStatus] = useState("idle");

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

    // Nearest first. Sales without coordinates go last, since we can't tell how far they are.
    // sort() is stable, so sales at the same distance (or both unknown) keep their date order.
    // `items` is a new array, so sorting it never reorders the `sales` prop.
    return items.sort((a, b) => {
      if (a.distance === null) return b.distance === null ? 0 : 1;
      if (b.distance === null) return -1;
      return a.distance - b.distance;
    });
  }, [filtered, origin]);

  const filtersActive = Boolean(query.trim() || date || tag);

  // Friendly line under the distance button for each location status. null means show nothing.
  const locationMessages = {
    ready: "Sorted nearest first. Sales without a map location are listed last.",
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

  // Runs when the user clicks "Sort by distance from me". Asks the browser for the user's location
  // (the browser shows its own permission prompt the first time). Only called from a click, never
  // on page load, so the user knows why they're being asked.
  function sortByDistance() {
    // Very old browsers, or pages served over plain HTTP, don't offer geolocation at all
    if (!("geolocation" in navigator)) {
      setLocationStatus("error");
      return;
    }

    setLocationStatus("locating");
    navigator.geolocation.getCurrentPosition(
      // Success: keep only the two numbers distanceInMiles needs
      (position) => {
        setOrigin({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocationStatus("ready");
      },
      // Failure: drop any old location so the list goes back to its normal order.
      // PERMISSION_DENIED gets its own message because the fix (allow location) is different.
      (error) => {
        setOrigin(null);
        setLocationStatus(error.code === error.PERMISSION_DENIED ? "denied" : "error");
      },
      // City-block accuracy is plenty for yard sales, so skip GPS (faster, less battery).
      // Give up after 10 seconds, and reuse a location from the last 5 minutes if the browser has one.
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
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

      {/* Sort by distance: the browser only asks for location after this click, never on page load */}
      <div>
        <button
          className={`${buttonStyles.button} ${buttonStyles.primary}`}
          type="button"
          onClick={sortByDistance}
          // Disabled while waiting so a second click can't start a second request
          disabled={locationStatus === "locating"}
        >
          {locationStatus === "locating" ? "Finding your location…" : "Sort by distance from me"}
        </button>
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
        <ul className={styles.grid}>
          {/* `visible` is the filtered list, sorted nearest first once we have the user's location */}
          {visible.map(({ sale, distance }) => (
            <li key={sale.id}>
              <SaleCard sale={sale} distance={distance} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
