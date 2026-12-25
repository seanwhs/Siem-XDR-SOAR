import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function withBase(path: string): string {
  // import.meta.env.BASE_URL is "/" or "/RepoName/" on GitHub Pages
  const base = import.meta.env.BASE_URL ?? "/";
  return (base.endsWith("/") ? base.slice(0, -1) : base) + path;
}
