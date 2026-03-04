import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getContactMethod } from "@/lib/contacts/getContactMethod";
import { calculateOutreachReadiness } from "@/lib/contacts/contactMethod";
import { findDuplicates } from "@/lib/dedupe/findDuplicates";
import { extractInstagramHandle, extractFacebookHandle } from "@/lib/outreach/generateOutreachMessage";

type Params = {
  params: Promise<{ id: string }>;
};

const MAX_WEBSITE_LEADS = 8;
const MAX_AUTOMATION_LEADS = 4;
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
  let websiteLeads: any[] = [];
  let automationLeads: any[] = [];
  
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
    
    // Separate into two sections based on needScore.
    // Website Leads: only businesses with strong website need signals.
    const websiteLeadsCandidates = leadsToExport.filter((lead: any) => {
      if (scanFilters.requireStrongWebsiteNeed) {
        return isStrongWebsiteNeedLead(lead);
      }
      const breakdown = lead.breakdownJson as any;
      return (breakdown?.needScore || 0) >= 15;
    });
    
    const automationLeadsCandidates = scanFilters.enableAutomationLeads
      ? leadsToExport.filter((lead: any) => {
          const breakdown = lead.breakdownJson as any;
          const needScore = breakdown?.needScore || 0;
          const reachabilityScore = breakdown?.reachabilityScore || 0;
          // Automation leads: have relatively good site and good contact channel.
          if (isStrongWebsiteNeedLead(lead)) return false;
          return needScore < 30 && reachabilityScore >= 22;
        })
      : [];
    
    // Apply category-specific minimum score thresholds
    websiteLeads = websiteLeadsCandidates
      .filter((lead: any) => lead.score >= scanFilters.minWebsiteLeadScore)
      .slice(0, MAX_WEBSITE_LEADS);
    
    automationLeads = scanFilters.enableAutomationLeads
      ? automationLeadsCandidates
          .filter((lead: any) => lead.score >= MIN_AUTOMATION_LEAD_SCORE)
          .slice(0, MAX_AUTOMATION_LEADS)
      : [];
  }

  // Generate text format
  const lines: string[] = [];
  
  lines.push("=".repeat(80));
  lines.push(`LEADFORGE SCAN RESULTS`);
  lines.push(`Scan ID: ${scan.id}`);
  lines.push(`Location: ${scan.locationQuery || `${scan.lat}, ${scan.lng}`}`);
  const scanConfig = scan.typesJson && typeof scan.typesJson === "object" && !Array.isArray(scan.typesJson)
    ? (scan.typesJson as any)
    : null;
  const scanNeighborhoods = Array.isArray(scanConfig?.neighborhoods)
    ? scanConfig.neighborhoods.map((v: any) => String(v).trim()).filter(Boolean)
    : [];
  const scanNiches = Array.isArray(scanConfig?.niches)
    ? scanConfig.niches.map((v: any) => String(v).trim()).filter(Boolean)
    : [];
  if (scanNeighborhoods.length > 0) {
    lines.push(`Areas: ${scanNeighborhoods.join(", ")}`);
  }
  lines.push(`Radius: ${scan.radiusM}m`);
  lines.push(`Keyword: ${scan.keyword || (scanNiches.length > 0 ? scanNiches.join(", ") : "All categories")}`);
  if (!showAll) {
    lines.push(`Website Leads: ${websiteLeads.length} | Automation Leads: ${automationLeads.length}`);
  } else {
    lines.push(`Total Results: ${leadsToExport.length}`);
  }
  lines.push("=".repeat(80));
  lines.push("");

  // Helper function to render a lead
  const renderLead = (lead: any, displayNumber: number) => {
    const business = lead.business;
    const contacts = business.contacts;
    const audit = business.websiteAudits[0];
    const breakdownData = lead.breakdownJson as any;
    
    lines.push(`${displayNumber}. ${business.name}`);
    lines.push(`   Score: ${lead.score} | Contact Method: ${lead.contactMethod} | Outreach Readiness: ${lead.outreachReadiness}`);
    
    // Breakdown scores
    if (breakdownData) {
      const need = breakdownData.needScore || 0;
      const reach = breakdownData.reachabilityScore || 0;
      const quality = breakdownData.businessQualityScore || 0;
      const niche = breakdownData.nicheBonus || 0;
      const penalties = breakdownData.penalties || 0;
      lines.push(`   Need: ${need} | Reachability: ${reach} | Quality: ${quality} | Niche: ${niche} | Penalties: ${penalties}`);
    }
    
    lines.push(`   Type: ${business.primaryType || "unknown"}`);
    if (business.typesJson && Array.isArray(business.typesJson) && business.typesJson.length > 0) {
      const allTypes = business.typesJson.join(", ");
      lines.push(`   All Types: ${allTypes}`);
    }
    if (business.nicheTier) {
      lines.push(`   Niche Tier: ${business.nicheTier} (Multiplier: ${business.nicheMultiplier || 1.0})`);
    }
    const sourceContext = breakdownData?.sourceContext;
    if (sourceContext) {
      const sourceCombinations = Array.isArray(sourceContext.combinations)
        ? sourceContext.combinations.map((v: any) => String(v).trim()).filter(Boolean)
        : [];
      const sourceNeighborhoods = Array.isArray(sourceContext.neighborhoods)
        ? sourceContext.neighborhoods.map((v: any) => String(v).trim()).filter(Boolean)
        : [];
      const sourceNiches = Array.isArray(sourceContext.niches)
        ? sourceContext.niches.map((v: any) => String(v).trim()).filter(Boolean)
        : [];

      if (sourceCombinations.length > 0) {
        lines.push(`   Source Match: ${sourceCombinations.join(" ; ")}`);
      } else if (sourceNeighborhoods.length > 0 || sourceNiches.length > 0) {
        lines.push(`   Source Match: ${sourceNeighborhoods.join(", ") || "-"} | ${sourceNiches.join(", ") || "-"}`);
      }
    }
    
    if (business.addressText) {
      lines.push(`   Address: ${business.addressText}`);
    }
    
    if (business.rating) {
      lines.push(`   Rating: ${business.rating.toFixed(1)}★ (${business.userRatingsTotal || 0} reviews)`);
    }
    
    lines.push(`   Business Status: ${business.businessStatus || "OPERATIONAL"}`);
    
    // Scoring Breakdown
    if (breakdownData?.numeric) {
      const breakdown = breakdownData.numeric;
      lines.push(``);
      lines.push(`   Scoring Breakdown:`);
      lines.push(`     Need Points: ${breakdown.needPts ?? breakdown.noWebsitePts ?? 0}`);
      lines.push(`     Contact Points: ${breakdown.contactPts || 0}`);
      lines.push(`     Quality Points: ${breakdown.qualityPts ?? breakdown.ratingPts ?? 0}`);
      lines.push(`     Niche Points: ${breakdown.nichePts ?? breakdown.reviewsPts ?? 0}`);
      lines.push(`     Penalties: ${breakdown.penaltiesPts || 0}`);
      lines.push(`     Dampening: ${breakdown.dampening != null ? breakdown.dampening.toFixed(2) : 'N/A'}`);
      lines.push(`     Final Score: ${breakdown.subtotalBeforeMultiplier || 0}`);
    }
    
    // Website Audit Info
    if (audit) {
      lines.push(``);
      lines.push(`   Website Audit:`);
      lines.push(`     Reachable: ${audit.reachable ? "Yes" : "No"}`);
      lines.push(`     HTTPS: ${audit.https ? "Yes" : "No"}`);
      lines.push(`     Has Viewport Meta: ${audit.hasViewportMeta ? "Yes" : "No"}`);
      lines.push(`     Slow Flag: ${audit.slowFlag ? "Yes" : "No"}`);
      if (audit.ttfbMs) {
        lines.push(`     TTFB: ${audit.ttfbMs}ms`);
      }
      if (audit.pageBytes) {
        const pageMB = (audit.pageBytes / 1000000).toFixed(2);
        lines.push(`     Page Size: ${pageMB} MB`);
      }
      if (audit.qualityScore != null) {
        lines.push(`     Quality Score: ${audit.qualityScore}/100`);
      }
    }
    
    lines.push(``);
    lines.push(`   Contact Info:`);
    if (contacts?.email) {
      lines.push(`     Email: ${contacts.email}`);
    }
    if (contacts?.instagramUrl) {
      const handle = extractInstagramHandle(contacts.instagramUrl);
      lines.push(`     Instagram: ${handle || contacts.instagramUrl}`);
    }
    if (contacts?.facebookUrl) {
      const handle = extractFacebookHandle(contacts.facebookUrl);
      lines.push(`     Facebook: ${handle || contacts.facebookUrl}`);
    }
    if (contacts?.phone) {
      lines.push(`     Phone: ${contacts.phone}`);
    }
    if (contacts?.websiteUrl) {
      lines.push(`     Website: ${contacts.websiteUrl}`);
    }
    
    if (lead.outreachMessage) {
      lines.push(``);
      lines.push(`   Outreach Message (${lead.outreachChannel}):`);
      if (lead.outreachSubject) {
        lines.push(`   Subject: ${lead.outreachSubject}`);
        lines.push(``);
      }
      const messageLines = lead.outreachMessage.split('\n');
      messageLines.forEach((line: string) => {
        lines.push(`   ${line}`);
      });
    }
    
    lines.push("");
    lines.push("-".repeat(80));
    lines.push("");
  };

  if (!showAll) {
    // Render website leads section
    if (websiteLeads.length > 0) {
      lines.push("");
      lines.push("################################################################################");
      lines.push("###  WEBSITE LEADS (Need new/better website)");
      lines.push("################################################################################");
      lines.push("");
      websiteLeads.forEach((lead, idx) => renderLead(lead, idx + 1));
    }
    
    // Render automation leads section
    if (scanFilters.enableAutomationLeads && automationLeads.length > 0) {
      lines.push("");
      lines.push("################################################################################");
      lines.push("###  AUTOMATION LEADS (Good website, need automation)");
      lines.push("################################################################################");
      lines.push("");
      automationLeads.forEach((lead, idx) => renderLead(lead, idx + 1));
    }
  } else {
    // Render all leads without sections
    leadsToExport.forEach((lead, idx) => renderLead(lead, idx + 1));
  }

  const text = lines.join("\n");

  return new NextResponse(text, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
