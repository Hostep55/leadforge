import { env } from "@/lib/env";
import { prisma } from "@/lib/db";
import crypto from "crypto";

export type PlaceCandidate = {
  place_id: string;
  name: string;
  vicinity?: string;
  geometry: {
    location: {
      lat: number;
      lng: number;
    };
  };
  types?: string[];
  business_status?: string;
  rating?: number;
  user_ratings_total?: number;
};

export type PreFilterStats = {
  original: number;
  filtered: number;
  removedByTypes: number;
  removedByName: number;
  removedByReviewCount: number;
  removedAsDuplicates: number;
};

export type FilteredOutRecord = {
  place_id: string;
  name: string;
  reason: string;
  user_ratings_total?: number;
};

type GooglePlacesResponse = {
  results: PlaceCandidate[];
  status: string;
  next_page_token?: string;
};

const MAX_PLACES_PER_SCAN = 300; // Increased limit for larger searches
const MAX_PAGES_PER_SCAN = 15; // Allow fetching more pages
const NEXT_PAGE_DELAY_MS = 2000;

const EXCLUDED_TYPES = new Set([
  // Infrastructure
  "parking", "atm", "bank", "gas_station", "post_office",
  "transit_station", "train_station", "bus_station", "subway_station", "airport", "storage",
  // Lodging
  "lodging", "hotel", "motel",
  // Large institutions
  "university", "library", "city_hall", "courthouse", "police", "fire_station", "hospital",
  "school", "primary_school", "secondary_school",
  // Places of worship
  "church", "mosque", "synagogue", "place_of_worship", "hindu_temple",
  // Low-value
  "cemetery", "funeral_home",
  // Food (restaurants/bars excluded, cafes are OK)
  "restaurant", "bar", "night_club", "fast_food_restaurant",
  // Large retail (chains dominate)
  "shopping_mall", "department_store", "supermarket", "grocery_store", "convenience_store",
  "pharmacy", "drugstore",
  // Automotive (dealers/rentals are too large)
  "car_dealer", "car_rental",
  // Entertainment venues (too large)
  "movie_theater", "stadium", "amusement_park", "bowling_alley",
  // Travel/Tourism
  "travel_agency", "tourist_attraction",
  // Other
  "finance", "insurance_agency",
]);


// Maximum review count for pre-filter. Businesses above this threshold
// are too large/established to be potential clients for affordable web services.
const MAX_REVIEWS_PREFILTER = 500;

// Major chains and low-value business patterns (regex for efficiency)
const CHAIN_PATTERNS = [
  // Fast food & coffee
  /mcdonald|tim horton|starbucks|burger king|wendy|subway|pizza pizza|domino|kfc|popeyes|a\s*&\s*w\b|dairy queen|five guys|st-hubert|harveys|mary brown/i,
  // Retail chains
  /walmart|costco|canadian tire|home depot|rona|best buy|dollarama|winners|simons|marshalls|homesense|ikea|staples|bureau en gros/i,
  // Grocery & pharmacy
  /metro\b|iga\b|provigo|maxi\b|jean coutu|pharmaprix|shoppers drug|couche-tard|depanneur|super c|food basics|loblaws/i,
  // Banks & financial
  /td bank|rbc\b|bmo\b|scotiabank|cibc\b|desjardins|banque|caisse populaire/i,
  // Telecom
  /bell canada|rogers|videotron|telus|fido|koodo|virgin mobile|freedom mobile/i,
  // Automotive chains
  /toyota|honda|hyundai|nissan|chevrolet|ford dealer|mazda|kia\b|subaru|volkswagen|avis\b|hertz|enterprise rent|budget car|national car/i,
  // Housing & real estate (not our target)
  /apartment|condo|residence|logement|building|plaza|tour[s]?$/i,
  // Institutions
  /school|eglise|church|mosquee|synagogue|garderie|daycare|cpe\b/i,
  // Non-profits & government
  /foundation|fondation|charity|community center|association|non-profit|nonprofit|ngo|government|ministry|consulate/i,
  // B2B & corporate
  /holdings|investments|securities|advisory|consulting group|technologies|solutions inc|services inc|siege social|head office/i,
  // Entertainment/large venue
  /cirque du soleil|cirque\b.*soleil|eb games|gamestop/i,
  // Healthcare chains & public
  /clsc\b|chsld\b|ciusss\b|cisss\b|hopital\b|hospital\b/i,
  // Thrift/franchise chains
  /renaissance\b.*fripe|value village|goodwill|salvation army/i,
];

