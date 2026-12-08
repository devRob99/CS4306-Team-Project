// "Get directions ↗" button on the sale detail page (src/app/sales/[id]/page.js).
// Opens Google Maps with driving directions to one sale.
// "use client" is needed because it reads the buyer's location from LocationProvider, which lives in the browser.
// The server page passes in only the three fields this needs.
"use client";

import buttonStyles from "@/styles/buttons.module.css";
import { buildDirectionsUrls } from "@/lib/mapsLink";
import { useLocation } from "./LocationProvider";

// Builds the Google Maps link to a sale.
// Takes: address (text), latitude and longitude (numbers, or null for sales that were never geocoded),
//        and start (the buyer's { latitude, longitude }, or null).
// Returns: the URL as text.
function getDirectionsUrl(address, latitude, longitude, start) {
  // != null (not a truthy check) because 0 is a valid coordinate
  if (latitude != null && longitude != null) {
    // One stop is one link, so take the first (and only) URL. With a start, the directions begin there
    return buildDirectionsUrls([{ latitude, longitude }], start)[0];
  }

  // Older sales have no coordinates, so let Google look up the address itself.
  // URLSearchParams escapes spaces and commas in the address for us
  const params = new URLSearchParams({ api: "1", travelmode: "driving", destination: address });
  return `https://www.google.com/maps/dir/?${params}`;
}

// Shows the "Get directions ↗" link.
// Takes: address, latitude, longitude of the sale. Shows: a button-style link that opens Google Maps in a new tab.
export default function DirectionsLink({ address, latitude, longitude }) {
  // The location shared with Browse and Route. null until the buyer adds it on one of those pages.
  // Without it, Google picks the start: the phone app uses GPS, a desktop browser asks the buyer
  const { location } = useLocation();

  const url = getDirectionsUrl(address, latitude, longitude, location);

  // A plain <a>, not <Link>, because it leaves our site. noopener noreferrer stops the new tab
  // from being able to control this page
  return (
    <a
      className={`${buttonStyles.button} ${buttonStyles.secondary}`}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      Get directions ↗
    </a>
  );
}
