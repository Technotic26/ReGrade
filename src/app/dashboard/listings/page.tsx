import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, RefreshCw, Tag } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SellerMyListingsClient } from "@/components/seller/SellerMyListingsClient";
import {
  fetchSellerListingsForUser,
  getAuthenticatedSellerContext,
} from "@/lib/listings/seller";

export const metadata = {
  title: "My Listings | ReGrade Seller Dashboard",
  description: "View and manage your submitted ReGrade device listings.",
};

export default async function SellerListingsPage() {
  const authCtx = await getAuthenticatedSellerContext();

  if (authCtx.status === "unauthenticated") {
    redirect("/auth/login?next=/dashboard/listings");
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

          <h1 className="mt-2 text-[30px] font-semibold tracking-[-0.04em] text-[#26231f]">
            Switch to Seller Mode to Manage Listings
          </h1>

          <p className="mt-3 text-[14px] leading-6 text-[#716960]">
            {authCtx.status === "profile_missing"
              ? "Please complete your ReGrade account onboarding before accessing seller listing management."
              : "Your account is currently in Buyer Mode. Switch to Seller Mode to view and manage your device listings."}
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/auth/onboarding?next=/dashboard/listings"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#26231f] px-6 py-3 text-[13px] font-bold text-white transition hover:bg-[#d96532] sm:w-auto"
            >
              <RefreshCw className="h-4 w-4" />
              {authCtx.status === "profile_missing"
                ? "Complete Onboarding"
                : "Switch to Seller Mode"}
            </Link>

            <Link
              href="/dashboard"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#e4dbd2] bg-white px-6 py-3 text-[13px] font-bold text-[#4a4540] transition hover:border-[#d96532] hover:text-[#d96532] sm:w-auto"
            >
              Back to Dashboard
            </Link>
          </div>
        </main>

        <Footer />
      </div>
    );
  }

  const { listings, error } =
    authCtx.status === "ok" && authCtx.userId
      ? await fetchSellerListingsForUser(authCtx.userId)
      : {
          listings: [],
          error: authCtx.error ?? {
            message: "Unable to verify your seller session.",
            code: "AUTH_ERROR",
          },
        };

  return (
    <div className="min-h-screen bg-[#faf8f4] text-[#26231f]">
      <Navbar />

      <main className="mx-auto max-w-[1280px] px-5 py-10 lg:px-8">
        <div className="mb-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-[12px] font-bold text-[#716960] transition hover:text-[#d96532]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Seller Dashboard
          </Link>
        </div>

        <SellerMyListingsClient
          initialListings={listings}
          initialError={error}
        />
      </main>

      <Footer />
    </div>
  );
}
