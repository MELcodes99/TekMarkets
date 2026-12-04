"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV = [
  { href: "/markets", label: "Markets" },
  { href: "/create", label: "Create" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/how-it-works", label: "How it works" },
];

export default function Nav({ mobile = false }: { mobile?: boolean }) {
  const path = usePathname();
  return (
    <nav className={mobile ? "mobile-nav" : "links"}>
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} className={path?.startsWith(n.href) ? "on" : ""}>{n.label}</Link>
      ))}
    </nav>
  );
}
