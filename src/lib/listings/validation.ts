import type { ConditionGrade, ListingStatus } from "@/types/database";
import type {
  BodyConditionType,
  ConditionData,
  OverallConditionType,
  ProductDetailsData,
  ScreenConditionType,
} from "@/types/seller-listing";

export const ALLOWED_CATEGORY_SLUGS = [
  "smartphones",
  "laptops",
  "tablets",
  "gaming-consoles",
  "headphones-audio",
  "smartwatches",
  "cameras-lenses",
  "monitors-displays",
] as const;

export type AllowedCategorySlug = (typeof ALLOWED_CATEGORY_SLUGS)[number];

const OVERALL_VALUES: readonly OverallConditionType[] = [
  "like_new",
  "excellent",
  "good",
  "fair",
];

const SCREEN_VALUES: readonly ScreenConditionType[] = [
  "flawless",
  "minor_scratches",
  "deep_scratches",
  "cracked",
  "not_applicable",
];

const BODY_VALUES: readonly BodyConditionType[] = [
  "pristine",
  "light_wear",
  "visible_dents_scuffs",
  "heavy_wear",
];

const CONDITION_LABELS: Record<string, string> = {
  like_new: "Like New / Flawless",
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  flawless: "Flawless",
  minor_scratches: "Minor Hairline Scratches",
  deep_scratches: "Visible / Deep Scratches",
  cracked: "Cracked Glass",
  not_applicable: "Not Applicable",
  pristine: "Pristine",
  light_wear: "Light Cosmetic Wear",
  visible_dents_scuffs: "Visible Scuffs & Dents",
  heavy_wear: "Heavy Wear",
};

// PostgreSQL 32-bit signed INTEGER upper bound (~₹2.14 crore in paise)
const MAX_PRICE_PAISE = 2_147_483_647;

export interface CreateListingRequestBody {
  categorySlug: string;
  details: ProductDetailsData;
  condition: ConditionData;
}

export interface ValidatedListingInput {
  categorySlug: AllowedCategorySlug;
  title: string;
  city: string;
  priceInPaise: number;
  description: string;
  provisionalGrade: ConditionGrade;
}

