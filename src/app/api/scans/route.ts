import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { geocodeAddress } from "@/lib/google/geocode";
import { runScan } from "@/lib/scans/runner";

const scanSchema = z.object({
  locationQuery: z.string().trim().min(1).optional(),
  neighborhoods: z.array(z.string().trim().min(1)).optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  radiusM: z.number().int().positive(),
  keyword: z.string().trim().optional(),
  niches: z.array(z.string().trim().min(1)).optional(),
  types: z.array(z.string()).optional(),
  filters: z.object({
    requireTextOutreach: z.boolean().optional(),
    requireStrongWebsiteNeed: z.boolean().optional(),
    applyIcpFilter: z.boolean().optional(),
    enableAutomationLeads: z.boolean().optional(),
    minWebsiteLeadScore: z.number().int().min(0).max(100).optional(),
  }).optional(),
});

export async function GET() {
  const scans = await prisma.scan.findMany({
    orderBy: { createdAt: "desc" },
    take: 10,
  });
  return NextResponse.json({ scans });
}

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = scanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const splitCommaList = (value?: string): string[] =>
    (value || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

  const neighborhoods = (data.neighborhoods || []).map((value) => value.trim()).filter(Boolean);
  const niches = (data.niches || []).map((value) => value.trim()).filter(Boolean);
  const neighborhoodsFromLocation = neighborhoods.length === 0 ? splitCommaList(data.locationQuery) : [];
  const nichesFromKeyword = niches.length === 0 ? splitCommaList(data.keyword) : [];
  const finalNeighborhoods =
    neighborhoods.length > 0
      ? neighborhoods
      : neighborhoodsFromLocation.length > 1
        ? neighborhoodsFromLocation
        : [];
  const finalNiches =
    niches.length > 0
      ? niches
      : nichesFromKeyword.length > 1
        ? nichesFromKeyword
        : [];
  let lat = data.lat ?? null;
  let lng = data.lng ?? null;

  const hasAnyLocationInput =
    !!data.locationQuery || finalNeighborhoods.length > 0 || !(lat === null || lng === null);
  if (!hasAnyLocationInput) {
    return NextResponse.json(
      { error: "Provide locationQuery, neighborhoods, or lat/lng." },
      { status: 400 }
    );
  }

  // For single-location scans, keep backward-compatible geocoding behavior.
  if (data.locationQuery && finalNeighborhoods.length === 0 && (lat === null || lng === null)) {
    const geocode = await geocodeAddress(data.locationQuery);
    if (!geocode) {
      return NextResponse.json(
        { error: "Geocoding failed for the provided location." },
        { status: 400 }
      );
    }
    lat = geocode.lat;
    lng = geocode.lng;
  }

  const hasMultiConfig = finalNeighborhoods.length > 0 || finalNiches.length > 0;
  const hasCustomFilters = !!data.filters;
  const normalizedFilters = data.filters
    ? {
        requireTextOutreach: data.filters.requireTextOutreach ?? true,
        requireStrongWebsiteNeed: data.filters.requireStrongWebsiteNeed ?? true,
        applyIcpFilter: data.filters.applyIcpFilter ?? true,
        enableAutomationLeads: data.filters.enableAutomationLeads ?? false,
        minWebsiteLeadScore: data.filters.minWebsiteLeadScore ?? 40,
      }
    : null;
  const typesJson = hasMultiConfig
    ? {
        types: data.types ?? null,
        neighborhoods: finalNeighborhoods.length > 0 ? finalNeighborhoods : null,
        niches: finalNiches.length > 0 ? finalNiches : null,
        filters: normalizedFilters,
      }
    : (hasCustomFilters
        ? {
            types: data.types ?? null,
            neighborhoods: null,
            niches: null,
            filters: normalizedFilters,
          }
        : (data.types ?? null));

  const scan = await prisma.scan.create({
    data: {
      locationQuery: data.locationQuery ?? null,
      lat: lat ?? 0,
      lng: lng ?? 0,
      radiusM: data.radiusM,
      keyword: data.keyword ?? null,
      typesJson,
      status: "queued",
      progressJson: { total: 0, processed: 0 },
    },
  });

  void runScan(scan.id);

  return NextResponse.json({ scan });
}