function isChainBusiness(name: string): boolean {
  return CHAIN_PATTERNS.some(pattern => pattern.test(name));
}

export function preFilterResults(places: PlaceCandidate[]): {
  filtered: PlaceCandidate[];
  stats: PreFilterStats;
  filteredOut: FilteredOutRecord[];
} {
  const original = places.length;
  const filteredOut: FilteredOutRecord[] = [];
  let removedByTypes = 0;
  let removedByName = 0;
  let removedByReviewCount = 0;
  let removedAsDuplicates = 0;

  let remaining = places;

  // Filter 1: Remove by Google Place types
  const afterTypeFilter = remaining.filter((place) => {
    const types = place.types || [];
    const hasExcludedType = types.some((type) => EXCLUDED_TYPES.has(type));
    if (hasExcludedType) {
      removedByTypes++;
      filteredOut.push({
        place_id: place.place_id,
        name: place.name,
        reason: "excluded_type",
      });
      return false;
    }
    return true;
  });

  remaining = afterTypeFilter;

  // Filter 2: Remove by business name (chain detection)
  const afterNameFilter = remaining.filter((place) => {
    if (isChainBusiness(place.name)) {
      removedByName++;
      filteredOut.push({
        place_id: place.place_id,
        name: place.name,
        reason: "excluded_name",
      });
      return false;
    }
    return true;
  });

  remaining = afterNameFilter;

  // Filter 3: Remove businesses with too many reviews (too large/established)
  const afterReviewFilter = remaining.filter((place) => {
    const reviews = place.user_ratings_total || 0;
    if (reviews >= MAX_REVIEWS_PREFILTER) {
      removedByReviewCount++;
      filteredOut.push({
        place_id: place.place_id,
        name: place.name,
        reason: "too_many_reviews",
        user_ratings_total: reviews,
      });
      return false;
    }
    return true;
  });

  remaining = afterReviewFilter;

  // Filter 4: Remove duplicates by name (keep first occurrence)
  const seenNames = new Set<string>();
  const afterDuplicateFilter = remaining.filter((place) => {
    const normalizedName = place.name.toLowerCase().trim();
    if (seenNames.has(normalizedName)) {
      removedAsDuplicates++;
      filteredOut.push({
        place_id: place.place_id,
        name: place.name,
        reason: "duplicate_name",
      });
      return false;
    }
    seenNames.add(normalizedName);
    return true;
  });

  const filtered = afterDuplicateFilter.length;

  console.log(
    `Pre-filter: ${original} -> ${filtered} (removed ${removedByTypes} by types, ${removedByName} by name, ${removedByReviewCount} by reviews, ${removedAsDuplicates} as duplicates)`
  );

  return {
    filtered: afterDuplicateFilter,
    stats: {
      original,
      filtered,
      removedByTypes,
      removedByName,
      removedByReviewCount,
      removedAsDuplicates,
    },
    filteredOut,
  };
}

