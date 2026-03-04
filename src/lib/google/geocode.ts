import { env } from "@/lib/env";
import { prisma } from "@/lib/db";

export type GeocodeResult = {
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

export async function geocodeAddress(
  query: string,
  cityDefault = "Montreal, QC, Canada"
): Promise<GeocodeResult | null> {
  if (env.mockMode) {
    return mockGeocode(query);
  }

  if (!env.googleMapsApiKey) {
    throw new Error("GOOGLE_MAPS_API_KEY not configured");
  }

  // Check cache first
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

  // Build query with city default if no city mentioned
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

    // Cache for 7 days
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

function mockGeocode(query: string): GeocodeResult {
  // Simple mock: hash query to get consistent lat/lng
  const hash = query.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const latOffset = (hash % 100) / 1000; // 0-0.1
  const lngOffset = ((hash % 50) / 1000) * -1; // 0 to -0.05

  return {
    lat: 45.5017 + latOffset,
    lng: -73.5673 + lngOffset,
    formattedAddress: `${query}, Montreal, QC, Canada`,
  };
}
