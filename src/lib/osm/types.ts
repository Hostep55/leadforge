export type OSMBusiness = {
  osmType: "node" | "way" | "relation";
  osmId: string;
  lat: number;
  lng: number;
  tags: Record<string, string>;
};

export type GeocodeResult = {
  lat: number;
  lng: number;
  displayName: string;
};

export function getAddressText(tags: Record<string, string>): string | null {
  const street = tags["addr:street"];
  const house = tags["addr:housenumber"];
  const city = tags["addr:city"];
  const postcode = tags["addr:postcode"];
  const parts = [
    [house, street].filter(Boolean).join(" ").trim(),
    city,
    postcode,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
}

export function detectCategory(tags: Record<string, string>): string | null {
  const keys = [
    "amenity",
    "shop",
    "tourism",
    "healthcare",
    "office",
    "craft",
    "leisure",
    "man_made",
  ];
  for (const key of keys) {
    if (tags[key]) {
      return `${key}:${tags[key]}`;
    }
  }
  return null;
}
