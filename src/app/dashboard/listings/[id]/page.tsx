import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft, RefreshCw, ShieldAlert, Tag } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SellerListingDetailClient } from "@/components/seller/SellerListingDetailClient";
import {
  fetchSellerListingByIdForUser,
  getAuthenticatedSellerContext,
} from "@/lib/listings/seller";

export const metadata = {
  title: "Listing Details | ReGrade Seller Dashboard",
  description: "Inspect and manage your submitted device listing.",
};

export default async function SellerListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const authCtx = await getAuthenticatedSellerContext();

  if (authCtx.status === "unauthenticated") {
    redirect(`/auth/login?next=${encodeURIComponent(`/dashboard/listings/${id}`)}`);
  }

  if (
    authCtx.status === "forbidden_buyer" ||
    authCtx.status === "profile_missing"
  ) {
    return (
      <div className="min-h-screen bg-[#faf8f4] text-[#26231f]">
        <Navbar />
        <main className="mx-auto max-w-[640px] px-5 py-16 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#fff2ea] text-[#d96532]">
            <Tag className="h-7 w-7" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d96532]">
            Seller Access Required
          </span>
          <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.04em] text-[#26231f]">
            Seller Mode Required
          </h1>
          <p className="mt-3 text-[14px] leading-6 text-[#716960]">
            Only seller accounts can view private listing management details.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/auth/onboarding?next=/dashboard/listings"
              className="inline-flex items-center gap-2 rounded-xl bg-[#26231f] px-6 py-3 text-[13px] font-bold text-white transition hover:bg-[#d96532]"
            >
              <RefreshCw className="h-4 w-4" /> Switch to Seller Mode
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl border border-[#e4dbd2] bg-white px-6 py-3 text-[13px] font-bold text-[#4a4540] transition hover:border-[#d96532] hover:text-[#d96532]"
            >
              Back to Dashboard
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (authCtx.status !== "ok" || !authCtx.userId) {
    return (
      <div className="min-h-screen bg-[#faf8f4] text-[#26231f]">
        <Navbar />
        <main className="mx-auto max-w-[640px] px-5 py-16">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <h1 className="text-[16px] font-bold">Session Verification Error</h1>
                <p className="mt-1 text-[13px]">
                  {authCtx.error?.message ?? "Unable to verify your seller session."}
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/listings"
              className="mt-4 inline-flex items-center gap-2 text-[12px] font-bold text-[#26231f] hover:text-[#d96532]"
            >
              <ArrowLeft className="h-4 w-4" /> Back to My Listings
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { listing, error } = await fetchSellerListingByIdForUser(
    id,
    authCtx.userId
  );

  if (error) {
    return (
      <div className="min-h-screen bg-[#faf8f4] text-[#26231f]">
        <Navbar />
        <main className="mx-auto max-w-[640px] px-5 py-16">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <h1 className="text-[16px] font-bold">Failed to Load Listing</h1>
                <p className="mt-1 text-[13px]">{error.message}</p>
                {error.code && (
                  <p className="mt-1 text-[11px] text-rose-700">
                    Code: {error.code}
                  </p>
                )}
              </div>
            </div>
            <Link
              href="/dashboard/listings"
              className="mt-4 inline-flex items-center gap-2 text-[12px] font-bold text-[#26231f] hover:text-[#d96532]"
            >
              <ArrowLeft className="h-4 w-4" /> Back to My Listings
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="min-h-screen bg-[#faf8f4] text-[#26231f]">
        <Navbar />
        <main className="mx-auto max-w-[640px] px-5 py-16 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#f6f2ec] text-[#716960]">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d96532]">
            Not Found or Protected
          </span>
          <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.04em] text-[#26231f]">
            Listing Not Available
          </h1>
          <p className="mt-3 text-[14px] leading-6 text-[#716960]">
            This listing either does not exist or belongs to another seller account. Sellers can only inspect their own listings.
          </p>
          <div className="mt-7 flex items-center justify-center gap-3">
            <Link
              href="/dashboard/listings"
              className="inline-flex items-center gap-2 rounded-xl bg-[#26231f] px-6 py-3 text-[13px] font-bold text-white transition hover:bg-[#d96532]"
            >
              <ArrowLeft className="h-4 w-4" /> Back to My Listings
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf8f4] text-[#26231f]">
      <Navbar />

      <main className="mx-auto max-w-[1280px] px-5 py-10 lg:px-8">
        <SellerListingDetailClient initialListing={listing} />
      </main>

      <Footer />
    </div>
  );
}