export interface PersistedListingRecord {
  id: string;
  seller_id: string;
  category_id: string;
  title: string;
  description: string | null;
  price: number;
  condition_grade: ConditionGrade;
  status: ListingStatus;
  city: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Maps seller-declared physical/functional inputs to the provisional
 * `condition_grade` enum required by `public.listings`.
 *
 * IMPORTANT: This is strictly a provisional seller-declared grade for `draft`
 * persistence — NOT an AI-inspected grade.
 */
export function mapSellerConditionToProvisionalGrade(
  condition: ConditionData
): ConditionGrade {
  const hasFunctionalIssues = condition.functionalIssues.some(
    (item) => item.trim().length > 0 && !item.startsWith("None")
  );

  if (
    condition.overallCondition === "fair" ||
    condition.screenCondition === "cracked" ||
    condition.bodyCondition === "heavy_wear"
  ) {
    return "D";
  }

  if (
    condition.overallCondition === "good" ||
    condition.screenCondition === "deep_scratches" ||
    condition.bodyCondition === "visible_dents_scuffs" ||
    hasFunctionalIssues
  ) {
    return "C";
  }

  if (
    condition.overallCondition === "like_new" &&
    (condition.screenCondition === "flawless" ||
      condition.screenCondition === "not_applicable") &&
    condition.bodyCondition === "pristine"
  ) {
    return "A";
  }

  return "B";
}

function formatConditionLabel(value: string): string {
  return CONDITION_LABELS[value] ?? value;
}

function normalizeStringArray(value: unknown, maxItems = 20): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

/**
 * Composes a structured listing description from seller-entered details and
 * condition declarations so all wizard context is preserved in `public.listings`.
 */
export function buildStructuredListingDescription(
  details: ProductDetailsData,
  condition: ConditionData
): string {
  const sections: string[] = [];
  const sellerNotes = details.description?.trim();
  if (sellerNotes) {
    sections.push(sellerNotes);
  }

  const specLines: string[] = [
    `Brand: ${details.brand.trim()}`,
    `Model: ${details.model.trim()}`,
  ];

  if (details.storage?.trim()) specLines.push(`Storage: ${details.storage.trim()}`);
  if (details.ram?.trim()) specLines.push(`RAM: ${details.ram.trim()}`);
  if (details.processor?.trim()) specLines.push(`Processor: ${details.processor.trim()}`);
  if (details.batteryHealth !== undefined && String(details.batteryHealth).trim() !== "") {
    specLines.push(`Battery Health: ${String(details.batteryHealth).trim()}%`);
  }
  if (details.edition?.trim()) specLines.push(`Edition: ${details.edition.trim()}`);
  if (details.controllerCount !== undefined && String(details.controllerCount).trim() !== "") {
    specLines.push(`Controllers: ${String(details.controllerCount).trim()}`);
  }
  if (typeof details.cellular === "boolean") {
    specLines.push(`Connectivity: ${details.cellular ? "Cellular + Wi-Fi" : "Wi-Fi Only"}`);
  }
  if (details.shutterCount !== undefined && String(details.shutterCount).trim() !== "") {
    specLines.push(`Shutter Count: ${String(details.shutterCount).trim()}`);
  }
  if (details.refreshRate?.trim()) specLines.push(`Refresh Rate: ${details.refreshRate.trim()}`);

  sections.push(`Device Specifications:\n- ${specLines.join("\n- ")}`);

  const conditionLines: string[] = [
    `Overall (Seller-Declared): ${formatConditionLabel(condition.overallCondition)}`,
  ];
  if (condition.screenCondition !== "not_applicable") {
    conditionLines.push(`Screen: ${formatConditionLabel(condition.screenCondition)}`);
  }
  conditionLines.push(`Body: ${formatConditionLabel(condition.bodyCondition)}`);
  conditionLines.push(
    `Functional Status: ${
      condition.functionalIssues.length > 0
        ? condition.functionalIssues.join("; ")
        : "None declared"
    }`
  );
  conditionLines.push(
    `Accessories: ${
      condition.accessoriesIncluded.length > 0
        ? condition.accessoriesIncluded.join("; ")
        : "Device only"
    }`
  );

  sections.push(`Seller Condition Declarations:\n- ${conditionLines.join("\n- ")}`);

  return sections.join("\n\n").slice(0, 5000);
}

/**
 * Validates and normalizes the payload submitted from the 5-step seller wizard.
 */
export function validateCreateListingPayload(
  rawBody: unknown
): { ok: true; data: ValidatedListingInput } | { ok: false; message: string } {
  if (!rawBody || typeof rawBody !== "object") {
    return { ok: false, message: "Invalid request payload." };
  }

  const body = rawBody as Partial<CreateListingRequestBody>;

  if (
    typeof body.categorySlug !== "string" ||
    !ALLOWED_CATEGORY_SLUGS.includes(body.categorySlug as AllowedCategorySlug)
  ) {
    return {
      ok: false,
      message: "Please select a valid ReGrade device category.",
    };
  }

  if (!body.details || typeof body.details !== "object") {
    return { ok: false, message: "Product details are required." };
  }

  const details = body.details as Partial<ProductDetailsData>;
  const title = typeof details.title === "string" ? details.title.trim() : "";
  const brand = typeof details.brand === "string" ? details.brand.trim() : "";
  const model = typeof details.model === "string" ? details.model.trim() : "";
  const city = typeof details.city === "string" ? details.city.trim() : "";
  const askingPriceINR = Number(details.askingPriceINR);

  if (title.length < 5 || title.length > 200) {
    return {
      ok: false,
      message: "Listing title must be between 5 and 200 characters.",
    };
  }

  if (brand.length < 1 || brand.length > 80) {
    return { ok: false, message: "Brand is required." };
  }

  if (model.length < 1 || model.length > 100) {
    return { ok: false, message: "Model / variant is required." };
  }

  if (city.length < 2 || city.length > 100) {
    return { ok: false, message: "City / location is required." };
  }

  if (!Number.isFinite(askingPriceINR) || askingPriceINR <= 0) {
    return {
      ok: false,
      message: "Asking price (INR) must be a positive number.",
    };
  }

  const priceInPaise = Math.round(askingPriceINR * 100);
  if (
    !Number.isSafeInteger(priceInPaise) ||
    priceInPaise <= 0 ||
    priceInPaise > MAX_PRICE_PAISE
  ) {
    return {
      ok: false,
      message: "Asking price is out of the supported INR range.",
    };
  }

  if (!body.condition || typeof body.condition !== "object") {
    return { ok: false, message: "Condition declarations are required." };
  }

  const rawCondition = body.condition as Partial<ConditionData>;
  if (
    !rawCondition.overallCondition ||
    !OVERALL_VALUES.includes(rawCondition.overallCondition)
  ) {
    return { ok: false, message: "Overall condition declaration is invalid." };
  }

  if (
    !rawCondition.screenCondition ||
    !SCREEN_VALUES.includes(rawCondition.screenCondition)
  ) {
    return { ok: false, message: "Screen condition declaration is invalid." };
  }

  if (
    !rawCondition.bodyCondition ||
    !BODY_VALUES.includes(rawCondition.bodyCondition)
  ) {
    return { ok: false, message: "Body condition declaration is invalid." };
  }

  const normalizedCondition: ConditionData = {
    overallCondition: rawCondition.overallCondition,
    screenCondition: rawCondition.screenCondition,
    bodyCondition: rawCondition.bodyCondition,
    functionalIssues: normalizeStringArray(rawCondition.functionalIssues),
    accessoriesIncluded: normalizeStringArray(rawCondition.accessoriesIncluded),
  };

  const normalizedDetails: ProductDetailsData = {
    title,
    brand,
    model,
    city,
    description:
      typeof details.description === "string" ? details.description.trim() : "",
    askingPriceINR,
    storage: typeof details.storage === "string" ? details.storage : undefined,
    ram: typeof details.ram === "string" ? details.ram : undefined,
    batteryHealth: details.batteryHealth,
    processor: typeof details.processor === "string" ? details.processor : undefined,
    edition: typeof details.edition === "string" ? details.edition : undefined,
    controllerCount: details.controllerCount,
    cellular: typeof details.cellular === "boolean" ? details.cellular : undefined,
    shutterCount: details.shutterCount,
    refreshRate:
      typeof details.refreshRate === "string" ? details.refreshRate : undefined,
  };

  return {
    ok: true,
    data: {
      categorySlug: body.categorySlug as AllowedCategorySlug,
      title,
      city,
      priceInPaise,
      description: buildStructuredListingDescription(
        normalizedDetails,
        normalizedCondition
      ),
      provisionalGrade: mapSellerConditionToProvisionalGrade(normalizedCondition),
    },
  };
}
