import { isLowPriority } from "@/lib/google/isLowPriority";

export type NicheTier = "S_PLUS" | "S" | "A" | "B" | "C" | "DEFAULT" | "BLACKLIST";

export type ClassificationResult = {
  primaryType: string;
  nicheTier: NicheTier;
  nicheMultiplier: number;
  labels: string[];
  isLowPriority: boolean;
};

const GENERIC_TYPES = new Set([
  "establishment",
  "point_of_interest",
  "store",
  "premise",
  "subpremise",
  "street_address",
  "route",
  "political",
  "locality",
  "neighborhood",
  "sublocality",
]);

const TIER_S_PLUS_TYPES: Record<string, string[]> = {
  "barber": ["barber_shop"],
  "hair_care": ["hair_care", "hair_salon"],
  "beauty_salon": ["beauty_salon"],
  "nail_salon": ["nail_salon"],
  "spa": ["spa", "day_spa"],
  "massage": ["massage"],
};

const TIER_S_TYPES: Record<string, string[]> = {
  "dentist": ["dentist", "dental_clinic"],
  "physiotherapist": ["physiotherapist", "physical_therapist"],
  "chiropractor": ["chiropractor"],
  "optometrist": ["optometrist"],
  "veterinary": ["veterinary_care", "veterinarian"],
  "doctor": ["doctor", "physician"],
};

const TIER_A_TYPES: Record<string, string[]> = {
  "gym": ["gym", "fitness_center"],
  "yoga_studio": ["yoga_studio"],
  "martial_arts": ["martial_arts_school"],
  "dance_school": ["dance_school"],
  "pilates": ["pilates_studio"],
  "crossfit": ["crossfit_gym"],
};

const TIER_B_TYPES: Record<string, string[]> = {
  "tattoo": ["tattoo_shop"],
  "pet_grooming": ["pet_grooming"],
  "auto_repair": ["car_repair", "auto_repair"],
  "dry_cleaning": ["dry_cleaning", "laundry"],
  "tailor": ["tailor"],
  "florist": ["florist"],
  "bakery": ["bakery"],
  "jewelry": ["jewelry_store"],
  "art_gallery": ["art_gallery"],
  "photography": ["photography_studio"],
  "music_school": ["music_school"],
  "driving_school": ["driving_school"],
  "tutoring": ["tutoring_center"],
  "accounting": ["accounting"],
};

const TIER_C_TYPES: Record<string, string[]> = {
  "plumber": ["plumber"],
  "electrician": ["electrician"],
  "locksmith": ["locksmith"],
  "moving": ["moving_company"],
  "roofing": ["roofing_contractor", "roofing"],
  "hvac": ["hvac", "heating"],
  "painter": ["painter"],
  "handyman": ["handyman"],
};

const BLACKLIST_TYPES: Record<string, string[]> = {
  // Low-value services
  "convenience_store": ["convenience_store"],
  "gas_station": ["gas_station"],
  "parking": ["parking"],
  "laundromat": ["laundromat"],
  "car_wash": ["car_wash"],
  "cemetery": ["cemetery"],
  "funeral_home": ["funeral_home"],
  // Lodging
  "apartment": ["apartment_building", "apartment_complex"],
  "lodging": ["lodging", "hotel", "motel", "hostel", "bed_and_breakfast"],
  // Places of worship
  "church": ["church", "place_of_worship"],
  // Transit
  "transit": ["transit_station", "subway_station", "bus_station"],
  // Financial
  "atm": ["atm"],
  // Government
  "library": ["library"],
  "government": ["local_government_office", "city_hall", "post_office"],
  // Restaurants/Food (now excluded completely)
  "restaurant": ["restaurant"],
  "bar": ["bar", "night_club"],
  "cafe": ["cafe", "coffee_shop"],
  "fast_food": ["fast_food_restaurant"],
  "meal_delivery": ["meal_delivery", "meal_takeaway"],
  "food_court": ["food_court"],
  "ice_cream": ["ice_cream_shop"],
  "juice_bar": ["juice_bar"],
  // Large retail
  "supermarket": ["supermarket", "grocery_store"],
  "liquor_store": ["liquor_store"],
  "department_store": ["department_store"],
  "shopping_mall": ["shopping_mall"],
  // Chain-heavy services
  "pharmacy": ["pharmacy", "drugstore"],
};

