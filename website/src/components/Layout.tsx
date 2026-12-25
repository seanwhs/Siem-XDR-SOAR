import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { BookOpen, FlaskConical, Gamepad2, GraduationCap, Home, Library, LibraryBig, Presentation, Radar } from "lucide-react";
import { cn } from "@/lib/utils";
import { markVisited } from "@/lib/tracker";

const NAV = [
  { to: "/", label: "Home", icon: Home },
  { to: "/books", label: "Books", icon: BookOpen },
  { to: "/tutorials", label: "Tutorials", icon: FlaskConical },
  { to: "/training", label: "Training", icon: Presentation },
  { to: "/live-demo", label: "Live Demo", icon: Radar },
  { to: "/game", label: "Defense Grid", icon: Gamepad2 },
  { to: "/library", label: "Library", icon: LibraryBig },
  { to: "/tracker", label: "Tracker", icon: GraduationCap },
];

export default function Layout() {
  const location = useLocation();
  useEffect(() => {
    // mastery tracker: every route visit is recorded locally
    markVisited(location.pathname);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-[color:var(--line)] bg-[rgba(11,28,44,0.92)] backdrop-blur no-print">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex items-center gap-4 h-14">
          <NavLink to="/" className="flex items-center gap-2 shrink-0">
            <span className="text-[color:var(--accent)] text-xl leading-none">▣</span>
            <span className="font-extrabold tracking-tight text-sm sm:text-base">
              Triad <span className="text-[color:var(--accent)]">Masterclass</span>
            </span>
          </NavLink>
          <nav className="ml-auto flex items-center gap-0.5 sm:gap-1 overflow-x-auto">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.to === "/"}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors",
                    isActive ? "bg-[color:var(--accent-deep)] text-white" : "text-[#9db2c2] hover:text-white hover:bg-[rgba(20,44,66,0.8)]",
                  )
                }
              >
                <n.icon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{n.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-[color:var(--line)] px-6 py-5 text-xs text-[#8fa5b5] no-print">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row gap-2 justify-between">
          <span>SIEM–XDR–SOAR Triad Masterclass — Draft Edition · Sean Wong · MIT (code) / CC BY-SA 4.0 (docs & media)</span>
          <span>All telemetry and figures are illustrative sample data · runs entirely client-side</span>
        </div>
      </footer>
    </div>
  );
}
