import {
  Camera,
  Gamepad2,
  Headphones,
  Laptop,
  Monitor,
  Package,
  Smartphone,
  Tablet,
  Watch,
} from "lucide-react";
import type { ConditionGrade, ListingStatus } from "@/types/database";
import { LISTING_STATUS_META } from "@/lib/listings/format";

export function CategoryPlaceholder({
  categorySlug,
  categoryName,
  size = "card",
}: {
  categorySlug: string;
  categoryName: string;
  size?: "card" | "detail";
}) {
  function renderIcon() {
    const iconClass =
      size === "detail"
        ? "h-14 w-14 text-[#d96532]"
        : "h-8 w-8 text-[#d96532]";

    switch (categorySlug) {
      case "smartphones":
        return <Smartphone className={iconClass} />;
      case "laptops":
        return <Laptop className={iconClass} />;
      case "tablets":
        return <Tablet className={iconClass} />;
      case "gaming-consoles":
        return <Gamepad2 className={iconClass} />;
      case "headphones-audio":
        return <Headphones className={iconClass} />;
      case "smartwatches":
        return <Watch className={iconClass} />;
      case "cameras-lenses":
        return <Camera className={iconClass} />;
      case "monitors-displays":
        return <Monitor className={iconClass} />;
      default:
        return <Package className={iconClass} />;
    }
  }

  if (size === "detail") {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center rounded-[24px] border border-[#e4dbd2] bg-[#f6f2ec] p-8 text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-3xl border border-[#e4dbd2] bg-[#faf8f4] shadow-sm">
          {renderIcon()}
        </div>
        <p className="mt-4 text-[13px] font-bold text-[#26231f]">
          {categoryName}
        </p>
        <p className="mt-1 max-w-[280px] text-[11px] leading-5 text-[#716960]">
          No uploaded photos stored yet. Cloud media upload will be connected in a future milestone.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl border border-[#e4dbd2] bg-[#f6f2ec] p-2 text-center">
      {renderIcon()}
      <span className="mt-1.5 text-[9px] font-bold uppercase tracking-wider text-[#716960] line-clamp-1">
        No photo
      </span>
    </div>
  );
}

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  const meta = LISTING_STATUS_META[status] ?? LISTING_STATUS_META.draft;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

export function SellerConditionPill({
  grade,
  status,
}: {
  grade: ConditionGrade;
  status: ListingStatus;
}) {
  const isProvisional = status === "draft" || status === "processing";
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#e4dbd2] bg-[#faf8f4] px-2.5 py-0.5 text-[10px] font-bold text-[#26231f]">
      <span>Grade {grade}</span>
      {isProvisional && (
        <span className="font-medium text-[#716960]">(Provisional)</span>
      )}
    </span>
  );
}
