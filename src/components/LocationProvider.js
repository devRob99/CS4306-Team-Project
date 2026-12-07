// Shares the buyer's location with every page (Browse sorts by it, Route starts from it),
// so whichever page asks first, the other page can use it without asking again.
// "use client" is needed because it uses state, effects and the browser's geolocation.
// src/app/layout.js wraps the whole app in <LocationProvider>, and components read it with useLocation().
"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

// sessionStorage key. sessionStorage (not localStorage) is wiped when the tab closes,
// so someone's home location isn't left sitting in the browser for the next person.
const STORAGE_KEY = "yardsail:location";

// Starts empty (null). The provider below fills it in. useLocation() checks for null to catch
// a component used outside the provider.
const LocationContext = createContext(null);

// True if `value` looks like { latitude, longitude } with real numbers.
// Guards against a broken or hand-edited sessionStorage entry.
function isValidLocation(value) {
  return Boolean(value) && Number.isFinite(value.latitude) && Number.isFinite(value.longitude);
}

// The sessionStorage helpers are wrapped in try/catch because storage can throw
// (private browsing in some browsers, storage turned off). Then we just don't remember the location.
function saveLocation(location) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(location));
  } catch {
    // Not saved: the location still works until the page is refreshed
  }
}

function forgetLocation() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to remove if storage isn't available
  }
}

// Holds the location and the functions that change it, and gives them to every component inside it.
// Takes: `children`, the rest of the app.
export default function LocationProvider({ children }) {
  // The buyer's location as { latitude, longitude }, or null if we don't have it
  const [location, setLocation] = useState(null);
  // Where the location request is: "idle", "locating", "ready", "denied" or "error"
  const [status, setStatus] = useState("idle");

  // After the first render, restore a location saved earlier in this tab (so a refresh keeps it).
  // This runs in useEffect, not during render, because the server has no sessionStorage: the
  // server HTML is always "no location", and the first browser render must match it (hydration).
  useEffect(() => {
    try {
      // JSON.parse(null) is null, so "nothing saved" falls through to the check below
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
      if (isValidLocation(saved)) {
        // Restoring from storage once after hydration is the one-time sync this rule warns about
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLocation({ latitude: saved.latitude, longitude: saved.longitude });
        setStatus("ready");
      }
    } catch {
      // Storage blocked or bad JSON: start with no location
    }
  }, []);

  // Asks the browser for the buyer's location (the browser shows its own permission prompt the
  // first time). Only call this from a click, never on page load, so the user knows why they're asked.
  // useCallback keeps the same function between renders, so components using it don't re-render for nothing.
  const requestLocation = useCallback(() => {
    // Very old browsers, or pages served over plain HTTP, don't offer geolocation at all
    if (!("geolocation" in navigator)) {
      setStatus("error");
      return;
    }

    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      // Success: keep only the two numbers distanceInMiles and planDayRoute need, and remember them for this tab
      (position) => {
        const next = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setLocation(next);
        setStatus("ready");
        saveLocation(next);
      },
      // Failure: drop any old location so pages go back to their no-location behavior.
      // PERMISSION_DENIED gets its own status because the fix (allow location) is different.
      (error) => {
        setLocation(null);
        forgetLocation();
        setStatus(error.code === error.PERMISSION_DENIED ? "denied" : "error");
      },
      // City-block accuracy is plenty for yard sales, so skip GPS (faster, less battery).
      // Give up after 10 seconds, and reuse a location from the last 5 minutes if the browser has one.
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }, []);

  // Forgets the location everywhere: in state (every page updates) and in sessionStorage.
  const clearLocation = useCallback(() => {
    setLocation(null);
    setStatus("idle");
    forgetLocation();
  }, []);

  // useMemo gives consumers a new object only when something in it changes, so they don't re-render on every provider render
  const value = useMemo(
    () => ({ location, status, requestLocation, clearLocation }),
    [location, status, requestLocation, clearLocation],
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

// Reads the shared location from the nearest <LocationProvider>.
// Returns: { location, status, requestLocation, clearLocation }.
export function useLocation() {
  const context = useContext(LocationContext);
  // Fail loudly instead of quietly returning null if someone forgets the provider
  if (!context) {
    throw new Error("useLocation must be used inside <LocationProvider>");
  }
  return context;
}
