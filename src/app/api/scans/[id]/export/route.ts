import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getContactMethod } from "@/lib/contacts/getContactMethod";
import { calculateOutreachReadiness } from "@/lib/contacts/contactMethod";
import { findDuplicates } from "@/lib/dedupe/findDuplicates";

type Params = {
  params: Promise<{ id: string }>;
};

const MAX_RESULTS = 10;
const MAX_TARGET_REVIEW_COUNT = 500;
const TARGET_NICHE_TIERS = new Set(["S_PLUS", "S", "A", "B", "C"]);

type ScanFilters = {
  requireTextOutreach: boolean;
  requireStrongWebsiteNeed: boolean;
  applyIcpFilter: boolean;
  enableAutomationLeads: boolean;
  minWebsiteLeadScore: number;
};

function getScanFilters(scan: any): ScanFilters {
  const config =
    scan?.typesJson && typeof scan.typesJson === "object" && !Array.isArray(scan.typesJson)
      ? (scan.typesJson as any)
      : null;
  const filters = config?.filters && typeof config.filters === "object" ? config.filters : {};
  return {
    requireTextOutreach: filters.requireTextOutreach ?? true,
    // Core rules are always enabled.
    requireStrongWebsiteNeed: true,
    applyIcpFilter: true,
    enableAutomationLeads: filters.enableAutomationLeads ?? false,
    minWebsiteLeadScore: typeof filters.minWebsiteLeadScore === "number" ? filters.minWebsiteLeadScore : 40,
  };
}

