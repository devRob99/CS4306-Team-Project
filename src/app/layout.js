import { DM_Sans, Inter } from "next/font/google";
import "./globals.css";
import AppHeader from "@/components/AppHeader";
import LocationProvider from "@/components/LocationProvider";
import RouteProvider from "@/components/RouteProvider";

// Load the site fonts. Each one creates a CSS variable, and globals.css decides
// where each font is used (--font-heading and --font-body).
const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata = {
  title: "Yard Sail",
  description: "Find local yard sales and plan your stops",
};

// Wraps every page. Takes the current page as `children` and shows it below the header.
// This stays a server component. It can still render the client providers: the pages
// arrive as `children` that are already rendered, so they don't turn into client code.
export default function RootLayout({ children }) {
  return (
    // The font classes go on <html> so the font variables work on every page.
    <html lang="en" className={`${dmSans.variable} ${inter.variable}`}>
      <body>
        {/* Shares the buyer's location between Browse and Route (and any page added later) */}
        <LocationProvider>
          {/* Shares the buyer's route picks with every page and keeps them after a refresh */}
          <RouteProvider>
            <AppHeader />
            {children}
          </RouteProvider>
        </LocationProvider>
      </body>
    </html>
  );
}
