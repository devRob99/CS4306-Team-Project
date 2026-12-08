// Shares the buyer's route picks (the sales they want to visit) with every page, and remembers them
// in the browser so they survive a refresh, moving between pages, and closing the tab.
// Used by the Route page (RoutePlanner.js), the "Add to route" buttons (AddToRouteButton.js) and the nav count (AppNav.js).
// "use client" is needed because it uses state, effects and the browser's localStorage.
// src/app/layout.js wraps the whole app in <RouteProvider>, and components read it with useRoute().
// Built the same way as LocationProvider.js.
"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getTodayString } from "@/lib/formatSale";

// localStorage key. localStorage (not sessionStorage like the location) keeps picks after the tab
// closes: a list of sales isn't private the way someone's home location is.
const STORAGE_KEY = "yardsail:route";

// Starts empty (null). The provider below fills it in. useRoute() checks for null to catch
// a component used outside the provider.
const RouteContext = createContext(null);

// True if `value` looks like one saved pick: { id: "uuid text", date: "YYYY-MM-DD" }.
// Guards against a broken or hand-edited localStorage entry.
function isValidPick(value) {
  return Boolean(value) && typeof value.id === "string" && typeof value.date === "string";
}

// The localStorage helpers are wrapped in try/catch because storage can throw
// (private browsing in some browsers, storage turned off). Then picks just last until a refresh.
function savePicks(picks) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(picks));
  } catch {
    // Not saved: the picks still work until the page is refreshed
  }
}

// Reads the saved picks. Takes nothing. Returns: an array of picks, or [] if nothing usable is saved.
function loadPicks() {
  try {
    // JSON.parse(null) is null, so "nothing saved" becomes [] below
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved.filter(isValidPick) : [];
  } catch {
    return []; // Storage blocked or bad JSON: start with no picks
  }
}

// Holds the picks and the functions that change them, and gives them to every component inside it.
// Takes: `children`, the rest of the app.
export default function RouteProvider({ children }) {
  // The picked sales, in the order they were picked: [{ id, date }, ...].
  // The date is saved with each id so we can drop past days and check "same day as the route?"
  // without loading the sale from Supabase.
  const [picks, setPicks] = useState([]);

  // After the first render, restore picks saved earlier. This runs in useEffect, not during render,
  // because the server has no localStorage: the first browser render must match the server HTML (hydration).
  useEffect(() => {
    // Drop picks for days that are over. The Route page only loads sales from today onward,
    // so these could never be planned, and they'd make the nav count wrong.
    // "YYYY-MM-DD" dates compare correctly as plain text
    const today = getTodayString();
    const current = loadPicks().filter((pick) => pick.date >= today);
    // Restoring from storage once after hydration is the one-time sync this rule warns about
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPicks(current);
    savePicks(current);
  }, []);

  // Adds a sale to the picks if it isn't there yet, or removes it if it is.
  // Takes: a sale (needs `id` and `sale_date`). Used by the Route page and the "Add to route" buttons.
  // Saves right away, in the same step, so storage always matches what's on screen.
  const toggleSale = useCallback(
    (sale) => {
      const isPicked = picks.some((pick) => pick.id === sale.id);
      const next = isPicked
        ? picks.filter((pick) => pick.id !== sale.id)
        : [...picks, { id: sale.id, date: sale.sale_date }];
      setPicks(next);
      savePicks(next);
    },
    [picks],
  );

  // Removes every pick. Used by the Route page's Clear all button.
  const clearPicks = useCallback(() => {
    setPicks([]);
    savePicks([]);
  }, []);

  // useMemo gives consumers a new object only when something in it changes, so they don't re-render on every provider render
  const value = useMemo(() => ({ picks, toggleSale, clearPicks }), [picks, toggleSale, clearPicks]);

  return <RouteContext.Provider value={value}>{children}</RouteContext.Provider>;
}

// Reads the shared picks from the nearest <RouteProvider>.
// Returns: { picks, toggleSale, clearPicks }. `picks` is [{ id, date }, ...].
export function useRoute() {
  const context = useContext(RouteContext);
  // Fail loudly instead of quietly returning null if someone forgets the provider
  if (!context) {
    throw new Error("useRoute must be used inside <RouteProvider>");
  }
  return context;
}