function isTargetIcpLead(lead: any): boolean {
  const reviewCount = lead.business?.userRatingsTotal || 0;
  const tier = String(lead.business?.nicheTier || "DEFAULT").toUpperCase();
  return reviewCount <= MAX_TARGET_REVIEW_COUNT && TARGET_NICHE_TIERS.has(tier);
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

function isStrongWebsiteNeedLead(lead: any): boolean {
  const breakdown = lead.breakdownJson as any;
  const needScore = breakdown?.needScore || 0;
  const needReason = String(breakdown?.needReason || "");
  const issueCount = estimateNeedIssueCount(needReason);

  const directWebsiteNeed =
    needReason.includes("No website found anywhere") ||
    needReason.includes("Third-party platform page") ||
    needReason.includes("Free-tier/builder site") ||
    needReason.includes("Website unreachable");

  return directWebsiteNeed || (needScore >= 25 && issueCount >= 2);
}

export async function GET(request: Request, { params }: Params) {
  const { id } = await params;
  
  const { searchParams } = new URL(request.url);
  const showAll = searchParams.get("showAll") === "true";
  
  const scan = await prisma.scan.findUnique({
    where: { id },
  });

  if (!scan) {
    return NextResponse.json({ error: "Scan not found." }, { status: 404 });
  }
  const scanFilters = getScanFilters(scan);

  const leadScores = await prisma.leadScore.findMany({
    where: { scanId: id },
    include: {
      business: {
        include: {
          contacts: true,
          websiteAudits: { orderBy: { checkedAt: "desc" }, take: 1 },
        },
      },
    },
    orderBy: { score: "desc" },
  });

  const leadScoresWithContact = leadScores.map((ls: any) => ({
    ...ls,
    business: {
      ...ls.business,
      contacts: (ls.breakdownJson as any)?.contactSnapshot || ls.business.contacts,
    },
    contactMethod: getContactMethod((ls.breakdownJson as any)?.contactSnapshot || ls.business.contacts),
    outreachReadiness: calculateOutreachReadiness(
      getContactMethod((ls.breakdownJson as any)?.contactSnapshot || ls.business.contacts)
    ),
  }));

  const scanResults = leadScoresWithContact.map((ls) => ({
    id: ls.id,
    business: {
      id: ls.business.id,
      name: ls.business.name,
      addressText: ls.business.addressText,
      lat: ls.business.lat,
      lng: ls.business.lng,
      userRatingsTotal: ls.business.userRatingsTotal,
    },
    contacts: ls.business.contacts
      ? {
          phone: ls.business.contacts.phone,
          websiteUrl: ls.business.contacts.websiteUrl,
        }
      : null,
    leadScore: {
      score: ls.score,
      confidenceScore: ls.confidenceScore,
    },
  }));

  const duplicateGroups = findDuplicates(scanResults);
  
  // Create a map of leadScore.id -> business.id for duplicate filtering
  const leadScoreIdToBusinessId = new Map<string, string>();
  leadScoresWithContact.forEach((lead: any) => {
    leadScoreIdToBusinessId.set(lead.id, lead.business.id);
  });
  
  const duplicateBusinessIds = new Set<string>();
  duplicateGroups.forEach((group) => {
    group.duplicateIds.forEach((leadScoreId) => {
      const businessId = leadScoreIdToBusinessId.get(leadScoreId);
      if (businessId) {
        duplicateBusinessIds.add(businessId);
      }
    });
  });

  let leadsToExport = leadScoresWithContact;
  
  if (!showAll) {
    const baseEligibleLeads = leadScoresWithContact.filter((lead: any) => {
      if (scanFilters.requireTextOutreach && lead.outreachReadiness < 2) return false;
      if (lead.business.isLowPriority === true) return false;
      
      if (duplicateBusinessIds.has(lead.business.id)) return false;
      
      return true;
    });

    if (scanFilters.applyIcpFilter) {
      const strictIcpLeads = baseEligibleLeads.filter((lead: any) => isTargetIcpLead(lead));
      if (strictIcpLeads.length > 0) {
        leadsToExport = strictIcpLeads;
      } else {
        leadsToExport = baseEligibleLeads.filter((lead: any) => {
          const reviewCount = lead.business?.userRatingsTotal || 0;
          return reviewCount <= MAX_TARGET_REVIEW_COUNT;
        });
      }
    } else {
      leadsToExport = baseEligibleLeads;
    }

    if (!scanFilters.enableAutomationLeads && scanFilters.requireStrongWebsiteNeed) {
      leadsToExport = leadsToExport.filter((lead: any) => isStrongWebsiteNeedLead(lead));
    }

    leadsToExport = leadsToExport.filter((lead: any) => lead.score >= scanFilters.minWebsiteLeadScore);
    
    leadsToExport = leadsToExport.slice(0, MAX_RESULTS);
  }

  const csvValue = (val: any): string => {
    if (val === null || val === undefined) return "";
    const str = String(val);
    if (str.includes(",") || str.includes("\n") || str.includes('"')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    "Name",
    "PlaceId",
    "Address",
    "DistanceM",
    "PrimaryType",
    "AllTypes",
    "IsLowPriority",
    "ContactMethod",
    "Phone",
    "Email",
    "InstagramUrl",
    "FacebookUrl",
    "WebsiteUrl",
    "Rating",
    "UserRatingsTotal",
    "BusinessStatus",
    "LeadScore",
    "ConfidenceScore",
    "OutreachReadiness",
    "NicheTier",
    "NicheMultiplier",
    "SourceNeighborhoods",
    "SourceNiches",
    "SourceCombinations",
    "NeedPts",
    "ContactPts",
    "QualityPts",
    "NichePts",
    "PenaltiesPts",
    "Dampening",
    "FinalScore",
    "Reachable",
    "Https",
    "HasViewportMeta",
    "SlowFlag",
    "TtfbMs",
    "PageBytes",
    "QualityScore",
    "AuditNotes",
    "Pitch1",
    "Pitch2",
    "Pitch3",
    "IsDuplicate",
    "CanonicalBusinessId",
    "DuplicateGroupSize",
    "DuplicateReason",
  ];

  const rows = leadsToExport.map((ls) => {
    const business = ls.business;
    const contacts = business.contacts;
    const audit = business.websiteAudits[0];
    const pitchBullets = (ls.pitchBulletsJson as string[]) || [];
    
    const allTypes = ((business.typesJson as string[]) || []).join(", ");
    
    const breakdownData = ls.breakdownJson as any;
    const breakdown = breakdownData?.numeric || {
      needPts: 0,
      contactPts: 0,
      qualityPts: 0,
      nichePts: 0,
      penaltiesPts: 0,
      dampening: 1.0,
      subtotalBeforeMultiplier: 0,
    };
    const sourceContext = breakdownData?.sourceContext || {};
    const sourceNeighborhoods = Array.isArray(sourceContext.neighborhoods)
      ? sourceContext.neighborhoods.map((value: any) => String(value).trim()).filter(Boolean).join("; ")
      : "";
    const sourceNiches = Array.isArray(sourceContext.niches)
      ? sourceContext.niches.map((value: any) => String(value).trim()).filter(Boolean).join("; ")
      : "";
    const sourceCombinations = Array.isArray(sourceContext.combinations)
      ? sourceContext.combinations.map((value: any) => String(value).trim()).filter(Boolean).join("; ")
      : "";
    
    const dupGroup = duplicateGroups.find((g) => g.canonicalId === ls.id);
    const isDuplicate = duplicateBusinessIds.has(business.id);
    const canonicalBusinessId = isDuplicate 
      ? duplicateGroups.find(g => g.duplicateIds.includes(ls.id))?.canonicalId || business.id
      : business.id;
    const duplicateGroupSize = dupGroup ? dupGroup.duplicateIds.length : 0;
    const duplicateReason = isDuplicate
      ? duplicateGroups.find(g => g.duplicateIds.includes(ls.id))?.reason || ""
      : (dupGroup ? dupGroup.reason : "");

    return [
      csvValue(business.name),
      csvValue((business as any).placeId || business.id),
      csvValue(business.addressText),
      csvValue(business.distanceM),
      csvValue((business as any).primaryType || "unknown"),
      csvValue(allTypes),
      csvValue((business as any).isLowPriority || false),
      csvValue(ls.contactMethod),
      csvValue(contacts?.phone),
      csvValue(contacts?.email),
      csvValue(contacts?.instagramUrl),
      csvValue(contacts?.facebookUrl),
      csvValue(contacts?.websiteUrl),
      csvValue(business.rating),
      csvValue(business.userRatingsTotal || 0),
      csvValue(business.businessStatus || "OPERATIONAL"),
      csvValue(ls.score),
      csvValue((ls as any).confidenceScore || 0),
      csvValue((ls as any).outreachReadiness || 0),
      csvValue((business as any).nicheTier || "DEFAULT"),
      csvValue((business as any).nicheMultiplier || 1.0),
      csvValue(sourceNeighborhoods),
      csvValue(sourceNiches),
      csvValue(sourceCombinations),
      csvValue(breakdown.needPts ?? breakdown.noWebsitePts ?? 0),
      csvValue(breakdown.contactPts || 0),
      csvValue(breakdown.qualityPts ?? breakdown.ratingPts ?? 0),
      csvValue(breakdown.nichePts ?? breakdown.reviewsPts ?? 0),
      csvValue(breakdown.penaltiesPts || 0),
      csvValue(breakdown.dampening != null ? breakdown.dampening.toFixed(2) : "1.00"),
      csvValue(breakdown.subtotalBeforeMultiplier || 0),
      csvValue(audit ? audit.reachable : ""),
      csvValue(audit ? audit.https : ""),
      csvValue(audit ? audit.hasViewportMeta : ""),
      csvValue(audit ? (audit as any).slowFlag : ""),
      csvValue(audit ? (audit as any).ttfbMs : ""),
      csvValue(audit ? (audit as any).pageBytes : ""),
      csvValue(audit ? (audit as any).qualityScore : ""),
      csvValue(audit && (audit as any).notesJson 
        ? ((audit as any).notesJson as string[]).join("; ") 
        : ""),
      csvValue(pitchBullets[0]),
      csvValue(pitchBullets[1]),
      csvValue(pitchBullets[2]),
      csvValue(isDuplicate),
      csvValue(canonicalBusinessId),
      csvValue(duplicateGroupSize),
      csvValue(duplicateReason),
    ];
  });

  const csv = '\uFEFF' + [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");

  const locationPart = scan.locationQuery
    ? scan.locationQuery.replace(/[^a-zA-Z0-9]/g, "_")
    : `${scan.lat.toFixed(4)}_${scan.lng.toFixed(4)}`;
  
  const radiusPart = `${scan.radiusM}m`;
  
  const keywordPart = scan.keyword 
    ? `_${scan.keyword.replace(/[^a-zA-Z0-9]/g, "_")}`
    : "";
  
  const typesPart = scan.typesJson && Array.isArray(scan.typesJson) && scan.typesJson.length > 0
    ? `_${(scan.typesJson as string[]).join("_").replace(/[^a-zA-Z0-9]/g, "_")}`
    : "";
  
  const datePart = new Date().toISOString().split("T")[0];
  
  const filename = `LeadForge_${locationPart}_${radiusPart}${keywordPart}${typesPart}_${datePart}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
