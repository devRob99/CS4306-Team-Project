# Frontend Notes

Yard Sail: a web app for finding local yard sales and planning a route between them.

CS 4306 team: Roberto / Juan (backend, database, algorithms), Sam / Tabitha (frontend).
Tabitha's branch: `tabitha-dev`.

**MVP:** Create Sale → Store Sale → Browse Sales → Filter/Search → Map → Route Planning.
Login is a placeholder on purpose; auth is outside the current MVP.

**Contents:** 1. Where things stand · 2. What's been done · 3. How the app works · 4. Plan for the future · 5. Needs a team decision · 6. Git

---

## 1. Where things stand

| Page | URL | Status |
|---|---|---|
| Home | `/` | ✅ Hero, "How it works" steps, the next 3 upcoming sales (with "Add to route") |
| Browse | `/browse` | ✅ Search, date and tag filters, filter chips, sale cards, "Sort by distance from me", "Add to route" on each card |
| Sale detail | `/sales/[id]` | ✅ Where/When boxes, description, tags, items, "Add to route", "Get directions ↗" |
| Create | `/create` | ✅ Saves to Supabase through a server action; the address is turned into coordinates when saved (needs the Geoapify key, see section 3) |
| Plan your stops | `/route` | ✅ Picks saved in the browser; from 1 stop, each day in driving order with arrival and wait times, "Leave by", skip reasons, Google Maps links. One day at a time for now (see Phase I) |
| Log in | `/login` | Placeholder only (on purpose) |
| Route optimization | — | ✅ Done by backend (`planDayRoute`) and used on `/route` |
| Map | — | ⏳ Coordinates are ready; waiting on the team to pick a map library |

---

## 2. What's been done

### Restyle (all 7 phases)

1. Colors, fonts, header/nav, shared buttons
2. Browse as cards (`SaleCard`) + sale detail layout + empty/error boxes
3. Home page: hero, steps, upcoming sales
4. Browse filter bar and chips
5. Create form
6. Route page
7. Mobile polish

### Early fixes

