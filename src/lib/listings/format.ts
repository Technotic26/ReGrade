import type { ConditionGrade, ListingStatus } from "@/types/database";

export interface SellerListingItem {
  id: string;
  seller_id: string;
  category_id: string;
  category_slug: string;
  category_name: string;
  title: string;
  description: string | null;
  price: number; // integer paise
  condition_grade: ConditionGrade;
  status: ListingStatus;
  city: string | null;
  created_at: string;
  updated_at: string;
}

export interface SellerListingsError {
  message: string;
  code?: string | null;
  details?: string | null;
  hint?: string | null;
}

export const LISTING_STATUS_META: Record<
  ListingStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  draft: {
    label: "Draft",
    badgeClass: "border-[#e4dbd2] bg-[#f6f2ec] text-[#716960]",
    dotClass: "bg-[#716960]",
  },
  processing: {
    label: "Processing",
    badgeClass: "border-amber-300/60 bg-amber-50 text-amber-800",
    dotClass: "bg-amber-600",
  },
  active: {
    label: "Active",
    badgeClass: "border-emerald-300/60 bg-emerald-50 text-emerald-800",
    dotClass: "bg-emerald-600",
  },
  flagged_review: {
    label: "Needs Review",
    badgeClass: "border-[#d96532]/40 bg-[#fff2ea] text-[#c95e2c]",
    dotClass: "bg-[#d96532]",
  },
  reserved: {
    label: "Reserved",
    badgeClass: "border-sky-300/60 bg-sky-50 text-sky-800",
    dotClass: "bg-sky-600",
  },
  sold: {
    label: "Sold",
    badgeClass: "border-[#26231f]/20 bg-[#26231f] text-white",
    dotClass: "bg-[#d96532]",
  },
  delisted: {
    label: "Delisted",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
    dotClass: "bg-rose-500",
  },
};

export function formatPaiseToINR(paise: number): string {
  const rupees = Math.round(paise / 100);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(rupees);
}

export function formatListingDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
