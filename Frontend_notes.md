# Frontend Notes

Yard Sail: a web app for finding local yard sales and planning a route between them.

CS 4306 team: Roberto / Juan (backend, database, algorithms), Sam / Tabitha (frontend).
Tabitha's branch: `tabitha-dev`.

**MVP:** Create Sale → Store Sale → Browse Sales → Filter/Search → Map → Route Planning.
Login is a placeholder on purpose; auth is outside the current MVP.

---

## 1. Where things stand

| Page | URL | Status |
|---|---|---|
| Home | `/` | ✅ Hero, "How it works" steps, preview of the next 3 upcoming sales |
| Browse | `/browse` | ✅ Filter bar (search, date, tag), removable filter chips, sale cards, "Sort by distance from me" |
| Sale detail | `/sales/[id]` | ✅ Where/When boxes, description, tags, items |
| Create | `/create` | ✅ Saves to Supabase through a server action; the address is turned into coordinates when saved |
| Plan your stops | `/route` | ✅ Pick upcoming sales; each day's stops in driving order, arrival times, wait times, "Leave by", Google Maps links |
| Log in | `/login` | Placeholder only (on purpose) |
| Route optimization | — | ✅ Done by backend (`planDayRoute`), already used on `/route` |
| Map | — | ⏳ Coordinates are ready; waiting on the team to pick a map library |

### Restyle (all 7 phases done)

1. Colors, fonts, header/nav, shared buttons
2. Browse as cards (`SaleCard`) + sale detail layout + empty/error boxes
3. Home page: hero, steps, upcoming sales
4. Browse filter bar and chips
5. Create form
6. Route page
7. Mobile polish

### Other fixes along the way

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

---

## 2. How the app works

### Pages and routing

- A folder in `src/app/` with a `page.js` is a URL (e.g. `src/app/browse/page.js` → `/browse`)
- `src/app/layout.js` wraps every page with the header and nav

### Server pages vs client components

- **Server pages** (`page.js` files) load data from Supabase before the page is sent. They can't use `useState` or `onClick`.
- **Client components** (files starting with `"use client"` in `src/components/`) handle anything interactive: forms, filters, checkboxes.
- Pattern used everywhere: the server page loads the data, then passes it into a client component as a prop.

### Data

