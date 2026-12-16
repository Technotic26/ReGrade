"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  MapPin,
  Plus,
  Slash,
} from "lucide-react";
import type { ListingStatus } from "@/types/database";
import {
  formatListingDate,
  formatPaiseToINR,
  type SellerListingItem,
  type SellerListingsError,
} from "@/lib/listings/format";
import {
  CategoryPlaceholder,
  ListingStatusBadge,
  SellerConditionPill,
} from "@/components/seller/ListingVisuals";

interface SellerListingDetailClientProps {
  initialListing: SellerListingItem;
}

export function SellerListingDetailClient({
  initialListing,
}: SellerListingDetailClientProps) {
  const [listing, setListing] = useState<SellerListingItem>(initialListing);
  const [confirmDelist, setConfirmDelist] = useState(false);
  const [isDelisting, setIsDelisting] = useState(false);
  const [error, setError] = useState<SellerListingsError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const canDelist =
    listing.status !== "delisted" &&
    listing.status !== "sold" &&
    listing.status !== "reserved";

  async function handleDelist() {
    if (isDelisting) return;
    setIsDelisting(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const response = await fetch(`/api/listings/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delisted" }),
      });

      const payload = (await response.json().catch(() => null)) as {
        listing?: { status: ListingStatus; updated_at: string };
        error?: SellerListingsError;
      } | null;

      if (!response.ok || payload?.listing?.status !== "delisted") {
        setError(
          payload?.error ?? {
            message: `Failed to delist listing (HTTP ${response.status}).`,
            code: `HTTP_${response.status}`,
          }
        );
        return;
      }

      setListing((prev) => ({
        ...prev,
        status: "delisted",
        updated_at: payload.listing!.updated_at,
      }));
      setConfirmDelist(false);
      setSuccessMsg("Listing has been marked as Delisted in Supabase.");
    } catch (err) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : "Network error while updating listing.",
        code: "NETWORK_ERROR",
      });
    } finally {
      setIsDelisting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/listings"
          className="inline-flex items-center gap-2 text-[12px] font-bold text-[#716960] transition hover:text-[#d96532]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to My Listings
        </Link>

        <Link
          href="/sell"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#d96532] px-4 py-2 text-[11px] font-bold text-white transition hover:bg-[#e07645]"
        >
          <Plus className="h-3.5 w-3.5" /> Create New Listing
        </Link>
      </div>

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12px] font-medium text-emerald-800">
          {successMsg}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-[12px] text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div>
            <p className="font-bold">Could not update listing</p>
            <p className="mt-0.5">{error.message}</p>
            {(error.code || error.details || error.hint) && (
              <p className="mt-1 text-[11px] text-rose-700">
                {error.code ? `Code: ${error.code}` : ""}
                {error.details ? ` · Details: ${error.details}` : ""}
                {error.hint ? ` · Hint: ${error.hint}` : ""}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        {/* Left: Category Placeholder & Record Metadata */}
        <div className="space-y-4">
          <CategoryPlaceholder
            categorySlug={listing.category_slug}
            categoryName={listing.category_name}
            size="detail"
          />

          <div className="rounded-2xl border border-[#e4dbd2] bg-white p-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9b9087]">
              Database Record Metadata
            </p>
            <dl className="mt-3 space-y-2.5 text-[12px]">
              <div>
                <dt className="text-[10px] font-bold uppercase text-[#9b9087]">
                  Listing ID
                </dt>
                <dd className="font-mono text-[11px] text-[#26231f] break-all">
                  {listing.id}
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-[10px] font-bold uppercase text-[#9b9087]">
                    Created
                  </dt>
                  <dd className="font-semibold text-[#26231f]">
                    {formatListingDate(listing.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase text-[#9b9087]">
                    Last Updated
                  </dt>
                  <dd className="font-semibold text-[#26231f]">
                    {formatListingDate(listing.updated_at)}
                  </dd>
                </div>
              </div>
            </dl>
          </div>
        </div>

        {/* Right: Listing Information & Actions */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#e4dbd2] bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#f6f2ec] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#716960]">
                {listing.category_name}
              </span>
              <ListingStatusBadge status={listing.status} />
              <SellerConditionPill
                grade={listing.condition_grade}
                status={listing.status}
              />
            </div>

            <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-[-0.04em] text-[#26231f]">
              {listing.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-[#716960]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#d96532]" />
                {listing.city?.trim() || "City not specified"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#9b9087]" />
                Submitted {formatListingDate(listing.created_at)}
              </span>
            </div>

            <div className="mt-5 rounded-xl border border-[#e4dbd2] bg-[#faf8f4] p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9b9087]">
                Seller Asking Price
              </p>
              <p className="mt-1 text-[28px] font-bold tracking-tight text-[#26231f]">
                {formatPaiseToINR(listing.price)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#716960]">
                Stored in database as {listing.price.toLocaleString("en-IN")} paise.
              </p>
            </div>

            {/* Condition Grade Note */}
            <div className="mt-4 rounded-xl border border-[#e4dbd2] bg-[#fff8f5] p-4 text-[12px] text-[#4a4540]">
              <p className="font-bold text-[#26231f]">
                Condition Grade: Grade {listing.condition_grade}
              </p>
              <p className="mt-1 leading-5 text-[#716960]">
                {listing.status === "draft" || listing.status === "processing"
                  ? "This is a provisional seller-declared grade stored for your draft listing. Automated AI condition inspection has not been run yet."
                  : "Recorded listing condition grade."}
              </p>
            </div>

            {/* Description & Declared Specs */}
            <div className="mt-5 border-t border-[#f0e9e1] pt-5">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9b9087]">
                Listing Description &amp; Declarations
              </h2>
              {listing.description?.trim() ? (
                <div className="mt-2.5 whitespace-pre-line text-[13px] leading-6 text-[#4a4540]">
                  {listing.description}
                </div>
              ) : (
                <p className="mt-2 text-[12px] text-[#9b9087]">
                  No description was saved for this listing.
                </p>
              )}
            </div>

            {/* Management Actions */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#f0e9e1] pt-5">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl border border-[#e4dbd2] bg-white px-4 py-2.5 text-[12px] font-bold text-[#4a4540] transition hover:border-[#d96532] hover:text-[#d96532]"
              >
                Dashboard Overview
              </Link>

              {canDelist && !confirmDelist && (
                <button
                  type="button"
                  onClick={() => setConfirmDelist(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-[12px] font-bold text-rose-700 transition hover:bg-rose-100"
                >
                  <Slash className="h-3.5 w-3.5" /> Delist Listing
                </button>
              )}

              {canDelist && confirmDelist && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
                  <span className="text-[11px] font-bold text-rose-800">
                    Mark this listing as delisted?
                  </span>
                  <button
                    type="button"
                    onClick={handleDelist}
                    disabled={isDelisting}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    {isDelisting ? "Delisting..." : "Confirm Delist"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelist(false)}
                    disabled={isDelisting}
                    className="rounded-lg border border-[#e4dbd2] bg-white px-3 py-1.5 text-[11px] font-bold text-[#4a4540]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
