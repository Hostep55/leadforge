import { config } from "dotenv";
config();

import { PrismaClient } from "@prisma/client";
import crypto from "crypto";

const prisma = new PrismaClient();

const env = {
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY,
  mockMode: process.env.MOCK_MODE === "true" || process.env.MOCK_MODE === "1",
};

type GeocodeResult = {
  lat: number;
  lng: number;
  formattedAddress: string;
};

type GoogleGeocodeResponse = {
  results: Array<{
    formatted_address: string;
    geometry: {
      location: {
        lat: number;
        lng: number;
      };
    };
  }>;
  status: string;
};

async function geocodeAddress(
  query: string,
  cityDefault = "Montreal, QC, Canada"
): Promise<GeocodeResult | null> {
  if (!env.googleMapsApiKey) {
    throw new Error("GOOGLE_MAPS_API_KEY not configured");
  }

  const cached = await prisma.geocodeCache.findUnique({
    where: { query },
  });

  if (cached && cached.expiresAt > new Date()) {
    return {
      lat: cached.lat,
      lng: cached.lng,
      formattedAddress: cached.formattedAddress,
    };
  }

  const finalQuery = query.toLowerCase().includes("montreal")
    ? query
    : `${query}, ${cityDefault}`;

  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", finalQuery);
  url.searchParams.set("key", env.googleMapsApiKey);

  try {
    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.error("Geocode API error:", response.status);
      return null;
    }

    const data = (await response.json()) as GoogleGeocodeResponse;

    if (data.status !== "OK" || !data.results[0]) {
      console.warn("Geocode no results:", data.status);
      return null;
    }

    const result = data.results[0];
    const geocoded: GeocodeResult = {
      lat: result.geometry.location.lat,
      lng: result.geometry.location.lng,
      formattedAddress: result.formatted_address,
    };

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.geocodeCache.upsert({
      where: { query },
      update: {
        lat: geocoded.lat,
        lng: geocoded.lng,
        formattedAddress: geocoded.formattedAddress,
        expiresAt,
      },
      create: {
        query,
        lat: geocoded.lat,
        lng: geocoded.lng,
        formattedAddress: geocoded.formattedAddress,
        expiresAt,
      },
    });

    return geocoded;
  } catch (error) {
    console.error("Geocode failed:", error);
    return null;
  }
}

