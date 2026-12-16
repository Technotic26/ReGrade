import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  fetchSellerListingByIdForUser,
  getAuthenticatedSellerContext,
  isValidUuid,
} from "@/lib/listings/seller";

function jsonError(
  status: number,
  error: {
    message: string;
    code?: string | null;
    details?: string | null;
    hint?: string | null;
  }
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
 * GET /api/listings/[id]
 *
 * Returns a single listing belonging strictly to the authenticated seller.
 * Returns 404 if the listing does not exist or belongs to another seller.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError(400, {
      message: "Invalid listing ID format.",
      code: "INVALID_UUID",
    });
  }

  const authCtx = await getAuthenticatedSellerContext();
  if (authCtx.status === "unauthenticated") {
    return jsonError(401, {
      message: "Authentication required.",
      code: authCtx.error?.code ?? "UNAUTHENTICATED",
    });
  }
  if (
    authCtx.status === "forbidden_buyer" ||
    authCtx.status === "profile_missing"
  ) {
    return jsonError(403, {
      message:
        authCtx.error?.message ??
        "Only seller accounts can access seller listings.",
      code: authCtx.error?.code ?? "FORBIDDEN_ROLE",
    });
  }
  if (authCtx.status !== "ok" || !authCtx.userId) {
    return jsonError(500, {
      message: authCtx.error?.message ?? "Failed to verify seller session.",
      code: authCtx.error?.code ?? "AUTH_ERROR",
      details: authCtx.error?.details,
      hint: authCtx.error?.hint,
    });
  }

  const { listing, error } = await fetchSellerListingByIdForUser(
    id,
    authCtx.userId
  );

  if (error) {
    return jsonError(500, error);
  }

  if (!listing) {
    return jsonError(404, {
      message: "Listing not found in your seller account.",
      code: "NOT_FOUND",
    });
  }

  return NextResponse.json({ listing }, { status: 200 });
}

/**
 * PATCH /api/listings/[id]
 *
 * Supports safe seller-owned status transition to `delisted`.
 * Enforces:
 * - Server-side auth (401)
 * - Seller role from `public.profiles` (403 for buyers)
 * - Ownership check `seller_id = user.id` + existing PostgreSQL RLS
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError(400, {
      message: "Invalid listing ID format.",
      code: "INVALID_UUID",
    });
  }

  const authCtx = await getAuthenticatedSellerContext();
  if (authCtx.status === "unauthenticated") {
    return jsonError(401, {
      message: "Authentication required. Please sign in to manage listings.",
      code: authCtx.error?.code ?? "UNAUTHENTICATED",
    });
  }
  if (
    authCtx.status === "forbidden_buyer" ||
    authCtx.status === "profile_missing"
  ) {
    return jsonError(403, {
      message:
        authCtx.error?.message ??
        "Buyer accounts cannot modify seller listings.",
      code: authCtx.error?.code ?? "FORBIDDEN_ROLE",
    });
  }
  if (authCtx.status !== "ok" || !authCtx.userId) {
    return jsonError(500, {
      message: authCtx.error?.message ?? "Failed to verify seller session.",
      code: authCtx.error?.code ?? "AUTH_ERROR",
      details: authCtx.error?.details,
      hint: authCtx.error?.hint,
    });
  }

  let body: { status?: unknown } | null = null;
  try {
    body = (await request.json()) as { status?: unknown };
  } catch {
    return jsonError(400, {
      message: "Malformed JSON request body.",
      code: "INVALID_JSON",
    });
  }

  // Only allow transitioning to 'delisted' in Milestone 3A.2
  if (body?.status !== "delisted") {
    return jsonError(400, {
      message: "Unsupported listing update. Only delisting is permitted here.",
      code: "UNSUPPORTED_STATUS_UPDATE",
    });
  }

  const supabase = await createClient();

  // Verify listing exists and belongs strictly to the authenticated seller
  const { data: existing, error: fetchError } = await supabase
    .from("listings")
    .select("id, seller_id, status")
    .eq("id", id)
    .eq("seller_id", authCtx.userId)
    .maybeSingle();

  if (fetchError) {
    console.error("[api/listings/[id]] Ownership lookup failed:", {
      message: fetchError.message,
      code: fetchError.code,
      details: fetchError.details,
      hint: fetchError.hint,
    });
    return jsonError(500, {
      message: fetchError.message,
      code: fetchError.code,
      details: fetchError.details,
      hint: fetchError.hint,
    });
  }

  if (!existing) {
    return jsonError(404, {
      message: "Listing not found in your seller account.",
      code: "NOT_FOUND",
    });
  }

  if (existing.status === "sold" || existing.status === "reserved") {
    return jsonError(400, {
      message: `A listing with status "${existing.status}" cannot be delisted.`,
      code: "INVALID_STATUS_TRANSITION",
    });
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from("listings")
    .update({ status: "delisted" })
    .eq("id", id)
    .eq("seller_id", authCtx.userId)
    .select(
      "id, seller_id, category_id, title, description, price, condition_grade, status, city, created_at, updated_at"
    )
    .single();

  if (updateError) {
    console.error("[api/listings/[id]] Delist update failed:", {
      message: updateError.message,
      code: updateError.code,
      details: updateError.details,
      hint: updateError.hint,
    });
    const status = updateError.code === "42501" ? 403 : 500;
    return jsonError(status, {
      message: updateError.message,
      code: updateError.code,
      details: updateError.details,
      hint: updateError.hint,
    });
  }

  if (!updatedRow || updatedRow.status !== "delisted") {
    return jsonError(500, {
      message: "Supabase did not confirm the delisted status update.",
      code: "UPDATE_UNCONFIRMED",
    });
  }

  return NextResponse.json({ listing: updatedRow }, { status: 200 });
}
