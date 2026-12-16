import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import type {
  SellerListingItem,
  SellerListingsError,
} from "@/lib/listings/format";

export type { SellerListingItem, SellerListingsError };

export interface SellerCategoryInfo {
  id: string;
  slug: string;
  name: string;
}

export interface SellerAuthContextResult {
  status: "ok" | "unauthenticated" | "forbidden_buyer" | "profile_missing" | "error";
  userId?: string;
  role?: string;
  error?: SellerListingsError;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

/**
 * Authorizes the current SSR user as a seller (or admin) using `public.profiles`.
 * Never trusts client-supplied seller IDs and never uses a service-role key.
 */
export async function getAuthenticatedSellerContext(): Promise<SellerAuthContextResult> {
  if (!isSupabaseServerConfigured()) {
    return {
      status: "error",
      error: {
        message: "Supabase is not configured in this environment.",
        code: "SUPABASE_NOT_CONFIGURED",
      },
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      status: "unauthenticated",
      error: authError
        ? { message: authError.message, code: authError.code ?? "UNAUTHENTICATED" }
        : undefined,
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    return {
      status: "error",
      error: {
        message: profileError.message,
        code: profileError.code,
        details: profileError.details,
        hint: profileError.hint,
      },
    };
  }

  if (!profile) {
    return {
      status: "profile_missing",
      userId: user.id,
      error: {
        message: "User profile not found. Please complete account onboarding first.",
        code: "PROFILE_NOT_FOUND",
      },
    };
  }

  if (profile.role !== "seller" && profile.role !== "admin") {
    return {
      status: "forbidden_buyer",
      userId: user.id,
      role: profile.role,
      error: {
        message: "Buyer accounts cannot access seller listing management.",
        code: "FORBIDDEN_ROLE",
      },
    };
  }

  return {
    status: "ok",
    userId: user.id,
    role: profile.role,
  };
}

/**
 * Fetches all listings belonging strictly to `sellerId` using the SSR Supabase client.
 * Resolves `category_id` -> `category_slug` / `category_name` from `public.categories`.
 */
export async function fetchSellerListingsForUser(sellerId: string): Promise<{
  listings: SellerListingItem[];
  error: SellerListingsError | null;
}> {
  const supabase = await createClient();

  const [listingsRes, categoriesRes] = await Promise.all([
    supabase
      .from("listings")
      .select(
        "id, seller_id, category_id, title, description, price, condition_grade, status, city, created_at, updated_at"
      )
      .eq("seller_id", sellerId)
      .order("created_at", { ascending: false }),
    supabase.from("categories").select("id, slug, name"),
  ]);

  if (listingsRes.error) {
    console.error("[seller] Failed to fetch seller listings:", {
      message: listingsRes.error.message,
      code: listingsRes.error.code,
      details: listingsRes.error.details,
      hint: listingsRes.error.hint,
    });
    return {
      listings: [],
      error: {
        message: listingsRes.error.message,
        code: listingsRes.error.code,
        details: listingsRes.error.details,
        hint: listingsRes.error.hint,
      },
    };
  }

  if (categoriesRes.error) {
    console.error("[seller] Failed to fetch categories:", {
      message: categoriesRes.error.message,
      code: categoriesRes.error.code,
    });
  }

  const categoryMap = new Map<string, SellerCategoryInfo>();
  for (const cat of categoriesRes.data ?? []) {
    categoryMap.set(cat.id, cat);
  }

  const items: SellerListingItem[] = (listingsRes.data ?? []).map((row) => {
    const cat = categoryMap.get(row.category_id);
    return {
      ...row,
      category_slug: cat?.slug ?? "unknown",
      category_name: cat?.name ?? "Uncategorized",
    };
  });

  return { listings: items, error: null };
}

/**
 * Fetches a single listing owned strictly by `sellerId`.
 * Never returns another seller's listing, even if its status is `active`.
 */
export async function fetchSellerListingByIdForUser(
  listingId: string,
  sellerId: string
): Promise<{
  listing: SellerListingItem | null;
  error: SellerListingsError | null;
}> {
  if (!isValidUuid(listingId)) {
    return { listing: null, error: null };
  }

  const supabase = await createClient();

  const [listingRes, categoriesRes] = await Promise.all([
    supabase
      .from("listings")
      .select(
        "id, seller_id, category_id, title, description, price, condition_grade, status, city, created_at, updated_at"
      )
      .eq("id", listingId)
      .eq("seller_id", sellerId)
      .maybeSingle(),
    supabase.from("categories").select("id, slug, name"),
  ]);

  if (listingRes.error) {
    console.error("[seller] Failed to fetch seller listing detail:", {
      message: listingRes.error.message,
      code: listingRes.error.code,
      details: listingRes.error.details,
      hint: listingRes.error.hint,
    });
    return {
      listing: null,
      error: {
        message: listingRes.error.message,
        code: listingRes.error.code,
        details: listingRes.error.details,
        hint: listingRes.error.hint,
      },
    };
  }

  if (!listingRes.data) {
    return { listing: null, error: null };
  }

  const cat = (categoriesRes.data ?? []).find(
    (c) => c.id === listingRes.data!.category_id
  );

  return {
    listing: {
      ...listingRes.data,
      category_slug: cat?.slug ?? "unknown",
      category_name: cat?.name ?? "Uncategorized",
    },
    error: null,
  };
}
