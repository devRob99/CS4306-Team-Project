// "+ Add to route" / "✓ In your route" button for one sale.
// Used on SaleCard.js (Browse and Home cards) and the sale detail page (src/app/sales/[id]/page.js).
// "use client" is needed because it reads and changes the shared picks in RouteProvider.
"use client";

import buttonStyles from "@/styles/buttons.module.css";
import styles from "./AddToRouteButton.module.css";
import { formatShortDate, getTodayString } from "@/lib/formatSale";
import { useRoute } from "./RouteProvider";

// Adds the sale to the buyer's route, or removes it if it's already there.
// Takes: saleId and saleDate ("YYYY-MM-DD"), the two things RouteProvider saves for each pick.
// Shows one of:
//   - nothing, for a sale that's already over (the Route page only loads today onward)
//   - "+ Add to route"
//   - "✓ In your route" (click again to remove)
//   - a disabled "Route is for Fri, Dec 11" when the route is for a different day
export default function AddToRouteButton({ saleId, saleDate }) {
  const { picks, toggleSale } = useRoute();

  // "YYYY-MM-DD" dates compare correctly as plain text
  if (!saleDate || saleDate < getTodayString()) {
    return null;
  }

  const isPicked = picks.some((pick) => pick.id === saleId);

  // A route covers one day, so every pick shares a date and the first one is enough. null means no picks yet.
  // Same "one day per route" rule as the Route page's picker. To switch days, use Clear all on the Route page
  const routeDate = picks.length > 0 ? picks[0].date : null;
  const isOtherDay = !isPicked && routeDate !== null && routeDate !== saleDate;

  if (isOtherDay) {
    return (
      <button className={`${buttonStyles.button} ${styles.addButton}`} type="button" disabled>
        Route is for {formatShortDate(routeDate)}
      </button>
    );
  }

  return (
    <button
      // Picked: outlined, so it reads as "done" instead of another thing to press
      className={`${buttonStyles.button} ${isPicked ? styles.picked : buttonStyles.primary}`}
      type="button"
      // toggleSale only needs `id` and `sale_date`, the same names as a sale row
      onClick={() => toggleSale({ id: saleId, sale_date: saleDate })}
      // Tells screen readers this is an on/off button and whether it's on
      aria-pressed={isPicked}
    >
      {isPicked ? "✓ In your route" : "+ Add to route"}
    </button>
  );
}