export async function nearbySearch(input: {
  lat: number;
  lng: number;
  radiusM: number;
  keyword?: string | null;
  includedTypes?: string[];
}): Promise<PlaceCandidate[]> {
  if (env.mockMode) {
    return mockNearbySearch(input);
  }

  if (!env.googleMapsApiKey) {
    throw new Error("GOOGLE_MAPS_API_KEY not configured");
  }

  const radius = Math.min(input.radiusM, 50000); // Google max 50km
  const cacheKey = generateCacheKey(input);

  // Check cache
  const cached = await prisma.placesSearchCache.findUnique({
    where: { keyHash: cacheKey },
  });

  if (cached && cached.expiresAt > new Date()) {
    return cached.responseJson as PlaceCandidate[];
  }

  const baseUrl = "https://maps.googleapis.com/maps/api/place/nearbysearch/json";
  const params = new URLSearchParams({
    location: `${input.lat},${input.lng}`,
    radius: radius.toString(),
    key: env.googleMapsApiKey,
  });

  if (input.keyword) {
    params.set("keyword", input.keyword);
  }

  if (input.includedTypes && input.includedTypes.length > 0) {
    params.set("type", input.includedTypes[0]); // API only accepts one type
  }

  const allResults: PlaceCandidate[] = [];
  let nextPageToken: string | undefined;
  let pageCount = 0;

  try {
    while (pageCount < MAX_PAGES_PER_SCAN && allResults.length < MAX_PLACES_PER_SCAN) {
      const url = nextPageToken
        ? `${baseUrl}?pagetoken=${nextPageToken}&key=${env.googleMapsApiKey}`
        : `${baseUrl}?${params}`;

      const response = await fetch(url, {
        signal: AbortSignal.timeout(10000),
        headers: {
          'Accept': 'application/json',
          'Accept-Charset': 'utf-8',
        },
      });

      if (!response.ok) {
        console.error("Places API error:", response.status);
        break;
      }

      const data = (await response.json()) as GooglePlacesResponse;

      if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
        console.warn("Places search status:", data.status);
        break;
      }

      allResults.push(...data.results);
      pageCount++;

      nextPageToken = data.next_page_token;

      if (!nextPageToken || allResults.length >= MAX_PLACES_PER_SCAN) {
        break;
      }

      // Wait before requesting next page (Google requires delay)
      await new Promise((resolve) => setTimeout(resolve, NEXT_PAGE_DELAY_MS));
    }

    const trimmed = allResults.slice(0, MAX_PLACES_PER_SCAN);

    // Simple blacklist of obviously non-commercial types + low-value businesses
    const nonCommercialTypes = [
      "political",
      "locality",
      "neighborhood",
      "sublocality",
      "administrative_area_level_1",
      "administrative_area_level_2",
      "administrative_area_level_3",
      "postal_code",
      "country",
      "route",
      "street_address",
      "intersection",
      "natural_feature",
      "park",
      "premise", // Generic building
      "subpremise",
      "plus_code",
      "colloquial_area",
      // Transit/Public transportation
      "transit_station",
      "subway_station",
      "bus_station",
      "train_station",
      "light_rail_station",
      // Financial infrastructure (not businesses)
      "atm",
      // Government/Public services
      "library",
      "local_government_office",
      "city_hall",
      "courthouse",
      "fire_station",
      "police",
      "post_office",
      // Low-value businesses (very low margins, unlikely to buy services)
      "convenience_store",
      "gas_station",
      "parking",
    ];

    // Filter using blacklist + business signals
    const businessesOnly = trimmed.filter((place) => {
      const types = place.types || [];
      
      // Exclude obvious non-commercial places
      const hasNonCommercialType = types.some((type) =>
        nonCommercialTypes.includes(type)
      );
      
      if (hasNonCommercialType) {
        return false;
      }
      
      // Must have at least one business signal
      const hasRating = place.rating != null && place.rating > 0;
      const hasReviews = place.user_ratings_total != null && place.user_ratings_total > 0;
      const hasBusinessStatus = place.business_status === "OPERATIONAL" || place.business_status === "CLOSED_TEMPORARILY";
      const hasEstablishmentType = types.includes("establishment") || types.includes("point_of_interest");
      
      // Need at least 2 signals (or rating alone is enough as it's a strong signal)
      const signalCount = 
        (hasRating ? 2 : 0) + 
        (hasReviews ? 1 : 0) + 
        (hasBusinessStatus ? 1 : 0) + 
        (hasEstablishmentType ? 1 : 0);
      
      return signalCount >= 2;
    });

    // Cache for 24 hours
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    await prisma.placesSearchCache.upsert({
      where: { keyHash: cacheKey },
      update: {
        responseJson: businessesOnly as any,
        expiresAt,
      },
      create: {
        keyHash: cacheKey,
        responseJson: businessesOnly as any,
        expiresAt,
      },
    });

    return businessesOnly;
  } catch (error) {
    console.error("Places search failed:", error);
    return [];
  }
}