type PlaceCandidate = {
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

type GooglePlacesResponse = {
  results: PlaceCandidate[];
  status: string;
  next_page_token?: string;
};

const MAX_PLACES_PER_SCAN = 300;
const MAX_PAGES_PER_SCAN = 15;
const NEXT_PAGE_DELAY_MS = 2000;

async function nearbySearch(input: {
  lat: number;
  lng: number;
  radiusM: number;
  keyword?: string | null;
  includedTypes?: string[];
}): Promise<PlaceCandidate[]> {
  if (!env.googleMapsApiKey) {
    throw new Error("GOOGLE_MAPS_API_KEY not configured");
  }

  const radius = Math.min(input.radiusM, 50000);
  const cacheKey = generateCacheKey(input);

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
    params.set("type", input.includedTypes[0]);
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

      await new Promise((resolve) => setTimeout(resolve, NEXT_PAGE_DELAY_MS));
    }

    const trimmed = allResults.slice(0, MAX_PLACES_PER_SCAN);

    const nonCommercialTypes = [
      "political", "locality", "neighborhood", "sublocality",
      "administrative_area_level_1", "administrative_area_level_2",
      "administrative_area_level_3", "postal_code", "country", "route",
      "street_address", "intersection", "natural_feature", "park",
      "premise", "subpremise", "plus_code", "colloquial_area",
      "transit_station", "subway_station", "bus_station", "train_station",
      "light_rail_station", "atm", "library", "local_government_office",
      "city_hall", "courthouse", "fire_station", "police", "post_office",
      "convenience_store", "gas_station", "parking",
    ];

    const businessesOnly = trimmed.filter((place) => {
      const types = place.types || [];
      
      const hasNonCommercialType = types.some((type) =>
        nonCommercialTypes.includes(type)
      );
      
      if (hasNonCommercialType) {
        return false;
      }
      
      const hasRating = place.rating != null && place.rating > 0;
      const hasReviews = place.user_ratings_total != null && place.user_ratings_total > 0;
      const hasBusinessStatus = place.business_status === "OPERATIONAL" || place.business_status === "CLOSED_TEMPORARILY";
      const hasEstablishmentType = types.includes("establishment") || types.includes("point_of_interest");
      
      const signalCount = 
        (hasRating ? 2 : 0) + 
        (hasReviews ? 1 : 0) + 
        (hasBusinessStatus ? 1 : 0) + 
        (hasEstablishmentType ? 1 : 0);
      
      return signalCount >= 2;
    });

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

const EXCLUDED_TYPES = new Set([
  "parking", "atm", "bank", "gas_station", "post_office",
  "transit_station", "train_station", "bus_station", "subway_station",
  "airport", "lodging", "school", "university", "library",
  "church", "mosque", "synagogue", "cemetery", "hospital",
  "fire_station", "police", "city_hall", "local_government_office",
  "courthouse", "embassy", "shopping_mall", "department_store",
  "supermarket", "grocery_or_supermarket", "convenience_store",
  "storage", "self_storage", "finance", "insurance_agency",
  "real_estate_agency", "accounting", "political", "place_of_worship",
  "funeral_home", "travel_agency",
]);

const EXCLUDED_NAME_KEYWORDS = [
  "mcdonald", "tim hortons", "starbucks", "subway", "burger king",
  "wendy", "a&w", "pizza pizza", "st-hubert", "harvey's",
  "couche-tard", "dépanneur", "depanneur", "jean coutu",
  "pharmaprix", "shoppers drug", "dollarama", "walmart", "costco",
  "maxi", "iga extra", "metro plus", "provigo", "loblaws",
  "canadian tire", "home depot", "rona", "réno-dépôt", "best buy",
  "bell canada", "rogers", "vidéotron", "desjardins", "td bank",
  "rbc", "bmo", "scotiabank", "national bank", "apartments",
  "apartment", "condos", "condo", "condominiums", "résidence",
  "residence", "résidences", "habitation", "habitations",
  "logement", "logements", "stationnement", "parking", "storage",
  "entreposage", "tour", "tours", "building", "plaza",
  "centre commercial", "mall", "école", "school", "church",
  "église", "mosquée", "synagogue", "garderie", "daycare",
  "cpé", "cpe", "foundation", "fondation", "charity", "charité",
  "aide", "immigration", "community center", "centre communautaire",
  "association", "organisme", "non-profit", "nonprofit", "ngo",
  "ong", "entraide", "bénévole", "volunteer", "government",
  "gouvernement", "ministry", "ministère", "consulate", "consulat",
  "resources inc", "ressources inc", "capital inc", "capital ltd",
  "holdings", "investments", "investissements", "securities",
  "financial group", "groupe financier", "advisory", "consulting group",
];

type PreFilterStats = {
  original: number;
  filtered: number;
  removedByTypes: number;
  removedByName: number;
  removedAsDuplicates: number;
};

type FilteredOutRecord = {
  place_id: string;
  name: string;
  reason: string;
};

function preFilterResults(places: PlaceCandidate[]): {
  filtered: PlaceCandidate[];
  stats: PreFilterStats;
  filteredOut: FilteredOutRecord[];
} {
  const original = places.length;
  const filteredOut: FilteredOutRecord[] = [];
  let removedByTypes = 0;
  let removedByName = 0;
  let removedAsDuplicates = 0;

  let remaining = places;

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

  const afterNameFilter = remaining.filter((place) => {
    const nameLower = place.name.toLowerCase().trim();
    const hasExcludedKeyword = EXCLUDED_NAME_KEYWORDS.some((keyword) =>
      nameLower.includes(keyword)
    );
    if (hasExcludedKeyword) {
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
    `Pre-filter: ${original} → ${filtered} (removed ${removedByTypes} by types, ${removedByName} by name, ${removedAsDuplicates} as duplicates)`
  );

  return {
    filtered: afterDuplicateFilter,
    stats: {
      original,
      filtered,
      removedByTypes,
      removedByName,
      removedAsDuplicates,
    },
    filteredOut,
  };
}

async function testSearch() {
  try {
    console.log("=".repeat(80));
    console.log("Starting search...");
    console.log("=".repeat(80));
    
    const location = "Rosemont, Montreal";
    const radius = 2500;
    const keyword = "plumber electrician";

    console.log("\nGeocoding location:", location);
    const geocode = await geocodeAddress(location);
    
    if (!geocode) {
      console.error("Failed to geocode location");
      return;
    }

    console.log("Geocoded:", geocode.formattedAddress);
    console.log(`Coordinates: ${geocode.lat}, ${geocode.lng}`);
    
    console.log("\nSearching places...");
    console.log(`Radius: ${radius}m`);
    console.log(`Keyword: ${keyword}`);
    
    const rawResults = await nearbySearch({
      lat: geocode.lat,
      lng: geocode.lng,
      radiusM: radius,
      keyword: keyword,
    });

    console.log(`\nRaw results found: ${rawResults.length}`);

    const { filtered, stats, filteredOut } = preFilterResults(rawResults);
    
    console.log("\n" + "=".repeat(80));
    console.log("FILTER STATISTICS");
    console.log("=".repeat(80));
    console.log(`Original: ${stats.original}`);
    console.log(`Filtered: ${stats.filtered}`);
    console.log(`Removed by types: ${stats.removedByTypes}`);
    console.log(`Removed by name: ${stats.removedByName}`);
    console.log(`Removed as duplicates: ${stats.removedAsDuplicates}`);

    console.log("\n" + "=".repeat(80));
    console.log("FILTERED RESULTS");
    console.log("=".repeat(80));
    
    if (filtered.length === 0) {
      console.log("\nNo results found after filtering.");
    } else {
      filtered.forEach((place, index) => {
        console.log(`\n[${index + 1}] ${place.name}`);
        console.log(`    Place ID: ${place.place_id}`);
        console.log(`    Address: ${place.vicinity || "N/A"}`);
        console.log(`    Location: ${place.geometry.location.lat}, ${place.geometry.location.lng}`);
        console.log(`    Types: ${place.types?.join(", ") || "N/A"}`);
        console.log(`    Rating: ${place.rating || "N/A"} (${place.user_ratings_total || 0} reviews)`);
        console.log(`    Status: ${place.business_status || "N/A"}`);
      });
    }

    console.log("\n" + "=".repeat(80));
    console.log("RESULTS FOR COPY-PASTE");
    console.log("=".repeat(80));
    console.log(JSON.stringify(filtered, null, 2));
    
  } catch (error) {
    console.error("\nError during search:", error);
  } finally {
    await prisma.$disconnect();
    process.exit(0);
  }
}

testSearch();
