import pLimit from "p-limit";
import { prisma } from "@/lib/db";
import { geocodeAddress } from "@/lib/google/geocode";
import { nearbySearch, PlaceCandidate, preFilterResults } from "@/lib/google/placesSearch";
import { getPlaceDetails } from "@/lib/google/placeDetails";
import { classifyBusinessType } from "@/lib/google/typeClassifier";
import { isLowPriority } from "@/lib/google/isLowPriority";
import { auditWebsite } from "@/lib/scans/audit";
import { resolveContacts } from "@/lib/scans/contacts";
import { distanceMeters } from "@/lib/scans/geo";
import { computeLeadScoreGoogle } from "@/lib/scans/scoringGoogle";
import { generatePitchBullets } from "@/lib/pitch/generatePitchBullets";
import { getContactMethod } from "@/lib/contacts/getContactMethod";
import { calculateOutreachReadiness } from "@/lib/contacts/contactMethod";
import { calculateConfidenceScore } from "@/lib/contacts/confidenceScore";
import { cleanWebsiteUrl, cleanEmail, cleanFacebookUrl, validateInstagramUrl } from "@/lib/contacts/validateContacts";
import { generateOutreachMessage } from "@/lib/outreach/generateOutreachMessage";

const CONCURRENCY_DETAILS = 5;
const CONCURRENCY_WEBSITES = 3;

// When no keyword is specified the Google Places nearbysearch returns only
// ~10-20 "prominent" generic places. These default keywords cover all ICP tiers
// and are searched in parallel; duplicates are removed by place_id.
const DEFAULT_ICP_NICHES = [
  // S_PLUS
  "hair salon",
  "barber",
  "spa nail salon",
  // S
  "dentist clinic",
  "physiotherapy chiropractor",
  // A
  "gym yoga fitness",
  // B
  "tattoo bakery florist",
  // C
  "plumber electrician locksmith",
];

type ScanSearchConfig = {
  includedTypes?: string[];
  neighborhoods: string[];
  niches: string[];
};

type CandidateSourceContext = {
  neighborhoods: Set<string>;
  niches: Set<string>;
  combinations: Set<string>;
};

function parseScanSearchConfig(scan: {
  locationQuery: string | null;
  keyword: string | null;
  typesJson: unknown;
}): ScanSearchConfig {
  let includedTypes: string[] | undefined;
  let neighborhoods: string[] = [];
  let niches: string[] = [];

  if (Array.isArray(scan.typesJson)) {
    includedTypes = (scan.typesJson as string[]).filter(Boolean);
  } else if (scan.typesJson && typeof scan.typesJson === "object") {
    const cfg = scan.typesJson as any;
    if (Array.isArray(cfg.types)) {
      includedTypes = cfg.types.filter(Boolean);
    }
    if (Array.isArray(cfg.neighborhoods)) {
      neighborhoods = cfg.neighborhoods.map((v: any) => String(v).trim()).filter(Boolean);
    }
    if (Array.isArray(cfg.niches)) {
      niches = cfg.niches.map((v: any) => String(v).trim()).filter(Boolean);
    }
  }

  if (neighborhoods.length === 0 && scan.locationQuery) {
    neighborhoods = [scan.locationQuery];
  }

  if (niches.length === 0) {
    if (scan.keyword) {
      niches = [scan.keyword];
    } else {
      // No keyword: run one search per ICP tier keyword so the Places API
      // returns real business results instead of ~10 generic "prominent" places.
      // Results are deduplicated by place_id before processing.
      niches = DEFAULT_ICP_NICHES;
    }
  }

  return { includedTypes, neighborhoods, niches };
}

function estimateNeedIssueCount(needReason: string): number {
  if (!needReason) return 0;
  if (
    needReason.includes("No website found anywhere") ||
    needReason.includes("Third-party platform page") ||
    needReason.includes("Free-tier/builder site") ||
    needReason.includes("Website unreachable")
  ) {
    return 1;
  }
  return needReason
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean).length;
}

function isStrongWebsiteNeed(needScore: number, needReason: string): boolean {
  const directWebsiteNeed =
    needReason.includes("No website found anywhere") ||
    needReason.includes("Third-party platform page") ||
    needReason.includes("Free-tier/builder site") ||
    needReason.includes("Website unreachable");

  const issueCount = estimateNeedIssueCount(needReason);
  return directWebsiteNeed || (needScore >= 25 && issueCount >= 2);
}