- Tags are lowercased and de-duplicated when saved and when shown (fixed React's duplicate key warning)
- The route page is "Plan your stops" and works for any day
- Dates no longer show a day early (time zone bug), times show as "9:00 AM"

### Backend work now in the app (Roberto / Juan, PRs #7–#20)

- **Geocoding (#7–#11):** when a sale is created, `src/app/create/actions.js` turns the address into `latitude`/`longitude` with Geoapify. If the address can't be found, the sale is not saved and the form asks the seller to fix the address.
- **Distance (#12):** `distanceInMiles(a, b)` in `src/lib/distance.js` gives the straight-line miles between two points.
- **Route planner (#13, #14, #17, #20):** `planDayRoute` in `src/lib/planRoute.js` orders one day's sales to keep driving short while reaching each sale while it's open.
  - Gives back each stop's `arrivalTime` and `waitMinutes`, the day's `totalMiles`, `leaveBy` (when to leave), and `skipped` (sales that didn't fit).
  - For **today**, the route can't start before the moment the buyer made their picks. For a **future day**, the buyer arrives at the first stop as it opens.
- **Google Maps links (#15, #19):** `buildDirectionsUrls(stops, start)` in `src/lib/mapsLink.js` builds "Open in Google Maps" links for a day. With the buyer's location, the first link starts there (so it works on desktop too).
- **Shared location (#16, #18):** `LocationProvider` remembers the buyer's location for the tab, so Browse (sort by distance) and Route (start point) share it and only ask once.

### Frontend round 2 (Tabitha, December 2026)

These build on the backend work above. Old phase letters are kept so earlier messages still make sense.

- **Notes updated** to match the backend work (this file).
- **Phase D: clearer Route page** (`RoutePlanner.js`)
  - Skip reasons: "Already over today" for today's sales that have ended, otherwise "Can't reach it before it closes" (`getSkipReason`)
  - "Times planned at 7:02 AM · Update times" for today's routes, so a tab left open can refresh its times
  - Without a location: "Add your current location above to see when to leave"
  - Same wording on every stop: "Arrive … · Open … – …", plus "· N min wait" when arriving early
- **Phase B: "Get directions ↗" on the detail page** (`DirectionsLink.js`)
  - Reuses `buildDirectionsUrls([sale], location)`, so it starts from the buyer's location when they've shared it
  - Falls back to the street address for older sales without coordinates
- **Phase C: picks are saved, "Add to route" from anywhere**
  - `RouteProvider.js` keeps the picks in `localStorage` as `{ id, date }`, shared by every page through `useRoute()`. Days that are over are dropped when the app loads
  - `AddToRouteButton.js` on Browse/Home cards and the detail page: "+ Add to route" / "✓ In your route". Sales on another day show a disabled "Route is for <date>"; past sales get no button
  - Nav shows "Route (3)"
  - The Route page reads the same picks, ignores saved ids that aren't in the loaded sales, and plans today's times from when the page opens
- **One-stop routes:** the stop list, "Leave by" and Maps link now show from 1 pick (it used to need 2). One pick reads "1 stop."

---

## 3. How the app works

### Setup

- Env vars go in `.env.local` (never commit): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GEOAPIFY_API_KEY`
- **Without `GEOAPIFY_API_KEY`, Create can't save any sale.** The form says "We couldn't check the address right now", and the terminal running `npm run dev` says `GEOAPIFY_API_KEY is not set`. Ask Roberto / Juan for the key (or make a free one at geoapify.com), add it to `.env.local`, then restart `npm run dev` (env files are only read at start-up).
- `.env.example` keeps placeholders only.

### Pages and routing

- A folder in `src/app/` with a `page.js` is a URL (e.g. `src/app/browse/page.js` → `/browse`)
- `src/app/layout.js` wraps every page with the header, nav and the two providers below

### Server pages vs client components

- **Server pages** (`page.js` files) load data from Supabase before the page is sent. They can't use `useState` or `onClick`.
- **Client components** (files starting with `"use client"` in `src/components/`) handle anything interactive: forms, filters, checkboxes.
- Pattern used everywhere: the server page loads the data, then passes it into a client component as a prop. A server component can show a small client component inside it (e.g. `SaleCard` shows `AddToRouteButton`).

### Shared browser state (providers)

Two providers in `layout.js` share data between pages that only the browser knows:

| Provider | Hook | Holds | Saved in |
|---|---|---|---|
| `LocationProvider.js` | `useLocation()` | The buyer's location, and asking for it | `sessionStorage` (gone when the tab closes, for privacy) |
| `RouteProvider.js` | `useRoute()` | Route picks `[{ id, date }]`, `toggleSale(sale)`, `clearPicks()` | `localStorage` (kept after the tab closes) |

Both load their saved value in a `useEffect` after the page appears, so the server HTML and the first browser render match. That's why the nav count shows a moment after the page.

### Data

- `sales`: `id` (uuid), `title`, `address`, `sale_date`, `start_time`, `end_time`, `description`, `tags` (array), plus `user_id`, `created_at`, `latitude`, `longitude`. New sales always get coordinates (Create won't save an address it can't find), but sales created before geocoding (#10) may have `null` ones, so always check before using them.
- `sale_items`: `id`, `sale_id`, `name`
- Form fields are camelCase (`startTime`); database columns are snake_case (`start_time`). `CreateSaleForm.js` maps between them.
- Full schema: `supabase/schema.sql` (reference only, don't run it)

### Key files

| What | File |
|---|---|
| Colors, fonts, spacing (change here, updates everywhere) | `src/app/globals.css` |
| Shared page layout, hero, panels, empty/error boxes | `src/styles/page.module.css` |
| Shared buttons (`.button` + `.primary` / `.secondary`) | `src/styles/buttons.module.css` |
| Date/time/tag helpers (`formatSaleDate`, `formatTimeRange`, `getTodayString`, ...) | `src/lib/formatSale.js` |
| One sale card (Home + Browse) | `src/components/SaleCard.js` |
| Browse filters + card grid | `src/components/BrowseSalesList.js` |
| Create form | `src/components/CreateSaleForm.js` |
| Saving a new sale + geocoding (server action, backend) | `src/app/create/actions.js`, `src/lib/geocode.js` |
| Route picker + stop list | `src/components/RoutePlanner.js` |
| Route ordering, arrival/wait times, "Leave by" (backend) | `src/lib/planRoute.js` |
| Google Maps directions links | `src/lib/mapsLink.js` |
| Miles between two points | `src/lib/distance.js` |
| Buyer's location (`useLocation()`) | `src/components/LocationProvider.js` |
| Route picks (`useRoute()`) | `src/components/RouteProvider.js` |
| "Add to route" button (cards + detail page) | `src/components/AddToRouteButton.js` |
| "Get directions" button (detail page) | `src/components/DirectionsLink.js` |
| Header + nav (with the "Route (3)" count) | `src/components/AppHeader.js`, `AppNav.js` |
| Supabase clients (**don't edit**) | `src/lib/supabase/` |
| Old HTML prototype (**don't edit**) | `html/`, `css/` |

### Code conventions

- Comment at the top of every file, on every function/component, and on any non-obvious block
- `BACKEND:` marks where the frontend talks to Supabase; `LATER:` marks features waiting on data
- Every CSS group has a one-line comment; every color variable in `globals.css` says where it's used
- Done means: `npm run lint` passes, create → browse → detail → route works, looks right on desktop and phone

---

## 4. Plan for the future

Ordered by value for the demo. Each phase is small and can be tested on its own. Phases B, C and D are done (section 2).

### Phase I: Routes over several days (next up, check with Roberto first)

**Why:** A buyer may want to plan this Saturday and also keep a sale next Wednesday they have their eye on. Right now a route is locked to one day: after the first pick, other days are hidden on Route and show "Route is for <date>" on Browse.

**Good news:** the planner already handles several days. `RoutePlanner.js` groups picks by day and plans each day on its own (own order, miles, "Leave by", Maps link). Future days already plan to arrive as the first sale opens. Only the lock stands in the way.

**First:** Roberto added the one-day lock (`pickedDate` in `RoutePlanner.js`) in #18. Ask him if there was a reason before removing it.

1. `RoutePlanner.js`: remove the one-day lock and the "Showing sales on … only" message; the picker always shows every upcoming sale
2. `RoutePlanner.js`: group the picker by day with a date heading, so a long list stays easy to scan
3. `AddToRouteButton.js`: remove the disabled "Route is for <date>" state; every upcoming sale gets "+ Add to route" / "✓ In your route"
4. `RouteProvider.js`: no change (it already saves each pick's date and drops days that are over)
5. Update this file (Phase C wording)
6. Maybe later: fold away days after the soonest one if the stop list feels long. Only if testing shows it's cluttered

### Phase A: Loading, 404 and page titles (quick polish, suggested for Sam)

**Why:** The sale detail page can take ~2 seconds to load and shows nothing while it waits. A bad sale link shows Next.js's plain default 404. Every sale's browser tab just says "Sale details".

1. `loading.js` for Browse, detail, Route and Home: simple placeholder cards that show while Supabase loads
2. `src/app/not-found.js` (and one for `/sales/[id]`): friendly "This sale doesn't exist" page with Browse link
3. `generateMetadata` on `/sales/[id]` so the tab shows the sale's title (also helps when sharing links)
4. Login page: replace the "static prototype" wording with a friendly "Accounts are coming soon" message

### Phase E: Better Browse

**Why:** As more sales are added, buyers need quicker ways to narrow the list.

1. Quick date chips: "Today", "This weekend", "Next 7 days"
2. Hide past sales by default, with a "Show past sales" toggle
3. Sort dropdown: soonest first / newest posted

### Phase F: Create form safety

**Why:** Stop easy mistakes before they're saved.

1. Don't allow dates in the past (`min` on the date field + a validation message)
2. Character limits on title and description, with a counter
3. Warn before leaving the page with unsaved typing

### Phase G: Sharing and calendar (optional extras)

1. "Share" button on the detail page (copies the link, or opens the phone's share menu)
2. "Add to calendar" button that downloads an `.ics` file with the date, time and address

### Phase H: Tidy-up and docs

1. `README.md` setup: add `GEOAPIFY_API_KEY` and how to get it (see section 3), so new teammates don't hit the "couldn't check the address" error
2. `README.md`: the "Sale Pages" section still says pages have "almost no styling", and the project structure is missing `route/`, the providers and the new components
3. Remove unused CSS classes in `page.module.css` (`.grid`, `.list`, `.placeholder`)
4. Small tests for `formatSale.js` using Node's built-in test runner (`node --test`, no new dependency)

### Map (blocked: waiting on a map library choice)

1. Map section on Browse (or a `/map` page) as a client component
2. One pin per sale that has coordinates; clicking a pin opens `/sales/[id]`
3. Small map on the detail page (spot marked `LATER:`)
4. On the Route page, show each day's stops as a path (spot marked `LATER:` in `RoutePlanner.js`)
5. Never invent pins for sales without coordinates

---

## 5. Needs a team decision

Bring these to the next team meeting.

| Topic | Question | Why it matters |
|---|---|---|
| One-day route lock | Roberto: was there a reason for `pickedDate` (#18)? OK to allow several days? | Blocks Phase I. |
| Geoapify key | How do we share the key safely with everyone who runs the app? | Without it, nobody can create a sale locally. |
| Missing-key message | Could Create say something clearer than "try again in a moment" when the key is missing? (Roberto's `actions.js`) | Trying again never works for a setup problem, so the message sends people the wrong way. |
| Map library | Which one? (e.g. Leaflet + OpenStreetMap is free; Geoapify has map tiles too) | Coordinates are ready, so this is the only thing blocking the map. New dependency, so the team should agree. |
| Route finish time | Could `planDayRoute` also return when the day ends (e.g. "Done by 11:30 AM")? | The page can't work it out cleanly: the 15 minutes per stop is set inside `planRoute.js`. |
| Old sales without coordinates | Should sales created before geocoding (#10) get coordinates filled in? | They go last in "Sort by distance" and show on the Route page as "Skipped: No map location for this address". |
| Security (RLS) | Is Row Level Security on for `sales` and `sale_items`? | Right now anyone with the public key may be able to insert or delete rows. |
| Editing/deleting sales | Do sellers need to fix or remove a sale? | Needs auth (`user_id` is already in the table) or some other way to prove ownership. |
| Photos | Are sale photos in scope? | Would need a Supabase Storage bucket. `SaleCard` has a `LATER:` spot for a photo. |
| Demo data | Can backend add 10–15 realistic sample sales over the next few weeks? | Makes the demo look real and tests filters, Route grouping and the Home preview. |
| Sam / Tabitha split | Who takes which phase? Suggested: Tabitha Phase I (Route files), Sam Phase A (separate pages) | Avoids two people editing the same file. |

---

## 6. Git

- Work on `tabitha-dev`. Never commit to `main` directly.
- `git status` → `git add -A` → `git commit -m "..."` → `git push`
- When a set of phases is done, open a Pull Request from `tabitha-dev` into `main` and have a teammate review it.
