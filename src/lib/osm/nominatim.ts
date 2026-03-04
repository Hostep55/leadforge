import { env } from "@/lib/env";
import { GeocodeResult } from "@/lib/osm/types";

const MOCK_GEOCODE: GeocodeResult = {
  lat: 45.5017,
  lng: -73.5673,
  displayName: "Montreal, QC, Canada",
};

type NominatimResult = {
  lat: string;
  lon: string;
  display_name: string;
};

export async function geocodeLocation(
  query: string,
  strictMontreal: boolean
): Promise<GeocodeResult | null> {
  if (env.mockMode) {
    return MOCK_GEOCODE;
  }

  const params = new URLSearchParams({
    q: strictMontreal ? `${query}, Montreal` : query,
    format: "json",
    limit: "1",
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${env.nominatimUrl}?${params.toString()}`, {
      headers: {
        "User-Agent": env.userAgent,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as NominatimResult[];
    if (data.length === 0) {
      return null;
    }

    const item = data[0];
    return {
      lat: Number(item.lat),
      lng: Number(item.lon),
      displayName: item.display_name,
    };
  } finally {
    clearTimeout(timeout);
  }
}
