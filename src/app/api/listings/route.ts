import { NextResponse } from "next/server";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { validateCreateListingPayload } from "@/lib/listings/validation";
import {
  fetchSellerListingsForUser,
  getAuthenticatedSellerContext,
} from "@/lib/listings/seller";

interface SupabaseErrorShape {
  message: string;
  code?: string | null;
  details?: string | null;
  hint?: string | null;
}

function errorResponse(
  status: number,
  error: SupabaseErrorShape
) {
  return NextResponse.json(
    {
      error: {
        message: error.message,
        code: error.code ?? null,
        details: error.details ?? null,
        hint: error.hint ?? null,
      },
    },
    { status }
  );
}

/**
 * GET /api/listings
 *
 * Returns all listings belonging strictly to the authenticated seller.
 * Never trusts client-supplied seller_id and enforces Seller role + RLS.
 */
export async function GET() {
  const authCtx = await getAuthenticatedSellerContext();

  if (authCtx.status === "unauthenticated") {
    return errorResponse(401, {
      message: "Authentication required. Please sign in as a seller.",
      code: authCtx.error?.code ?? "UNAUTHENTICATED",
    });
  }

  if (
    authCtx.status === "forbidden_buyer" ||
    authCtx.status === "profile_missing"
  ) {
    return errorResponse(403, {
      message:
        authCtx.error?.message ??
        "Buyer accounts cannot access seller listings.",
      code: authCtx.error?.code ?? "FORBIDDEN_ROLE",
    });
  }

  if (authCtx.status !== "ok" || !authCtx.userId) {
    return errorResponse(500, {
      message: authCtx.error?.message ?? "Failed to verify seller session.",
      code: authCtx.error?.code ?? "AUTH_ERROR",
      details: authCtx.error?.details,
      hint: authCtx.error?.hint,
    });
  }

  const { listings, error } = await fetchSellerListingsForUser(authCtx.userId);
  if (error) {
    return errorResponse(500, error);
  }

  return NextResponse.json({ listings }, { status: 200 });
}

/**
 * POST /api/listings
 *
 * Creates a new draft listing in `public.listings` for the authenticated seller.
 * Enforces:
 * - Server-side Supabase session verification (401 if unauthenticated)
 * - Seller role authorization from `public.profiles` (403 for buyers)
 * - `seller_id` derived strictly from `user.id` (never client-supplied)
 * - `category_id` resolved from `public.categories` by slug
 * - Existing PostgreSQL RLS policies via anon + SSR cookie client (never service-role)
 */
export async function POST(request: Request) {
  if (!isSupabaseServerConfigured()) {
    return errorResponse(503, {
      message: "Supabase is not configured on the server.",
      code: "SUPABASE_NOT_CONFIGURED",
    });
  }

  const supabase = await createClient();

  // 1. Verify authenticated user from SSR cookies
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return errorResponse(401, {
      message: "Authentication required. Please sign in as a seller to publish a listing.",
      code: authError?.code ?? "UNAUTHENTICATED",
    });
  }

  // 2. Verify authoritative profile & seller role
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("[api/listings] Profile lookup failed:", {
      message: profileError.message,
      code: profileError.code,
      details: profileError.details,
      hint: profileError.hint,
    });
    return errorResponse(500, {
      message: profileError.message,
      code: profileError.code,
      details: profileError.details,
      hint: profileError.hint,
    });
  }

  if (!profile) {
    return errorResponse(403, {
      message: "Your user profile was not found. Please complete account onboarding before listing a device.",
      code: "PROFILE_NOT_FOUND",
    });
  }

  if (profile.role !== "seller" && profile.role !== "admin") {
    return errorResponse(403, {
      message: "Buyer accounts cannot create seller listings. Please switch to Seller Mode in onboarding.",
      code: "FORBIDDEN_ROLE",
    });
  }

  // 3. Parse and validate request payload
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return errorResponse(400, {
      message: "Malformed JSON request body.",
      code: "INVALID_JSON",
    });
  }

  const validation = validateCreateListingPayload(rawBody);
  if (!validation.ok) {
    return errorResponse(400, {
      message: validation.message,
      code: "VALIDATION_ERROR",
    });
  }

  // 4. Resolve category_id UUID from public.categories using slug
  const { data: categoryRow, error: categoryError } = await supabase
    .from("categories")
    .select("id, slug, name")
    .eq("slug", validation.data.categorySlug)
    .maybeSingle();

  if (categoryError) {
    console.error("[api/listings] Category lookup failed:", {
      message: categoryError.message,
      code: categoryError.code,
      details: categoryError.details,
      hint: categoryError.hint,
    });
    return errorResponse(500, {
      message: categoryError.message,
      code: categoryError.code,
      details: categoryError.details,
      hint: categoryError.hint,
    });
  }

  if (!categoryRow) {
    return errorResponse(400, {
      message: `Category "${validation.data.categorySlug}" was not found in public.categories.`,
      code: "CATEGORY_NOT_FOUND",
    });
  }

  // 5. Insert listing into public.listings (strictly under authenticated user's ID)
  const { data: insertedListing, error: insertError } = await supabase
    .from("listings")
    .insert({
      seller_id: user.id,
      category_id: categoryRow.id,
      title: validation.data.title,
      description: validation.data.description,
      price: validation.data.priceInPaise,
      condition_grade: validation.data.provisionalGrade,
      status: "draft",
      city: validation.data.city,
    })
    .select(
      "id, seller_id, category_id, title, description, price, condition_grade, status, city, created_at, updated_at"
    )
    .single();

  if (insertError) {
    console.error("[api/listings] Insert into public.listings failed:", {
      message: insertError.message,
      code: insertError.code,
      details: insertError.details,
      hint: insertError.hint,
    });

    const status =
      insertError.code === "42501"
        ? 403
        : insertError.code === "23514" ||
          insertError.code === "23503" ||
          insertError.code === "23505" ||
          insertError.code === "22P02"
        ? 400
        : 500;

    return errorResponse(status, {
      message: insertError.message,
      code: insertError.code,
      details: insertError.details,
      hint: insertError.hint,
    });
  }

  if (!insertedListing?.id) {
    return errorResponse(500, {
      message: "Supabase did not return a confirmed listing row.",
      code: "INSERT_UNCONFIRMED",
    });
  }

  return NextResponse.json(
    {
      listing: insertedListing,
      category: categoryRow,
    },
    { status: 201 }
  );
}
