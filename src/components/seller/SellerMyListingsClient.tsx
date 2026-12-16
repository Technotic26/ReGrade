"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Calendar,
  Eye,
  Filter,
  MapPin,
  PackageOpen,
  Plus,
  RefreshCw,
  Search,
  Slash,
  X,
} from "lucide-react";
import type { ListingStatus } from "@/types/database";
import {
  formatListingDate,
  formatPaiseToINR,
  LISTING_STATUS_META,
  type SellerListingItem,
  type SellerListingsError,
} from "@/lib/listings/format";
import {
  CategoryPlaceholder,
  ListingStatusBadge,
  SellerConditionPill,
} from "@/components/seller/ListingVisuals";

interface SellerMyListingsClientProps {
  initialListings: SellerListingItem[];
  initialError?: SellerListingsError | null;
  compactHeader?: boolean;
  viewAllHref?: string;
}

type SortOrder = "newest" | "oldest";

const ALL_STATUSES: ListingStatus[] = [
  "draft",
  "processing",
  "active",
  "flagged_review",
  "reserved",
  "sold",
  "delisted",
];

function ListingSkeletonGrid() {
  return (
    <div className="space-y-3" aria-label="Loading seller listings">
      {[1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-2xl border border-[#e4dbd2] bg-white p-5"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="h-24 w-24 shrink-0 rounded-2xl bg-[#f6f2ec]" />
            <div className="flex-1 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="h-4 w-20 rounded-full bg-[#f6f2ec]" />
                <div className="h-4 w-24 rounded-full bg-[#f6f2ec]" />
              </div>
              <div className="h-5 w-2/3 rounded bg-[#f6f2ec]" />
              <div className="h-4 w-1/3 rounded bg-[#f6f2ec]" />
            </div>
            <div className="h-9 w-28 rounded-xl bg-[#f6f2ec]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SellerMyListingsClient({
  initialListings,
  initialError = null,
  compactHeader = false,
  viewAllHref,
}: SellerMyListingsClientProps) {
  const [listings, setListings] = useState<SellerListingItem[]>(initialListings);
  const [error, setError] = useState<SellerListingsError | null>(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ListingStatus | "all">("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");

  const [confirmDelistId, setConfirmDelistId] = useState<string | null>(null);
  const [delistingId, setDelistingId] = useState<string | null>(null);
  const [actionSuccessMessage, setActionSuccessMessage] = useState<string | null>(
    null
  );

  // Status counts computed strictly from actual DB records
  const statusSummary = useMemo(() => {
    const counts: Record<ListingStatus, number> = {
      draft: 0,
      processing: 0,
      active: 0,
      flagged_review: 0,
      reserved: 0,
      sold: 0,
      delisted: 0,
    };
    for (const item of listings) {
      if (item.status in counts) {
        counts[item.status] += 1;
      }
    }
    return counts;
  }, [listings]);

  // Status options available in records (plus standard core ones present)
  const availableStatuses = useMemo(() => {
    return ALL_STATUSES.filter((s) => statusSummary[s] > 0);
  }, [statusSummary]);

  const filteredListings = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return listings
      .filter((item) => {
        if (statusFilter !== "all" && item.status !== statusFilter) {
          return false;
        }
        if (
          normalizedQuery &&
          !item.title.toLowerCase().includes(normalizedQuery)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const timeA = new Date(a.created_at).getTime();
        const timeB = new Date(b.created_at).getTime();
        return sortOrder === "newest" ? timeB - timeA : timeA - timeB;
      });
  }, [listings, searchQuery, statusFilter, sortOrder]);

  async function handleRefresh() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setError(null);
    setActionSuccessMessage(null);

    try {
      const response = await fetch("/api/listings", {
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => null)) as {
        listings?: SellerListingItem[];
        error?: SellerListingsError;
      } | null;

      if (!response.ok || !Array.isArray(payload?.listings)) {
        setError(
          payload?.error ?? {
            message: `Failed to refresh listings (HTTP ${response.status}).`,
            code: `HTTP_${response.status}`,
          }
        );
        return;
      }

      setListings(payload.listings);
    } catch (err) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : "Network error while reloading your listings.",
        code: "NETWORK_ERROR",
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleConfirmDelist(listingId: string) {
    if (delistingId) return;
    setDelistingId(listingId);
    setError(null);
    setActionSuccessMessage(null);

    try {
      const response = await fetch(`/api/listings/${listingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delisted" }),
      });

      const payload = (await response.json().catch(() => null)) as {
        listing?: { id: string; status: ListingStatus; updated_at: string };
        error?: SellerListingsError;
      } | null;

      if (!response.ok || payload?.listing?.status !== "delisted") {
        setError(
          payload?.error ?? {
            message: `Could not delist listing (HTTP ${response.status}).`,
            code: `HTTP_${response.status}`,
          }
        );
        return;
      }

      setListings((prev) =>
        prev.map((item) =>
          item.id === listingId
            ? {
                ...item,
                status: "delisted",
                updated_at: payload.listing!.updated_at,
              }
            : item
        )
      );
      setConfirmDelistId(null);
      setActionSuccessMessage("Listing status updated to Delisted.");
    } catch (err) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : "Network error while updating listing status.",
        code: "NETWORK_ERROR",
      });
    } finally {
      setDelistingId(null);
    }
  }

  const hasActiveFilters =
    searchQuery.trim().length > 0 || statusFilter !== "all";

  return (
    <section
      id="my-listings"
      className="rounded-[24px] border border-[#e4dbd2] bg-white p-6 shadow-sm"
    >
      {/* Header Row */}
      <div className="flex flex-col gap-4 border-b border-[#f0e9e1] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              className={`font-semibold tracking-[-0.04em] text-[#26231f] ${
                compactHeader ? "text-[22px]" : "text-[26px]"
              }`}
            >
              My Listings
            </h2>
            <span className="rounded-full border border-[#d96532]/30 bg-[#fff2ea] px-2.5 py-0.5 text-[11px] font-bold text-[#d96532]">
              {listings.length} {listings.length === 1 ? "Listing" : "Listings"}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[#716960]">
            Monitor your submitted devices, current status, and asking prices from Supabase.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {viewAllHref && (
            <Link
              href={viewAllHref}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4dbd2] bg-[#faf8f4] px-3.5 py-2 text-[11px] font-bold text-[#4a4540] transition hover:border-[#d96532] hover:text-[#d96532]"
            >
              Full View <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4dbd2] bg-white px-3.5 py-2 text-[11px] font-bold text-[#4a4540] transition hover:border-[#d96532] hover:text-[#d96532] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            {isRefreshing ? "Refreshing..." : "Refresh"}
          </button>

          <Link
            href="/sell"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#d96532] px-4 py-2 text-[11px] font-bold text-white shadow-sm transition hover:bg-[#e07645]"
          >
            <Plus className="h-3.5 w-3.5" /> Sell A Device
          </Link>
        </div>
      </div>

      {/* Status Summary Bar (strictly from real database counts) */}
      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`rounded-xl border p-3 text-left transition ${
            statusFilter === "all"
              ? "border-[#26231f] bg-[#26231f] text-white"
              : "border-[#e4dbd2] bg-[#faf8f4] text-[#26231f] hover:border-[#d96532]"
          }`}
        >
          <p
            className={`text-[9px] font-bold uppercase tracking-[0.12em] ${
              statusFilter === "all" ? "text-[#e8a16f]" : "text-[#9b9087]"
            }`}
          >
            Total
          </p>
          <p className="mt-1 text-[20px] font-bold leading-none">
            {listings.length}
          </p>
        </button>

        {(["draft", "active", "processing", "delisted"] as ListingStatus[]).map(
          (statusKey) => {
            const meta = LISTING_STATUS_META[statusKey];
            const isActive = statusFilter === statusKey;
            return (
              <button
                key={statusKey}
                type="button"
                onClick={() =>
                  setStatusFilter(isActive ? "all" : statusKey)
                }
                className={`rounded-xl border p-3 text-left transition ${
                  isActive
                    ? "border-[#d96532] bg-[#fff8f5] ring-1 ring-[#d96532]"
                    : "border-[#e4dbd2] bg-[#faf8f4] hover:border-[#d9b6a3]"
                }`}
              >
                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#9b9087]">
                  {meta.label}
                </p>
                <p className="mt-1 text-[20px] font-bold leading-none text-[#26231f]">
                  {statusSummary[statusKey]}
                </p>
              </button>
            );
          }
        )}
      </div>

      {/* Search, Filter & Sort Controls */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9b9087]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search your listings by title..."
            aria-label="Search listings by title"
            className="h-10 w-full rounded-xl border border-[#e4dbd2] bg-[#faf8f4] pl-10 pr-9 text-[12px] text-[#26231f] outline-none placeholder:text-[#9b9087] focus:border-[#d96532] focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#9b9087] hover:text-[#26231f]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 rounded-xl border border-[#e4dbd2] bg-[#faf8f4] px-3 h-10">
            <Filter className="h-3.5 w-3.5 text-[#716960]" />
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as ListingStatus | "all")
              }
              aria-label="Filter by listing status"
              className="bg-transparent text-[12px] font-semibold text-[#26231f] outline-none"
            >
              <option value="all">All Statuses ({listings.length})</option>
              {ALL_STATUSES.map((s) => {
                const count = statusSummary[s];
                if (count === 0 && !availableStatuses.includes(s)) {
                  return (
                    <option key={s} value={s}>
                      {LISTING_STATUS_META[s].label} (0)
                    </option>
                  );
                }
                return (
                  <option key={s} value={s}>
                    {LISTING_STATUS_META[s].label} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as SortOrder)}
            aria-label="Sort listings"
            className="h-10 rounded-xl border border-[#e4dbd2] bg-[#faf8f4] px-3 text-[12px] font-semibold text-[#26231f] outline-none focus:border-[#d96532]"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>
      </div>

      {/* Feedback Banners */}
      {actionSuccessMessage && (
        <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12px] font-medium text-emerald-800">
          <span>{actionSuccessMessage}</span>
          <button
            type="button"
            onClick={() => setActionSuccessMessage(null)}
            className="text-emerald-700 hover:text-emerald-900"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-[12px] text-rose-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">Unable to load or update seller listings</p>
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
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      {/* Content Area */}
      <div className="mt-5">
        {isRefreshing ? (
          <ListingSkeletonGrid />
        ) : listings.length === 0 ? (
          /* Empty State: Seller has 0 listings in database */
          <div className="rounded-2xl border border-dashed border-[#d4c9be] bg-[#faf8f4] px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#fff2ea] text-[#d96532]">
              <PackageOpen className="h-6 w-6" />
            </div>
            <h3 className="text-[17px] font-semibold text-[#26231f]">
              No listings yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-[420px] text-[12px] leading-5 text-[#716960]">
              You haven&apos;t submitted any pre-owned electronics yet. Use our 5-step guided wizard to create your first listing.
            </p>
            <div className="mt-5">
              <Link
                href="/sell"
                className="inline-flex items-center gap-2 rounded-xl bg-[#26231f] px-5 py-2.5 text-[12px] font-bold text-white transition hover:bg-[#d96532]"
              >
                <Plus className="h-4 w-4" /> Create Your First Listing
              </Link>
            </div>
          </div>
        ) : filteredListings.length === 0 ? (
          /* Empty Filter State */
          <div className="rounded-2xl border border-[#e4dbd2] bg-[#faf8f4] px-6 py-10 text-center">
            <p className="text-[14px] font-semibold text-[#26231f]">
              No listings match your current filter
            </p>
            <p className="mt-1 text-[12px] text-[#716960]">
              Try clearing your search term or selecting a different status.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#e4dbd2] bg-white px-4 py-2 text-[11px] font-bold text-[#4a4540] hover:border-[#d96532] hover:text-[#d96532]"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          /* Listing Cards */
          <div className="space-y-3.5">
            {filteredListings.map((listing) => {
              const canDelist =
                listing.status !== "delisted" &&
                listing.status !== "sold" &&
                listing.status !== "reserved";
              const isConfirming = confirmDelistId === listing.id;
              const isDelisting = delistingId === listing.id;

              return (
                <article
                  key={listing.id}
                  className="group rounded-2xl border border-[#e4dbd2] bg-[#faf8f4] p-4 transition hover:border-[#d9b6a3] hover:bg-white sm:p-5"
                >
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex items-start gap-4">
                      <CategoryPlaceholder
                        categorySlug={listing.category_slug}
                        categoryName={listing.category_name}
                        size="card"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#f0e9e1] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#716960]">
                            {listing.category_name}
                          </span>
                          <ListingStatusBadge status={listing.status} />
                          <SellerConditionPill
                            grade={listing.condition_grade}
                            status={listing.status}
                          />
                        </div>

                        <h3 className="mt-2 text-[16px] font-semibold tracking-[-0.02em] text-[#26231f]">
                          <Link
                            href={`/dashboard/listings/${listing.id}`}
                            className="transition hover:text-[#d96532]"
                          >
                            {listing.title}
                          </Link>
                        </h3>

                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#716960]">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-[#d96532]" />
                            {listing.city?.trim() || "City not specified"}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-[#9b9087]" />
                            Created {formatListingDate(listing.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Price & Actions */}
                    <div className="flex flex-col gap-3 border-t border-[#e4dbd2] pt-3 md:items-end md:border-t-0 md:pt-0">
                      <div className="md:text-right">
                        <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#9b9087]">
                          Asking Price
                        </p>
                        <p className="text-[20px] font-bold tracking-tight text-[#26231f]">
                          {formatPaiseToINR(listing.price)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/dashboard/listings/${listing.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#26231f] px-3.5 py-2 text-[11px] font-bold text-white transition hover:bg-[#d96532]"
                        >
                          <Eye className="h-3.5 w-3.5" /> View Details
                        </Link>

                        {canDelist && !isConfirming && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelistId(listing.id)}
                            disabled={Boolean(delistingId)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4dbd2] bg-white px-3.5 py-2 text-[11px] font-bold text-[#716960] transition hover:border-rose-300 hover:text-rose-700 disabled:opacity-50"
                          >
                            <Slash className="h-3.5 w-3.5" /> Delist
                          </button>
                        )}

                        {canDelist && isConfirming && (
                          <div className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5">
                            <span className="text-[10px] font-bold text-rose-800">
                              Confirm?
                            </span>
                            <button
                              type="button"
                              onClick={() => handleConfirmDelist(listing.id)}
                              disabled={isDelisting}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                              {isDelisting ? "Saving..." : "Yes, Delist"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelistId(null)}
                              disabled={isDelisting}
                              className="rounded-lg bg-white px-2 py-1 text-[10px] font-bold text-[#4a4540] border border-[#e4dbd2]"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
