// This must be a client component because usePathname reads the URL in the browser,
// and the Route link's count comes from the route picks in RouteProvider.
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./AppNav.module.css";
import { useRoute } from "./RouteProvider";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/browse", label: "Browse" },
  { href: "/route", label: "Route" },
  { href: "/create", label: "Sell" },
  { href: "/login", label: "Log In" },
];

// Main navigation links in the header. Takes no inputs.
// Shows a link for each page and highlights the page you are on.
// The Route link shows how many sales are picked, e.g. "Route (3)".
export default function AppNav() {
  const pathname = usePathname();
  const { picks } = useRoute();

  return (
    <nav className={styles.nav} aria-label="Primary navigation">
      {navItems.map((item) => {
        // Exact match, or a page inside that section. Home only matches "/" exactly.
        const isCurrent = pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            className={isCurrent ? `${styles.link} ${styles.current}` : styles.link}
            href={item.href}
            key={item.href}
            // Tells screen readers which link is the current page.
            aria-current={isCurrent ? "page" : undefined}
          >
            {item.label}
            {/* Picks load from the browser after the page appears, so the count shows a moment later.
                It can include a sale deleted since it was picked; the Route page leaves those out */}
            {item.href === "/route" && picks.length > 0 ? ` (${picks.length})` : null}
          </Link>
        );
      })}
    </nav>
  );
}
