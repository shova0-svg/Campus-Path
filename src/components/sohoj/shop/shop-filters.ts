import { BookOpen, Bike, Cpu, Package, Shirt, UtensilsCrossed, Wallet, Wrench } from "lucide-react";
import { SHOP_CATEGORIES, type ShopCategory, type ShopCondition, type ShopSort } from "@/lib/shop";

/** The filter state the browse page keeps. */
export interface ShopFilters {
  category: ShopCategory | "all";
  condition: ShopCondition | "all";
  department: string;
  minPrice: string;
  maxPrice: string;
  sort: ShopSort;
}

export const EMPTY_SHOP_FILTERS: ShopFilters = {
  category: "all",
  condition: "all",
  department: "",
  minPrice: "",
  maxPrice: "",
  sort: "newest",
};

export const CATEGORY_ICONS: Record<ShopCategory, typeof BookOpen> = {
  books_notes: BookOpen,
  electronics: Cpu,
  components_tools: Wrench,
  stationery: Package,
  clothing: Shirt,
  hostel: Package,
  food: UtensilsCrossed,
  bikes: Bike,
  services: Wallet,
  other: Package,
};

export { SHOP_CATEGORIES };
export type { ShopCategory, ShopCondition, ShopSort };