- `sales`: `id`, `title`, `address`, `sale_date`, `start_time`, `end_time`, `description`, `tags` (array), plus `user_id`, `created_at`, `latitude`, `longitude`. New sales always get coordinates (Create won't save an address it can't find), but sales created before geocoding (#10) may have `null` ones, so always check before using them.
- `sale_items`: `id`, `sale_id`, `name`
- Form fields are camelCase (`startTime`); database columns are snake_case (`start_time`). `CreateSaleForm.js` maps between them.
- Full schema: `supabase/schema.sql` (reference only, don't run it)
- Env vars go in `.env.local` (never commit): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GEOAPIFY_API_KEY`

### Key files

| What | File |
|---|---|
| Colors, fonts, spacing (change here, updates everywhere) | `src/app/globals.css` |
| Shared page layout, hero, panels, empty/error boxes | `src/styles/page.module.css` |
| Shared buttons (`.button` + `.primary` / `.secondary`) | `src/styles/buttons.module.css` |
| Date/time/tag helpers (`formatSaleDate`, `formatTimeRange`, `uniqueTags`, ...) | `src/lib/formatSale.js` |
| One sale card (Home + Browse) | `src/components/SaleCard.js` |
| Browse filters + card grid | `src/components/BrowseSalesList.js` |
| Create form | `src/components/CreateSaleForm.js` |
| Saving a new sale + geocoding (server action, backend) | `src/app/create/actions.js`, `src/lib/geocode.js` |
| Route picker + stop list | `src/components/RoutePlanner.js` |
| Route ordering, arrival/wait times, "Leave by" (backend) | `src/lib/planRoute.js` |
| Google Maps directions links | `src/lib/mapsLink.js` |
| Miles between two points | `src/lib/distance.js` |
| Buyer's location, shared by Browse and Route (`useLocation()`) | `src/components/LocationProvider.js` |
| Route picks, saved in the browser and shared by every page (`useRoute()`) | `src/components/RouteProvider.js` |
| "Add to route" button (cards + detail page) | `src/components/AddToRouteButton.js` |
| "Get directions" button (detail page) | `src/components/DirectionsLink.js` |
| Header + nav | `src/components/AppHeader.js`, `AppNav.js` |
| Supabase clients (**don't edit**) | `src/lib/supabase/` |
| Old HTML prototype (**don't edit**) | `html/`, `css/` |

### Code conventions

- Comment at the top of every file, on every function/component, and on any non-obvious block
- `BACKEND:` marks where the frontend talks to Supabase; `LATER:` marks features waiting on data
- Every CSS group has a one-line comment; every color variable in `globals.css` says where it's used
- Done means: `npm run lint` passes, create → browse → detail works, looks right on desktop and phone

---

## 3. Next plan: what we can do now (no backend needed)

Ordered by value for the demo. Each phase is small and can be tested on its own.

### Phase A: Loading, 404 and page titles (quick polish)

**Why:** The sale detail page can take ~2 seconds to load and shows nothing while it waits. A bad sale link shows Next.js's plain default 404. Every sale's browser tab just says "Sale details".

1. `loading.js` for Browse, detail, Route and Home: simple placeholder cards that show while Supabase loads
2. `src/app/not-found.js` (and one for `/sales/[id]`): friendly "This sale doesn't exist" page with Browse link
3. `generateMetadata` on `/sales/[id]` so the tab shows the sale's title (also helps when sharing links)
4. Login page: replace the "static prototype" wording with a friendly "Accounts are coming soon" message

### Phase B: "Get directions" on the detail page ✅

**Why:** It's the most common thing a buyer wants from a sale page. The Route page part was already done by backend (#15, #19), so the hard work existed.

1. ✅ Route page: "Open in Google Maps" for each day, starting at the buyer's location (done in #15, #19)
2. ✅ Detail page: "Get directions ↗" (`src/components/DirectionsLink.js`), built with `buildDirectionsUrls([sale], location)` from `src/lib/mapsLink.js`
3. ✅ If the sale has no coordinates, it falls back to the address: `https://www.google.com/maps/dir/?api=1&destination=<address>`
4. No API key, no new dependency, it's just a link

### Phase C: Add to route from anywhere ✅

**Why:** You could only pick stops on the Route page, and refreshing the page lost your picks. Buyers find sales on Browse and detail, so that's where "Add to route" belongs.

1. ✅ Picks are saved in the browser (`localStorage`, as `{ id, date }`) by `RouteProvider.js`, read with `useRoute()`. Days that are over are dropped on load
2. ✅ "+ Add to route" / "✓ In your route" button (`AddToRouteButton.js`) on each `SaleCard` (Browse and Home) and on the detail page. One day per route: sales on another day show a disabled "Route is for <date>"; past sales show no button
3. ✅ Count in the nav, e.g. "Route (3)"
4. ✅ Route page reads the same saved picks and ignores saved ids that aren't in the loaded sales

### Phase D: Make the Route page's new info clear ✅

**Why:** `planDayRoute` (#20) now gives arrival times, wait times and "Leave by", but some of it could confuse buyers. (The old ideas here, catching sales you can't reach in time, are now handled by the planner's `skipped` list.)

1. ✅ Better skip reasons: "Already over today" when a sale today has ended, otherwise "Can't reach it before it closes" (`getSkipReason` in `RoutePlanner.js`)
2. ✅ "Times planned at 7:02 AM · Update times" for today's routes, so a tab left open can refresh its times (`plannedAt` only changes when picks change)
3. ✅ Without a location, "Add your current location above to see when to leave" shows where "Leave by" would be
4. ✅ Same wording on every stop: "Arrive … · Open … – …", plus "· N min wait" when arriving early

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

1. Remove unused CSS classes in `page.module.css` (`.grid`, `.list`, `.placeholder`)
2. Update `README.md`: the "Sale Pages" section still says pages have "almost no styling", and the project structure is missing `route/`, `SaleCard`, `formatSale.js`
3. Small tests for `formatSale.js` using Node's built-in test runner (`node --test`, no new dependency)

---

## 4. Needs a team decision

Bring these to the next team meeting.

| Topic | Question | Why it matters |
|---|---|---|
| Map library | Which one? (e.g. Leaflet + OpenStreetMap is free; Geoapify has map tiles too) | Coordinates are ready, so this is the only thing blocking the map. New dependency, so the team should agree. |
| Route finish time | Could `planDayRoute` also return when the day ends (e.g. "Done by 11:30 AM")? | The page can't work it out cleanly: the 15 minutes per stop is set inside `planRoute.js`. |
| Old sales without coordinates | Should sales created before geocoding (#10) get coordinates filled in? | They go last in "Sort by distance" and show on the Route page as "Skipped: No map location for this address". |
| Security (RLS) | Is Row Level Security on for `sales` and `sale_items`? | Right now anyone with the public key may be able to insert or delete rows. |
| Editing/deleting sales | Do sellers need to fix or remove a sale? | Needs auth (`user_id` is already in the table) or some other way to prove ownership. |
| Photos | Are sale photos in scope? | Would need a Supabase Storage bucket. `SaleCard` has a `LATER:` spot for a photo. |
| Demo data | Can backend add 10–15 realistic sample sales over the next few weeks? | Makes the demo look real and tests filters, Route grouping and the Home preview. |
| Sam / Tabitha split | Who takes which phase? | Avoids two people editing the same file. |

---

## 5. Blocked on backend (frontend steps, ready to go)

### Map (after the library is decided)

1. Map section on Browse (or a `/map` page) as a client component
2. One pin per sale that has coordinates; clicking a pin opens `/sales/[id]`
3. Small map on the detail page (spot marked `LATER:`)
4. On the Route page, show each day's stops as a path (spot marked `LATER:` in `RoutePlanner.js`)
5. Never invent pins for sales without coordinates

Route optimization is no longer blocked: `RoutePlanner.js` already calls `planDayRoute` (see section 1).

---

## 6. Git

- Work on `tabitha-dev`. Never commit to `main` directly.
- `git status` → `git add -A` → `git commit -m "..."` → `git push`
- When a set of phases is done, open a Pull Request from `tabitha-dev` into `main` and have a teammate review it.

---