export async function runScan(scanId: string): Promise<void> {
  console.log("[runScan] Starting scan:", scanId);
  const scan = await prisma.scan.findUnique({ where: { id: scanId } });
  if (!scan) {
    console.log("[runScan] Scan not found:", scanId);
    return;
  }

  await prisma.scan.update({
    where: { id: scanId },
    data: { status: "running" },
  });

  try {
    // 1. Build multi-location / multi-niche search config
    const config = parseScanSearchConfig(scan);

    // 2. Resolve scan centers (one per neighborhood, or explicit lat/lng fallback)
    const searchCenters: Array<{ label: string; lat: number; lng: number }> = [];
    for (const neighborhood of config.neighborhoods) {
      console.log("[runScan] Geocoding location:", neighborhood);
      const geocoded = await geocodeAddress(neighborhood);
      if (geocoded) {
        searchCenters.push({ label: neighborhood, lat: geocoded.lat, lng: geocoded.lng });
      } else {
        console.warn("[runScan] Geocoding failed:", neighborhood);
      }
    }

    if (searchCenters.length === 0) {
      searchCenters.push({
        label: scan.locationQuery || "custom-coordinates",
        lat: scan.lat,
        lng: scan.lng,
      });
    }

    // Keep first center on scan for compatibility with current UI.
    const primaryCenter = searchCenters[0];
    await prisma.scan.update({
      where: { id: scanId },
      data: { lat: primaryCenter.lat, lng: primaryCenter.lng },
    });

    // 3. Search places across all center/niche combinations
    const rawCandidatesMap = new Map<string, PlaceCandidate>();
    const candidateSources = new Map<string, CandidateSourceContext>();
    for (const center of searchCenters) {
      for (const niche of config.niches) {
        const nicheLabel = niche.trim() || "All categories";
        console.log("[runScan] Searching places:", {
          center: center.label,
          lat: center.lat,
          lng: center.lng,
          radiusM: scan.radiusM,
          keyword: niche || null,
        });

        const candidates = await nearbySearch({
          lat: center.lat,
          lng: center.lng,
          radiusM: scan.radiusM,
          keyword: niche || null,
          includedTypes: config.includedTypes,
        });

        for (const candidate of candidates) {
          rawCandidatesMap.set(candidate.place_id, candidate);
          const existing = candidateSources.get(candidate.place_id) || {
            neighborhoods: new Set<string>(),
            niches: new Set<string>(),
            combinations: new Set<string>(),
          };
          existing.neighborhoods.add(center.label);
          existing.niches.add(nicheLabel);
          existing.combinations.add(`${center.label} | ${nicheLabel}`);
          candidateSources.set(candidate.place_id, existing);
        }
      }
    }
    const rawCandidates = Array.from(rawCandidatesMap.values());

    console.log("[runScan] Found raw candidates:", rawCandidates.length);

    // 3. Pre-filter results before calling Place Details API
    const { filtered: candidates, stats: preFilterStats, filteredOut } = preFilterResults(rawCandidates);

    console.log("[runScan] After pre-filter:", candidates.length);

    // Store pre-filter stats and filtered-out records
    await prisma.scan.update({
      where: { id: scanId },
      data: {
        preFilterJson: preFilterStats,
        filteredOutJson: filteredOut,
      },
    });

    const total = candidates.length;
    let processed = 0;

    await updateProgress(scanId, { total, processed });

    // 4. Process each place
    const limit = pLimit(CONCURRENCY_DETAILS);
    await Promise.all(
      candidates.map((candidate) =>
        limit(async () => {
          try {
            // Get full details
            const details = await getPlaceDetails(candidate.place_id);
            const sourceContext = candidateSources.get(candidate.place_id);
            const normalizedSourceContext = sourceContext
              ? {
                  neighborhoods: Array.from(sourceContext.neighborhoods),
                  niches: Array.from(sourceContext.niches),
                  combinations: Array.from(sourceContext.combinations),
                }
              : null;
            const primarySourceNeighborhood =
              normalizedSourceContext?.neighborhoods?.[0] || undefined;

            // Upsert Business
            const business = await upsertBusiness(candidate, details, primaryCenter.lat, primaryCenter.lng);

            // Resolve contacts and audit website in parallel
            const rawWebsiteUrl = details?.website || null;
            const websiteUrl = cleanWebsiteUrl(rawWebsiteUrl);

            // If Google Places lists a social profile as the "website" field,
            // cleanWebsiteUrl strips it. Capture it as a social contact instead.
            let websiteAsInstagram: string | null = null;
            let websiteAsFacebook: string | null = null;
            if (rawWebsiteUrl && !websiteUrl) {
              const rawLower = rawWebsiteUrl.toLowerCase();
              if (rawLower.includes("instagram.com")) {
                websiteAsInstagram = validateInstagramUrl(rawWebsiteUrl);
              } else if (rawLower.includes("facebook.com")) {
                websiteAsFacebook = cleanFacebookUrl(rawWebsiteUrl);
              }
            }
            const phone =
              details?.formatted_phone_number ||
              details?.international_phone_number ||
              null;

            const limitWebsite = pLimit(CONCURRENCY_WEBSITES);
            const [contacts, audit] = await Promise.all([
              limitWebsite(async () =>
                resolveContacts(
                  {
                    ...candidate,
                    address: details?.formatted_address || candidate.vicinity || null,
                  },
                  websiteUrl
                )
              ),
              limitWebsite(async () => auditWebsite(websiteUrl)),
            ]);

            const contactInfo = {
              websiteUrl: contacts?.websiteUrl || websiteUrl,
              phone: phone || contacts?.phone || null,
              email: cleanEmail(contacts?.email || null),
              instagramUrl: contacts?.instagramUrl || websiteAsInstagram || null,
              facebookUrl: cleanFacebookUrl(contacts?.facebookUrl || null) || websiteAsFacebook || null,
            };

            // Store contacts - values are already validated
            if (websiteUrl || phone || contacts) {
              await prisma.contacts.upsert({
                where: { businessId: business.id },
                update: {
                  websiteUrl: contactInfo.websiteUrl || undefined,
                  phone: contactInfo.phone || undefined,
                  email: contactInfo.email || undefined,
                  instagramUrl: contactInfo.instagramUrl || undefined,
                  facebookUrl: contactInfo.facebookUrl || undefined,
                  sourcesJson: contacts?.sources || undefined,
                },
                create: {
                  businessId: business.id,
                  websiteUrl: contactInfo.websiteUrl || undefined,
                  phone: contactInfo.phone || undefined,
                  email: contactInfo.email || undefined,
                  instagramUrl: contactInfo.instagramUrl || undefined,
                  facebookUrl: contactInfo.facebookUrl || undefined,
                  sourcesJson: contacts?.sources || undefined,
                },
              });
            }

            // Store website audit
            if (audit) {
              await prisma.websiteAudit.create({
                data: {
                  businessId: business.id,
                  reachable: audit.reachable,
                  finalUrl: audit.finalUrl,
                  https: audit.https,
                  hasViewportMeta: audit.hasViewportMeta,
                  pageBytes: audit.pageBytes,
                  ttfbMs: audit.ttfbMs,
                  slowFlag: audit.slowFlag,
                  qualityScore: audit.qualityScore,
                  qualityIssues: audit.qualityIssues,
                  notesJson: audit.notes,
                },
              });
            }

            // Determine contact method using centralized function
            const contactMethod = getContactMethod(contactInfo);
            const outreachReadiness = calculateOutreachReadiness(contactMethod);

            // Calculate confidence score
            const confidenceScore = calculateConfidenceScore({
              business,
              contacts: contactInfo,
              hasWebsite: !!contactInfo.websiteUrl,
            });

            // Compute lead score
            const score = computeLeadScoreGoogle({
              business,
              details,
              hasWebsite: !!websiteUrl,
              audit,
              contacts: contactInfo as any,
              websiteUrl,
            });

            // Generate pitch recommendations with structured format
            const pitchBullets = generatePitchBullets({
              business,
              contacts: contactInfo as any,
              websiteAudit: audit,
              contactMethod,
              scanLocation: primarySourceNeighborhood || scan.locationQuery || undefined,
            });

            // Generate outreach message
            const leadCategoryForOutreach = isStrongWebsiteNeed(
              score.breakdown.needScore,
              score.breakdown.needReason
            )
              ? "WEBSITE"
              : "AUTOMATION";
            const outreach = generateOutreachMessage({
              business,
              contacts: contactInfo,
              websiteAudit: audit,
              contactMethod,
              pitchBullets,
              leadCategory: leadCategoryForOutreach,
              sourceNeighborhood: primarySourceNeighborhood,
            });

            await prisma.leadScore.upsert({
              where: { scanId_businessId: { scanId, businessId: business.id } },
              update: {
                score: score.score,
                multiplier: score.multiplier,
                breakdownJson: {
                  ...score.breakdown,
                  contactSnapshot: {
                    email: contactInfo.email || null,
                    instagramUrl: contactInfo.instagramUrl || null,
                    facebookUrl: contactInfo.facebookUrl || null,
                    phone: contactInfo.phone || null,
                    websiteUrl: contactInfo.websiteUrl || null,
                  },
                  sourceContext: normalizedSourceContext,
                  numeric: {
                    needPts: score.breakdown.needScore,
                    contactPts: score.breakdown.reachabilityScore,
                    qualityPts: score.breakdown.businessQualityScore,
                    nichePts: score.breakdown.nicheBonus,
                    penaltiesPts: score.breakdown.penalties,
                    dampening: score.breakdown.dampening,
                    subtotalBeforeMultiplier: score.score,
                  },
                },
                pitchAngle: score.pitchAngle,
                // Pitch bullets are intentionally hidden from current workflow.
                pitchBulletsJson: null,
                contactMethod,
                confidenceScore,
                outreachReadiness,
                outreachMessage: outreach.message,
                outreachSubject: outreach.subject,
                outreachChannel: outreach.channel,
                outreachSegment: outreach.segment,
              },
              create: {
                scanId,
                businessId: business.id,
                score: score.score,
                multiplier: score.multiplier,
                breakdownJson: {
                  ...score.breakdown,
                  contactSnapshot: {
                    email: contactInfo.email || null,
                    instagramUrl: contactInfo.instagramUrl || null,
                    facebookUrl: contactInfo.facebookUrl || null,
                    phone: contactInfo.phone || null,
                    websiteUrl: contactInfo.websiteUrl || null,
                  },
                  sourceContext: normalizedSourceContext,
                  numeric: {
                    needPts: score.breakdown.needScore,
                    contactPts: score.breakdown.reachabilityScore,
                    qualityPts: score.breakdown.businessQualityScore,
                    nichePts: score.breakdown.nicheBonus,
                    penaltiesPts: score.breakdown.penalties,
                    dampening: score.breakdown.dampening,
                    subtotalBeforeMultiplier: score.score,
                  },
                },
                pitchAngle: score.pitchAngle,
                // Pitch bullets are intentionally hidden from current workflow.
                pitchBulletsJson: null,
                contactMethod,
                confidenceScore,
                outreachReadiness,
                outreachMessage: outreach.message,
                outreachSubject: outreach.subject,
                outreachChannel: outreach.channel,
                outreachSegment: outreach.segment,
              },
            });

            processed += 1;
            await updateProgress(scanId, { total, processed });
          } catch (error) {
            console.error(`Failed to process place ${candidate.place_id}:`, error);
          }
        })
      )
    );

    await prisma.scan.update({
      where: { id: scanId },
      data: { status: "done" },
    });
  } catch (error) {
    await prisma.scan.update({
      where: { id: scanId },
      data: { status: "error", error: getErrorMessage(error) },
    });
  }
}

