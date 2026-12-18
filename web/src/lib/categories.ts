import type { LucideIcon } from "lucide-react";
import { Banknote, Briefcase, Bus, GraduationCap, HeartPulse, House, ShoppingBasket, Zap } from "lucide-react";

export type CategoryTag =
  | "Education"
  | "Health"
  | "Housing"
  | "Utilities"
  | "Groceries"
  | "Transport"
  | "Business"
  | "Cash";

export type MerchantCategoryTag = Exclude<CategoryTag, "Cash">;

export interface CategoryMeta {
  tag: CategoryTag;
  label: string;
  blurb: string;
  example: string;
  icon: LucideIcon;
  /** Solid colour for rings and dots. */
  color: string;
  /** Soft background tint. */
  tint: string;
}

export const CATEGORIES: Record<CategoryTag, CategoryMeta> = {
  Education: {
    tag: "Education",
    label: "Education",
    blurb: "School fees, books, uniforms",
    example: "Schools, colleges, bookshops",
    icon: GraduationCap,
    color: "#4F46E5",
    tint: "#EEF0FF",
  },
  Health: {
    tag: "Health",
    label: "Health",
    blurb: "Clinics, pharmacies, insurance",
    example: "Hospitals, pharmacies, labs",
    icon: HeartPulse,
    color: "#E11D48",
    tint: "#FFEEF2",
  },
  Housing: {
    tag: "Housing",
    label: "Rent & housing",
    blurb: "Rent, repairs, building",
    example: "Landlords, estate agents",
    icon: House,
    color: "#D97706",
    tint: "#FFF4E2",
  },
  Utilities: {
    tag: "Utilities",
    label: "Utilities",
    blurb: "Power, water, internet",
    example: "Electricity, water, data",
    icon: Zap,
    color: "#0284C7",
    tint: "#E8F5FD",
  },
  Groceries: {
    tag: "Groceries",
    label: "Food & groceries",
    blurb: "Market and supermarket",
    example: "Supermarkets, market stalls",
    icon: ShoppingBasket,
    color: "#16A34A",
    tint: "#EAF8EE",
  },
  Transport: {
    tag: "Transport",
    label: "Transport",
    blurb: "Fares and fuel",
    example: "Bus companies, fuel stations",
    icon: Bus,
    color: "#7C3AED",
    tint: "#F3EEFF",
  },
  Business: {
    tag: "Business",
    label: "Business supplies",
    blurb: "Stock and tools for a small business",
    example: "Wholesalers, suppliers",
    icon: Briefcase,
    color: "#475569",
    tint: "#EEF1F5",
  },
  Cash: {
    tag: "Cash",
    label: "Pocket money",
    blurb: "Free to spend anywhere",
    example: "Withdrawn to the family's own wallet",
    icon: Banknote,
    color: "#0F766E",
    tint: "#E6F6F4",
  },
};

export const CATEGORY_ORDER: CategoryTag[] = [
  "Education",
  "Health",
  "Groceries",
  "Housing",
  "Utilities",
  "Transport",
  "Business",
  "Cash",
];

export const MERCHANT_CATEGORIES = CATEGORY_ORDER.filter((c): c is MerchantCategoryTag => c !== "Cash");

/** Contract enums arrive as { tag, values }. */
export function tagOf(c: { tag: string }): CategoryTag {
  return c.tag as CategoryTag;
}

export function toCategory<T extends CategoryTag>(tag: T): { tag: T; values: undefined } {
  return { tag, values: undefined };
}

export function categoryMeta(c: { tag: string } | CategoryTag): CategoryMeta {
  const tag = typeof c === "string" ? c : c.tag;
  return CATEGORIES[tag as CategoryTag] ?? CATEGORIES.Business;
}