function generateCacheKey(input: {
  lat: number;
  lng: number;
  radiusM: number;
  keyword?: string | null;
  includedTypes?: string[];
}): string {
  const data = JSON.stringify({
    lat: input.lat.toFixed(4),
    lng: input.lng.toFixed(4),
    radiusM: input.radiusM,
    keyword: input.keyword ?? "",
    types: input.includedTypes?.sort().join(",") ?? "",
  });
  return crypto.createHash("sha256").update(data).digest("hex").substring(0, 32);
}

function mockNearbySearch(input: {
  lat: number;
  lng: number;
  radiusM: number;
  keyword?: string | null;
}): PlaceCandidate[] {
  const seed = Math.abs(Math.floor(input.lat * 1000 + input.lng * 1000));
  const random = seededRandom(seed);

  const basePlaces: PlaceCandidate[] = [
    {
      place_id: `mock-${seed}-1`,
      name: "Café Régal",
      vicinity: "123 Rue Saint-Denis",
      geometry: {
        location: {
          lat: input.lat + (random() - 0.5) * 0.01,
          lng: input.lng + (random() - 0.5) * 0.01,
        },
      },
      types: ["cafe", "food", "establishment"],
      business_status: "OPERATIONAL",
      rating: 4.2,
      user_ratings_total: 156,
    },
    {
      place_id: `mock-${seed}-2`,
      name: "Plomberie Express",
      vicinity: "456 Boulevard Saint-Laurent",
      geometry: {
        location: {
          lat: input.lat + (random() - 0.5) * 0.01,
          lng: input.lng + (random() - 0.5) * 0.01,
        },
      },
      types: ["plumber", "establishment"],
      business_status: "OPERATIONAL",
      rating: 4.7,
      user_ratings_total: 89,
    },
    {
      place_id: `mock-${seed}-3`,
      name: "Salon Beauté Plus",
      vicinity: "789 Rue Sherbrooke",
      geometry: {
        location: {
          lat: input.lat + (random() - 0.5) * 0.01,
          lng: input.lng + (random() - 0.5) * 0.01,
        },
      },
      types: ["hair_care", "beauty_salon", "establishment"],
      business_status: "OPERATIONAL",
      rating: 4.5,
      user_ratings_total: 234,
    },
    {
      place_id: `mock-${seed}-4`,
      name: "Bistro Le Plateau",
      vicinity: "321 Avenue du Mont-Royal",
      geometry: {
        location: {
          lat: input.lat + (random() - 0.5) * 0.01,
          lng: input.lng + (random() - 0.5) * 0.01,
        },
      },
      types: ["restaurant", "food", "establishment"],
      business_status: "OPERATIONAL",
      rating: 4.3,
      user_ratings_total: 412,
    },
    {
      place_id: `mock-${seed}-5`,
      name: "Clinique Santé Vie",
      vicinity: "555 Rue Notre-Dame",
      geometry: {
        location: {
          lat: input.lat + (random() - 0.5) * 0.01,
          lng: input.lng + (random() - 0.5) * 0.01,
        },
      },
      types: ["physiotherapist", "health", "establishment"],
      business_status: "OPERATIONAL",
      rating: 4.8,
      user_ratings_total: 67,
    },
  ];

  // Filter by keyword if provided
  if (input.keyword) {
    const lowerKeyword = input.keyword.toLowerCase();
    return basePlaces.filter((p) => {
      const nameMatch = p.name.toLowerCase().includes(lowerKeyword);
      const typesMatch = p.types?.some(t => t.toLowerCase().includes(lowerKeyword));
      return nameMatch || typesMatch;
    });
  }

  return basePlaces;
}

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}
