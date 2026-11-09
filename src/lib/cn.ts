import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Composición segura de clases Tailwind (las posteriores ganan). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
