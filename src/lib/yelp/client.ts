import { env } from "@/lib/env";

export type YelpBusiness = {
  id: string;
  name: string;
  url: string;
  phone: string;
  display_phone: string;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  location: {
    address1: string | null;
    address2: string | null;
    address3: string | null;
    city: string;
    zip_code: string;
    country: string;
    state: string;
    display_address: string[];
  };
  categories: Array<{ alias: string; title: string }>;
  rating?: number;
  review_count?: number;
  image_url?: string;
};

type YelpSearchResponse = {
  businesses: YelpBusiness[];
  total: number;
};

export async function searchYelpBusinesses(input: {
  lat: number;
  lng: number;
  radiusM: number;
  keyword?: string | null;
}): Promise<YelpBusiness[]> {
  if (!env.yelpApiKey) {
    throw new Error("YELP_API_KEY not configured");
  }

  const radius = Math.min(input.radiusM, 40000);
  const params = new URLSearchParams({
    latitude: input.lat.toString(),
    longitude: input.lng.toString(),
    radius: radius.toString(),
    limit: "50",
  });

  if (input.keyword) {
    params.set("term", input.keyword);
  }

  const url = `https://api.yelp.com/v3/businesses/search?${params}`;

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${env.yelpApiKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.error("Yelp API error:", response.status, await response.text());
      return [];
    }

    const data = (await response.json()) as YelpSearchResponse;
    return data.businesses;
  } catch (error) {
    console.error("Failed to fetch from Yelp:", error);
    return [];
  }
}

export function yelpToOSMFormat(yelp: YelpBusiness) {
  const category = yelp.categories[0]?.alias ?? "business";
  const addressParts = [
    yelp.location.address1,
    yelp.location.city,
    yelp.location.state,
    yelp.location.zip_code,
  ].filter(Boolean);

  return {
    osmType: "yelp" as const,
    osmId: yelp.id,
    lat: yelp.coordinates.latitude,
    lng: yelp.coordinates.longitude,
    tags: {
      name: yelp.name,
      website: yelp.url,
      phone: yelp.phone || yelp.display_phone,
      "addr:street": yelp.location.address1 || undefined,
      "addr:city": yelp.location.city,
      "addr:postcode": yelp.location.zip_code,
      "addr:state": yelp.location.state,
      category: category,
      rating: yelp.rating?.toString(),
      reviews: yelp.review_count?.toString(),
    },
  };
}
