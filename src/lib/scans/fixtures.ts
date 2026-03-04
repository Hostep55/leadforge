import { OSMBusiness } from "@/lib/osm/types";

export function mockBusinesses(
  lat: number,
  lng: number,
  radiusM?: number,
  keyword?: string | null
): OSMBusiness[] {
  // Generate unique seed from lat/lng to get different results per location
  const seed = Math.abs(Math.floor(lat * 1000 + lng * 1000));
  const random = seededRandom(seed);

  const allBusinesses: OSMBusiness[] = [
    {
      osmType: "node",
      osmId: `mock-${seed}-1`,
      lat: lat + (random() - 0.5) * 0.01,
      lng: lng + (random() - 0.5) * 0.01,
      tags: {
        name: "Clinique Axis Physio",
        healthcare: "physiotherapist",
        "addr:street": "Rue Sherbrooke O",
        "addr:housenumber": "1234",
        "addr:city": "Montreal",
        "addr:postcode": "H3G",
        phone: "+1 514-555-0101",
        website: "http://clinique-axis.example",
      },
    },
    {
      osmType: "node",
      osmId: `mock-${seed}-2`,
      lat: lat + (random() - 0.5) * 0.01,
      lng: lng + (random() - 0.5) * 0.01,
      tags: {
        name: "Nordic Plumbing",
        craft: "plumber",
        "addr:street": "Boulevard Saint-Laurent",
        "addr:housenumber": "55",
        "addr:city": "Montreal",
        phone: "+1 514-555-0110",
        "contact:email": "hello@nordicplumbing.example",
      },
    },
    {
      osmType: "way",
      osmId: `mock-${seed}-3`,
      lat: lat + (random() - 0.5) * 0.01,
      lng: lng + (random() - 0.5) * 0.01,
      tags: {
        name: "Salon Lumiere",
        shop: "hairdresser",
        "addr:street": "Rue Saint-Denis",
        "addr:housenumber": "987",
        "addr:city": "Montreal",
        website: "https://salonlumiere.example",
        instagram: "https://instagram.com/salonlumiere",
      },
    },
    {
      osmType: "node",
      osmId: `mock-${seed}-4`,
      lat: lat + (random() - 0.5) * 0.01,
      lng: lng + (random() - 0.5) * 0.01,
      tags: {
        name: "Cafe Vieux-Port",
        amenity: "cafe",
        "addr:street": "Rue de la Commune O",
        "addr:housenumber": "10",
        "addr:city": "Montreal",
        phone: "+1 514-555-0188",
      },
    },
    {
      osmType: "relation",
      osmId: `mock-${seed}-5`,
      lat: lat + (random() - 0.5) * 0.01,
      lng: lng + (random() - 0.5) * 0.01,
      tags: {
        name: "Summit Legal",
        office: "lawyer",
        "addr:street": "Avenue du Parc",
        "addr:housenumber": "222",
        "addr:city": "Montreal",
        website: "http://summitlegal.example",
        facebook: "https://facebook.com/summitlegal",
      },
    },
    {
      osmType: "node",
      osmId: `mock-${seed}-6`,
      lat: lat + (random() - 0.5) * 0.01,
      lng: lng + (random() - 0.5) * 0.01,
      tags: {
        name: "EcoElectric HVAC",
        craft: "electrician",
        "addr:street": "Rue Notre-Dame O",
        "addr:housenumber": "450",
        "addr:city": "Montreal",
        phone: "+1 514-555-0220",
        "contact:email": "info@ecoelectric.example",
      },
    },
    {
      osmType: "node",
      osmId: `mock-${seed}-7`,
      lat: lat + (random() - 0.5) * 0.01,
      lng: lng + (random() - 0.5) * 0.01,
      tags: {
        name: "Bistro Le Plateau",
        amenity: "restaurant",
        cuisine: "french",
        "addr:street": "Avenue du Mont-Royal E",
        "addr:housenumber": "123",
        "addr:city": "Montreal",
        website: "http://bistro-plateau.example",
      },
    },
  ];

  // Filter by keyword if provided
  let filtered = allBusinesses;
  if (keyword && keyword.trim()) {
    const lowerKeyword = keyword.toLowerCase();
    filtered = allBusinesses.filter((b) =>
      (b.tags.name ?? "").toLowerCase().includes(lowerKeyword)
    );
  }

  // Simulate radius filtering (rough approximation)
  const radiusKm = (radiusM ?? 1000) / 1000;
  const maxOffset = radiusKm / 111; // ~111 km per degree
  return filtered.filter((b) => {
    const dLat = Math.abs(b.lat - lat);
    const dLng = Math.abs(b.lng - lng);
    return dLat <= maxOffset && dLng <= maxOffset;
  });
}

// Simple seeded random for consistent but different results per location
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}
