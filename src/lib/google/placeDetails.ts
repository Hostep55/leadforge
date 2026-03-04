import { env } from "@/lib/env";
import { prisma } from "@/lib/db";

export type PlaceDetails = {
  place_id: string;
  name: string;
  formatted_address?: string;
  formatted_phone_number?: string;
  international_phone_number?: string;
  website?: string;
  rating?: number;
  user_ratings_total?: number;
  types?: string[];
  business_status?: string;
  geometry?: {
    location: {
      lat: number;
      lng: number;
    };
  };
};

type GooglePlaceDetailsResponse = {
  result: PlaceDetails;
  status: string;
};

const REQUIRED_FIELDS = [
  "place_id",
  "name",
  "formatted_address",
  "formatted_phone_number",
  "international_phone_number",
  "website",
  "rating",
  "user_ratings_total",
  "types",
  "business_status",
  "geometry",
].join(",");

export async function getPlaceDetails(
  placeId: string
): Promise<PlaceDetails | null> {
  if (env.mockMode) {
    return mockPlaceDetails(placeId);
  }

  if (!env.googleMapsApiKey) {
    throw new Error("GOOGLE_MAPS_API_KEY not configured");
  }

  // Check cache
  const cached = await prisma.placeDetailsCache.findUnique({
    where: { placeId },
  });

  if (cached && cached.expiresAt > new Date()) {
    return cached.responseJson as PlaceDetails;
  }

  const url = new URL("https://maps.googleapis.com/maps/api/place/details/json");
  url.searchParams.set("place_id", placeId);
  url.searchParams.set("fields", REQUIRED_FIELDS);
  url.searchParams.set("key", env.googleMapsApiKey);

  try {
    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: {
        'Accept': 'application/json',
        'Accept-Charset': 'utf-8',
      },
    });

    if (!response.ok) {
      console.error("Place Details API error:", response.status);
      return null;
    }

    const data = (await response.json()) as GooglePlaceDetailsResponse;

    if (data.status !== "OK" || !data.result) {
      console.warn("Place Details status:", data.status);
      return null;
    }

    // Cache for 7 days
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.placeDetailsCache.upsert({
      where: { placeId },
      update: {
        responseJson: data.result as any,
        expiresAt,
      },
      create: {
        placeId,
        responseJson: data.result as any,
        expiresAt,
      },
    });

    return data.result;
  } catch (error) {
    console.error("Place Details failed:", error);
    return null;
  }
}

function mockPlaceDetails(placeId: string): PlaceDetails {
  // Extract seed from placeId for consistent mock data
  const seed = placeId.split("-").pop() || "1";
  const idx = parseInt(seed, 10) || 1;

  const mockData: Record<number, PlaceDetails> = {
    1: {
      place_id: placeId,
      name: "Café Régal",
      formatted_address: "123 Rue Saint-Denis, Montreal, QC H2X 1K4, Canada",
      formatted_phone_number: "(514) 555-0101",
      website: "https://caferegal.example.com",
      rating: 4.2,
      user_ratings_total: 156,
      types: ["cafe", "food", "establishment"],
      business_status: "OPERATIONAL",
    },
    2: {
      place_id: placeId,
      name: "Plomberie Express",
      formatted_address: "456 Boulevard Saint-Laurent, Montreal, QC H2X 2T1, Canada",
      formatted_phone_number: "(514) 555-0202",
      website: "https://plomberieexpress.example.com",
      rating: 4.7,
      user_ratings_total: 89,
      types: ["plumber", "establishment"],
      business_status: "OPERATIONAL",
    },
    3: {
      place_id: placeId,
      name: "Salon Beauté Plus",
      formatted_address: "789 Rue Sherbrooke, Montreal, QC H3A 1E3, Canada",
      formatted_phone_number: "(514) 555-0303",
      rating: 4.5,
      user_ratings_total: 234,
      types: ["hair_care", "beauty_salon", "establishment"],
      business_status: "OPERATIONAL",
    },
    4: {
      place_id: placeId,
      name: "Bistro Le Plateau",
      formatted_address: "321 Avenue du Mont-Royal, Montreal, QC H2T 1P3, Canada",
      formatted_phone_number: "(514) 555-0404",
      website: "https://bistroplateau.example.com",
      rating: 4.3,
      user_ratings_total: 412,
      types: ["restaurant", "food", "establishment"],
      business_status: "OPERATIONAL",
    },
    5: {
      place_id: placeId,
      name: "Clinique Santé Vie",
      formatted_address: "555 Rue Notre-Dame, Montreal, QC H2Y 1T6, Canada",
      formatted_phone_number: "(514) 555-0505",
      website: "https://cliniquesantevie.example.com",
      rating: 4.8,
      user_ratings_total: 67,
      types: ["physiotherapist", "health", "establishment"],
      business_status: "OPERATIONAL",
    },
  };

  return mockData[idx] || mockData[1];
}