function findMatchingType(
  types: string[],
  tierMap: Record<string, string[]>
): string | null {
  for (const [label, patterns] of Object.entries(tierMap)) {
    for (const pattern of patterns) {
      if (types.includes(pattern)) {
        return label;
      }
    }
  }
  return null;
}

export function classifyBusinessType(
  types: string[] | null
): ClassificationResult {
  if (!types || types.length === 0) {
    return {
      primaryType: "unknown",
      nicheTier: "DEFAULT",
      nicheMultiplier: 0.85,
      labels: ["Unknown"],
      isLowPriority: false,
    };
  }

  const filteredTypes = types.filter((t) => !GENERIC_TYPES.has(t));

  if (filteredTypes.length === 0) {
    return {
      primaryType: "unknown",
      nicheTier: "DEFAULT",
      nicheMultiplier: 0.85,
      labels: ["General Business"],
      isLowPriority: false,
    };
  }

  // Check if any type is low priority
  const lowPriority = isLowPriority({
    primaryType: filteredTypes[0],
    types: filteredTypes,
  });

  let primaryType = "unknown";
  let nicheTier: NicheTier = "DEFAULT";
  let nicheMultiplier = 0.85;
  let labels: string[] = [];

  const blacklistMatch = findMatchingType(filteredTypes, BLACKLIST_TYPES);
  if (blacklistMatch) {
    primaryType = blacklistMatch;
    nicheTier = "BLACKLIST";
    nicheMultiplier = 0.4;
    labels = [formatLabel(blacklistMatch)];
    return { primaryType, nicheTier, nicheMultiplier, labels, isLowPriority: true };
  }

  const tierSPlusMatch = findMatchingType(filteredTypes, TIER_S_PLUS_TYPES);
  if (tierSPlusMatch) {
    primaryType = tierSPlusMatch;
    nicheTier = "S_PLUS";
    nicheMultiplier = 1.15;
    labels = [formatLabel(tierSPlusMatch)];
    return { primaryType, nicheTier, nicheMultiplier, labels, isLowPriority: lowPriority };
  }

  const tierSMatch = findMatchingType(filteredTypes, TIER_S_TYPES);
  if (tierSMatch) {
    primaryType = tierSMatch;
    nicheTier = "S";
    nicheMultiplier = 1.10;
    labels = [formatLabel(tierSMatch)];
    return { primaryType, nicheTier, nicheMultiplier, labels, isLowPriority: lowPriority };
  }

  const tierAMatch = findMatchingType(filteredTypes, TIER_A_TYPES);
  if (tierAMatch) {
    primaryType = tierAMatch;
    nicheTier = "A";
    nicheMultiplier = 1.05;
    labels = [formatLabel(tierAMatch)];
    return { primaryType, nicheTier, nicheMultiplier, labels, isLowPriority: lowPriority };
  }

  const tierBMatch = findMatchingType(filteredTypes, TIER_B_TYPES);
  if (tierBMatch) {
    primaryType = tierBMatch;
    nicheTier = "B";
    nicheMultiplier = 1.00;
    labels = [formatLabel(tierBMatch)];
    return { primaryType, nicheTier, nicheMultiplier, labels, isLowPriority: lowPriority };
  }

  const tierCMatch = findMatchingType(filteredTypes, TIER_C_TYPES);
  if (tierCMatch) {
    primaryType = tierCMatch;
    nicheTier = "C";
    nicheMultiplier = 0.90;
    labels = [formatLabel(tierCMatch)];
    return { primaryType, nicheTier, nicheMultiplier, labels, isLowPriority: lowPriority };
  }

  primaryType = filteredTypes[0];
  nicheTier = "DEFAULT";
  nicheMultiplier = 0.85;
  labels = [formatLabel(filteredTypes[0])];

  return { primaryType, nicheTier, nicheMultiplier, labels, isLowPriority: lowPriority };
}

function formatLabel(type: string): string {
  return type
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