async function upsertBusiness(
  candidate: PlaceCandidate,
  details: any,
  scanLat: number,
  scanLng: number
) {
  const distance = distanceMeters(
    scanLat,
    scanLng,
    candidate.geometry.location.lat,
    candidate.geometry.location.lng
  );

  const types = details?.types || candidate.types || [];
  const classification = classifyBusinessType(types);
  const userRatingsTotal = details?.user_ratings_total || candidate.user_ratings_total || null;
  const lowPriority = isLowPriority({
    primaryType: classification.primaryType,
    types,
    businessName: candidate.name,
    userRatingsTotal,
  });

  return prisma.business.upsert({
    where: { placeId: candidate.place_id },
    update: {
      name: candidate.name,
      lat: candidate.geometry.location.lat,
      lng: candidate.geometry.location.lng,
      typesJson: types,
      addressText: details?.formatted_address || candidate.vicinity || null,
      rating: details?.rating || candidate.rating || null,
      userRatingsTotal: userRatingsTotal,
      businessStatus: details?.business_status || candidate.business_status || null,
      rawJson: { candidate, details },
      distanceM: distance,
      primaryType: classification.primaryType,
      nicheTier: classification.nicheTier,
      nicheMultiplier: classification.nicheMultiplier,
      isLowPriority: lowPriority,
    },
    create: {
      placeId: candidate.place_id,
      name: candidate.name,
      lat: candidate.geometry.location.lat,
      lng: candidate.geometry.location.lng,
      typesJson: types,
      addressText: details?.formatted_address || candidate.vicinity || null,
      rating: details?.rating || candidate.rating || null,
      userRatingsTotal: userRatingsTotal,
      businessStatus: details?.business_status || candidate.business_status || null,
      rawJson: { candidate, details },
      distanceM: distance,
      primaryType: classification.primaryType,
      nicheTier: classification.nicheTier,
      nicheMultiplier: classification.nicheMultiplier,
      isLowPriority: lowPriority,
    },
  });
}

async function updateProgress(
  scanId: string,
  progress: { total: number; processed: number }
) {
  await prisma.scan.update({
    where: { id: scanId },
    data: { progressJson: progress },
  });
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return "Unknown error";
}
