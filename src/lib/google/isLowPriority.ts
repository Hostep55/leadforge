type LowPriorityInput = {
  primaryType?: string | null;
  types?: string[] | null;
  businessName?: string | null;
  userRatingsTotal?: number | null;
};

const LOW_PRIORITY_TYPES = new Set([
  // Residential
  "apartment_building",
  "apartments",
  "real_estate_complex",
  "condominium",
  "condo",
  // Institutional
  "school",
  "primary_school",
  "secondary_school",
  "university",
  "place_of_worship",
  "church",
  "mosque",
  "synagogue",
  "hindu_temple",
  "government_office",
  "city_hall",
  "courthouse",
  "post_office",
  "fire_station",
  "police",
  "library",
  "museum",
  // Large/corporate
  "lodging",
  "hotel",
  "hospital",
  "convenience_store",
  "supermarket",
  "grocery_store",
  "department_store",
  "shopping_mall",
  "movie_theater",
  "stadium",
  "amusement_park",
  "tourist_attraction",
  "travel_agency",
  "car_rental",
  "car_dealer",
  "gas_station",
  "parking",
  "transit_station",
  "bus_station",
  "train_station",
  "subway_station",
  "airport",
  // Financial
  "bank",
  "atm",
  "insurance_agency",
]);

const LOW_PRIORITY_NAME_KEYWORDS = [
  // Residential
  "apartments",
  "apartment",
  "condo",
  "condominiums",
  "condominium",
  "residence",
  "residences",
  "immeuble",
  "logements",
  "habitations",
  "tower",
  "towers",
  // Institutional (FR + EN)
  "clsc",
  "chsld",
  "ciusss",
  "cisss",
  "hopital",
  "hospital",
  "centre hospitalier",
  "siege social",
  "head office",
  "corporate office",
  // Entertainment/large venue
  "cirque",
  "circus",
  "arena",
  "colisee",
  "complexe sportif",
  "sports complex",
];

const GENERIC_TYPES = new Set([
  "establishment",
  "point_of_interest",
  "premise",
]);

function normalize(value?: string | null): string {
  return (value || "").trim().toLowerCase();
}

function normalizeNameForKeywords(name?: string | null): string {
  if (!name) return "";
  // Lowercase, trim, remove punctuation, normalize accents
  return name
    .toLowerCase()
    .trim()
    .normalize("NFD") // Decompose accented characters
    .replace(/[\u0300-\u036f]/g, "") // Remove diacritics
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ");
}

function hasOnlyGenericTypes(types: string[]): boolean {
  if (types.length === 0) return true;
  return types.every((type) => GENERIC_TYPES.has(normalize(type)));
}

// Businesses with this many reviews or more are too large to be potential clients.
const MAX_REVIEW_COUNT = 500;

export function isLowPriority(input: LowPriorityInput): boolean {
  // High review count: businesses with 500+ reviews are too large/established
  // to be potential clients for affordable web services.
  if (input.userRatingsTotal && input.userRatingsTotal >= MAX_REVIEW_COUNT) {
    return true;
  }

  // Check by types (primary strategy)
  const primaryType = normalize(input.primaryType);
  if (primaryType && LOW_PRIORITY_TYPES.has(primaryType)) {
    return true;
  }

  const types = (input.types || []).map(normalize).filter(Boolean);
  if (types.some((type) => LOW_PRIORITY_TYPES.has(type))) {
    return true;
  }

  // Fallback: check by business name keywords if types are not specific enough
  // Only apply name-based detection if:
  // 1. Types are missing OR
  // 2. Only generic types OR
  // 3. primaryType is "unknown"
  const shouldCheckName =
    types.length === 0 ||
    hasOnlyGenericTypes(types) ||
    primaryType === "unknown" ||
    !primaryType;

  if (shouldCheckName && input.businessName) {
    const normalizedName = normalizeNameForKeywords(input.businessName);
    return LOW_PRIORITY_NAME_KEYWORDS.some((keyword) =>
      normalizedName.includes(keyword)
    );
  }

  return false;
}
