import { env } from "@/lib/env";
import { OSMBusiness } from "@/lib/osm/types";
import { mockBusinesses } from "@/lib/scans/fixtures";

type OverpassElement = {
  id: number;
  type: "node" | "way" | "relation";
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

type OverpassResponse = {
  elements: OverpassElement[];
};

const CATEGORY_KEYS = [
  "amenity",
  "shop",
  "tourism",
  "healthcare",
  "office",
  "craft",
  "leisure",
  "man_made",
];

export async function fetchBusinessesFromOverpass(input: {
  lat: number;
  lng: number;
  radiusM: number;
  keyword?: string | null;
}): Promise<OSMBusiness[]> {
  if (env.mockMode) {
    return mockBusinesses(input.lat, input.lng, input.radiusM, input.keyword);
  }

  const keywordFilter = input.keyword
    ? `["name"~"${escapeRegex(input.keyword)}",i]`
    : "";

  // Only commercial businesses - exclude public infrastructure
  const commercialQueries = [
    // Shops
    `node(around:${input.radiusM},${input.lat},${input.lng})["shop"]["name"]${keywordFilter};`,
    `way(around:${input.radiusM},${input.lat},${input.lng})["shop"]["name"]${keywordFilter};`,
    // Restaurants, cafes, bars
    `node(around:${input.radiusM},${input.lat},${input.lng})["amenity"~"restaurant|cafe|bar|pub|fast_food|food_court"]["name"]${keywordFilter};`,
    `way(around:${input.radiusM},${input.lat},${input.lng})["amenity"~"restaurant|cafe|bar|pub|fast_food|food_court"]["name"]${keywordFilter};`,
    // Services
    `node(around:${input.radiusM},${input.lat},${input.lng})["craft"]["name"]${keywordFilter};`,
    `way(around:${input.radiusM},${input.lat},${input.lng})["craft"]["name"]${keywordFilter};`,
    // Healthcare (private clinics)
    `node(around:${input.radiusM},${input.lat},${input.lng})["healthcare"]["name"]${keywordFilter};`,
    `way(around:${input.radiusM},${input.lat},${input.lng})["healthcare"]["name"]${keywordFilter};`,
    // Professional offices
    `node(around:${input.radiusM},${input.lat},${input.lng})["office"]["name"]${keywordFilter};`,
    `way(around:${input.radiusM},${input.lat},${input.lng})["office"]["name"]${keywordFilter};`,
    // Tourism (hotels, attractions - commercial)
    `node(around:${input.radiusM},${input.lat},${input.lng})["tourism"~"hotel|guest_house|hostel|attraction|museum"]["name"]${keywordFilter};`,
    `way(around:${input.radiusM},${input.lat},${input.lng})["tourism"~"hotel|guest_house|hostel|attraction|museum"]["name"]${keywordFilter};`,
  ].join("\n");

  const body = `[out:json][timeout:25];
(
${commercialQueries}
);
out center tags;`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(env.overpassUrl, {
      method: "POST",
      headers: {
        "User-Agent": env.userAgent,
        "Content-Type": "text/plain",
      },
      body,
      signal: controller.signal,
    });

    if (!response.ok) {
      console.error("Overpass error:", response.status);
      return [];
    }

    const data = (await response.json()) as OverpassResponse;
    return data.elements
      .map((element) => ({
        osmType: element.type,
        osmId: String(element.id),
        lat: element.lat ?? element.center?.lat,
        lng: element.lon ?? element.center?.lon,
        tags: element.tags ?? {},
      }))
      .filter((item): item is OSMBusiness => {
        // Must have coordinates and a name
        if (!item.lat || !item.lng || !item.tags.name) return false;
        
        // Exclude public infrastructure that might slip through
        const excludeTypes = [
          "swimming_pool",
          "park",
          "garden",
          "playground",
          "sports_centre",
          "bicycle_rental",
          "parking",
          "toilets",
          "waste_basket",
        ];
        
        const leisure = item.tags.leisure;
        const amenity = item.tags.amenity;
        
        if (leisure && excludeTypes.includes(leisure)) return false;
        if (amenity && excludeTypes.includes(amenity)) return false;
        
        return true;
      });
  } catch (error) {
    console.error("Overpass fetch failed:", error);
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
