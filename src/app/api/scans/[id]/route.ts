import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { findDuplicates, selectCanonical } from "@/lib/dedupe/findDuplicates";
import { getContactMethod } from "@/lib/contacts/getContactMethod";
import { calculateOutreachReadiness } from "@/lib/contacts/contactMethod";

type Params = {
  params: Promise<{ id: string }>;
};

const MIN_WEBSITE_LEAD_SCORE = 40;
const MIN_AUTOMATION_LEAD_SCORE = 15;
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
  
  const url = new URL(request.url);
  const showAll = url.searchParams.get('showAll') === 'true';
  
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
          prospect: true,
        },
      },
    },
    orderBy: { score: "desc" },
  });

  const leadScoresWithContact = leadScores.map((lead: any) => ({
    ...lead,
    business: {
      ...lead.business,
      contacts: (lead.breakdownJson as any)?.contactSnapshot || lead.business.contacts,
    },
    contactMethod: getContactMethod((lead.breakdownJson as any)?.contactSnapshot || lead.business.contacts),
    outreachReadiness: calculateOutreachReadiness(
      getContactMethod((lead.breakdownJson as any)?.contactSnapshot || lead.business.contacts)
    ),
  }));

  const scanResults = leadScoresWithContact.map((ls: any) => ({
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

  let filteredLeads = leadScoresWithContact;
  let websiteLeads: any[] = [];
  let automationLeads: any[] = [];
  let filteredOutByScoreCount = 0;
  
  if (!showAll) {
    // Apply base filters to all leads
    const baseEligibleLeads = leadScoresWithContact.filter((lead: any) => {
      if (scanFilters.requireTextOutreach && lead.outreachReadiness < 2) return false;
      if (lead.business.isLowPriority === true) return false;
      if (duplicateBusinessIds.has(lead.business.id)) return false;
      return true;
    });

    if (scanFilters.applyIcpFilter) {
      // Strict ICP first, with fallback so scans don't return empty in some areas.
      const strictIcpLeads = baseEligibleLeads.filter((lead: any) => isTargetIcpLead(lead));
      if (strictIcpLeads.length > 0) {
        filteredLeads = strictIcpLeads;
      } else {
        filteredLeads = baseEligibleLeads.filter((lead: any) => {
          const reviewCount = lead.business?.userRatingsTotal || 0;
          return reviewCount <= MAX_TARGET_REVIEW_COUNT;
        });
      }
    } else {
      filteredLeads = baseEligibleLeads;
    }
    
    // Separate into two sections based on needScore from breakdown.
    // Website Leads: only businesses with strong website need signals.
    // Examples:
    //   - No website
    //   - Third-party platform as website (booksy/fresha/etc.)
    //   - Free-tier/builder platform
    //   - Unreachable website
    //   - Multiple technical issues (needScore >= 25 with >=2 issues)
    const websiteLeadsCandidates = filteredLeads.filter((lead: any) => {
      if (scanFilters.requireStrongWebsiteNeed) {
        return isStrongWebsiteNeedLead(lead);
      }
      const breakdown = lead.breakdownJson as any;
      return (breakdown?.needScore || 0) >= 15;
    });
    
    const automationLeadsCandidates = scanFilters.enableAutomationLeads
      ? filteredLeads.filter((lead: any) => {
          const breakdown = lead.breakdownJson as any;
          const needScore = breakdown?.needScore || 0;
          const reachabilityScore = breakdown?.reachabilityScore || 0;
          // Automation leads: have relatively good site and good contact channel.
          if (isStrongWebsiteNeedLead(lead)) return false;
          return needScore < 30 && reachabilityScore >= 22;
        })
      : [];
    
    // Apply category-specific minimum score thresholds
    const beforeFilterCount = websiteLeadsCandidates.length + automationLeadsCandidates.length;
    
    websiteLeads = websiteLeadsCandidates
      .filter((lead: any) => lead.score >= scanFilters.minWebsiteLeadScore);
    
    automationLeads = scanFilters.enableAutomationLeads
      ? automationLeadsCandidates.filter((lead: any) => lead.score >= MIN_AUTOMATION_LEAD_SCORE)
      : [];
    
    const afterFilterCount = websiteLeads.length + automationLeads.length;
    filteredOutByScoreCount = beforeFilterCount - afterFilterCount;
    
    // For showAll=false, focus only on website leads while automation is disabled.
    filteredLeads = scanFilters.enableAutomationLeads
      ? [...websiteLeads, ...automationLeads]
      : [...websiteLeads];
  }

  return NextResponse.json({ 
    scan, 
    leadScores: filteredLeads,
    websiteLeads: showAll ? [] : websiteLeads,
    automationLeads: showAll ? [] : automationLeads,
    duplicateGroups,
    totalResults: leadScoresWithContact.length,
    filteredResults: filteredLeads.length,
    filteredOutByScoreCount: showAll ? 0 : filteredOutByScoreCount,
    minWebsiteLeadScore: scanFilters.minWebsiteLeadScore,
    minAutomationLeadScore: MIN_AUTOMATION_LEAD_SCORE,
    automationEnabled: scanFilters.enableAutomationLeads,
    appliedFilters: scanFilters,
  });
}
