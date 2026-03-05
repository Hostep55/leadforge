"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cleanBusinessName } from "../lib/outreach/generateOutreachMessage";

type LeadScore = {
  id: string;
  score: number;
  breakdownJson?: any;
  contactMethod: string | null;
  pitchBulletsJson: string[] | null;
  outreachMessage: string | null;
  outreachSubject: string | null;
  outreachChannel: string | null;
  business: {
    id: string;
    name: string;
    primaryType: string | null;
    typesJson: string[] | null;
    rating: number | null;
    userRatingsTotal: number | null;
    distanceM: number | null;
    addressText: string | null;
    isLowPriority: boolean;
    nicheTier: string | null;
    contacts: {
      email: string | null;
      phone: string | null;
      websiteUrl: string | null;
      instagramUrl: string | null;
      facebookUrl: string | null;
    } | null;
    websiteAudits: Array<{
      reachable: boolean;
      https: boolean | null;
      hasViewportMeta: boolean | null;
      qualityScore: number | null;
    }>;
  };
};

type ScanData = {
  scan: {
    id: string;
    status: string;
    error: string | null;
    locationQuery: string | null;
    radiusM: number;
    keyword: string | null;
    typesJson: unknown;
    progressJson: unknown;
  };
  leadScores: LeadScore[];
  websiteLeads: LeadScore[];
  automationLeads: LeadScore[];
  duplicateGroups: Array<{
    canonicalId: string;
    duplicateIds: string[];
    reason: string;
  }>;
};

const extractInstagramHandle = (url: string | null | undefined): string => {
  if (!url) return "";
  try {
    const urlObj = new URL(url);
    const path = urlObj.pathname.split("/").filter(Boolean)[0];
    return path ? `@${path}` : "";
  } catch {
    return "";
  }
};

export function ScanResults({ scanId }: { scanId: string }) {
  const [data, setData] = useState<ScanData | null>(null);
  const [loading, setLoading] = useState(true);
  const [rerunning, setRerunning] = useState(false);
  const [showLowPriority, setShowLowPriority] = useState(false);
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'message' | 'subject' | null>(null);
  const [showTextModal, setShowTextModal] = useState(false);
  const [textContent, setTextContent] = useState<string>("");

  const copyToClipboard = async (text: string, leadId: string, type: 'message' | 'subject') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(leadId);
      setCopiedType(type);
      setTimeout(() => {
        setCopiedId(null);
        setCopiedType(null);
      }, 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const copyAllMessages = async () => {
    const header = [
      `Radius: ${scan.radiusM}m`,
      `Areas: ${getNeighborhoodLabel()}`,
      `Niches: ${getKeywordLabel()}`,
    ].join(" | ");

    const messages = visibleLeads.map((lead, idx) => {
      const contacts = lead.business.contacts;
      let contactInfo = '';
      
      if (lead.outreachChannel === 'EMAIL' && contacts?.email) {
        contactInfo = `Email: ${contacts.email}`;
      } else if (lead.outreachChannel === 'INSTAGRAM_DM' && contacts?.instagramUrl) {
        const handle = extractInstagramHandle(contacts.instagramUrl);
        contactInfo = `DM Instagram: ${handle || contacts.instagramUrl}`;
      } else if (lead.outreachChannel === 'FACEBOOK_DM' && contacts?.facebookUrl) {
        contactInfo = `DM Facebook: ${contacts.facebookUrl}`;
      }
      
      return `=== ${idx + 1}. ${cleanBusinessName(lead.business.name)} (${contactInfo}) ===\n${lead.outreachMessage || 'No message generated'}\n`;
    }).join('\n');
    const payload = `=== SEARCH PARAMETERS ===\n${header}\n\n${messages}`;
    
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedId('all');
      setCopiedType('message');
      setTimeout(() => {
        setCopiedId(null);
        setCopiedType(null);
      }, 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const viewAllResults = async () => {
    try {
      const url = showAll ? `/api/scans/${scanId}/text?showAll=true` : `/api/scans/${scanId}/text`;
      const res = await fetch(url);
      const text = await res.text();
      setTextContent(text);
      setShowTextModal(true);
    } catch (err) {
      console.error('Failed to fetch text results:', err);
    }
  };

  const copyAllText = async () => {
    try {
      await navigator.clipboard.writeText(textContent);
      setCopiedId('modal');
      setCopiedType('message');
      setTimeout(() => {
        setCopiedId(null);
        setCopiedType(null);
      }, 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleRerun = async () => {
    if (!data) return;
    setRerunning(true);

    try {
      const config =
        data.scan.typesJson && typeof data.scan.typesJson === "object" && !Array.isArray(data.scan.typesJson)
          ? (data.scan.typesJson as { neighborhoods?: unknown; niches?: unknown; types?: unknown; filters?: unknown })
          : null;
      const neighborhoods = Array.isArray(config?.neighborhoods)
        ? config.neighborhoods.map((value) => String(value).trim()).filter(Boolean)
        : undefined;
      const niches = Array.isArray(config?.niches)
        ? config.niches.map((value) => String(value).trim()).filter(Boolean)
        : undefined;
      const types = Array.isArray(config?.types)
        ? config.types.map((value) => String(value).trim()).filter(Boolean)
        : undefined;
      const filters = config?.filters && typeof config.filters === "object"
        ? config.filters
        : undefined;

      const payload = {
        locationQuery: data.scan.locationQuery || undefined,
        neighborhoods: neighborhoods && neighborhoods.length > 0 ? neighborhoods : undefined,
        radiusM: data.scan.radiusM,
        keyword: data.scan.keyword || undefined,
        niches: niches && niches.length > 0 ? niches : undefined,
        types: types && types.length > 0 ? types : undefined,
        filters,
        strictMontreal: false,
      };

      const response = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();
      if (!response.ok) {
        alert("Error creating scan: " + (result?.error || "Unknown error"));
        setRerunning(false);
        return;
      }

      window.location.href = `/scans/${result.scan.id}`;
    } catch (error) {
      console.error("Error creating scan:", error);
      alert("Error creating scan");
      setRerunning(false);
    }
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;

    const fetchData = async () => {
      try {
        const url = showAll ? `/api/scans/${scanId}?showAll=true` : `/api/scans/${scanId}`;
        const res = await fetch(url);
        const json = await res.json();
        setData(json);
        setLoading(false);

        if (json.scan.status === "done" || json.scan.status === "error") {
          if (interval) clearInterval(interval);
        }
      } catch (error) {
        console.error("Failed to fetch scan:", error);
        setLoading(false);
      }
    };

    fetchData();
    interval = setInterval(fetchData, 2000);

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [scanId, showAll]);

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
        <main className="mx-auto flex w-full max-w-[1800px] flex-col gap-6">
          <header className="space-y-2">
            <Link className="text-sm text-zinc-600" href="/">
              {"<-"} Back to search
            </Link>
            <h1 className="text-2xl font-semibold">Scan results</h1>
          </header>

          <div className="flex flex-col items-center justify-center rounded border bg-white py-16">
            <div className="mb-4 h-8 w-8 animate-spin rounded-full border-4 border-zinc-200 border-t-zinc-900"></div>
            <p className="text-sm text-zinc-600">Loading scan results...</p>
          </div>
        </main>
      </div>
    );
  }

  const { scan, leadScores, websiteLeads = [], automationLeads = [], duplicateGroups = [] } = data;
  const getNeighborhoodLabel = () => {
    if (scan.typesJson && typeof scan.typesJson === "object" && !Array.isArray(scan.typesJson)) {
      const config = scan.typesJson as { neighborhoods?: unknown };
      if (Array.isArray(config.neighborhoods) && config.neighborhoods.length > 0) {
        const neighborhoods = config.neighborhoods
          .map((value) => String(value).trim())
          .filter(Boolean);
        if (neighborhoods.length > 0) {
          return neighborhoods.join(", ");
        }
      }
    }

    return scan.locationQuery || "Custom coordinates";
  };
  const getKeywordLabel = () => {
    if (scan.keyword) {
      return scan.keyword;
    }

    if (scan.typesJson && typeof scan.typesJson === "object" && !Array.isArray(scan.typesJson)) {
      const config = scan.typesJson as { niches?: unknown };
      if (Array.isArray(config.niches) && config.niches.length > 0) {
        const niches = config.niches
          .map((value) => String(value).trim())
          .filter(Boolean);
        if (niches.length > 0) {
          return niches.join(", ");
        }
      }
    }

    return "All ICP categories";
  };
  const isProcessing = scan.status === "running" || scan.status === "queued";
  const progress = scan.progressJson as { total: number; processed: number } | null;
  
  const duplicateIds = new Set(duplicateGroups.flatMap((g) => g.duplicateIds));
  const duplicateMap = new Map<string, { canonicalId: string; reason: string; count: number }>();
  duplicateGroups.forEach((g) => {
    g.duplicateIds.forEach((dupId) => {
      duplicateMap.set(dupId, {
        canonicalId: g.canonicalId,
        reason: g.reason,
        count: g.duplicateIds.length,
      });
    });
    duplicateMap.set(g.canonicalId, {
      canonicalId: g.canonicalId,
      reason: g.reason,
      count: g.duplicateIds.length,
    });
  });
  
  let visibleLeads = leadScores;
  
  if (!showLowPriority) {
    visibleLeads = visibleLeads.filter((lead) => !lead.business.isLowPriority);
  }
  
  if (!showDuplicates) {
    visibleLeads = visibleLeads.filter((lead) => !duplicateIds.has(lead.id));
  }
  
  const showSections = !showAll;
  const displayWebsiteLeads = showSections ? websiteLeads : [];
  const displayAutomationLeads = showSections ? automationLeads : [];
  const displayCombinedLeads = showSections ? [] : visibleLeads;
  const getLeadPrimaryNeighborhood = (lead: LeadScore) => {
    const sourceContext = lead.breakdownJson?.sourceContext;
    if (!sourceContext) return null;
    const neighborhoods = Array.isArray(sourceContext.neighborhoods)
      ? sourceContext.neighborhoods.map((value: unknown) => String(value).trim()).filter(Boolean)
      : [];
    return neighborhoods.length > 0 ? neighborhoods[0] : null;
  };
  const getLeadSourceLabel = (lead: LeadScore) => {
    const sourceContext = lead.breakdownJson?.sourceContext;
    if (!sourceContext) return null;

    const combinations = Array.isArray(sourceContext.combinations)
      ? sourceContext.combinations.map((value: unknown) => String(value).trim()).filter(Boolean)
      : [];
    if (combinations.length > 0) {
      return combinations.join(" ; ");
    }

    const neighborhoods = Array.isArray(sourceContext.neighborhoods)
      ? sourceContext.neighborhoods.map((value: unknown) => String(value).trim()).filter(Boolean)
      : [];
    const niches = Array.isArray(sourceContext.niches)
      ? sourceContext.niches.map((value: unknown) => String(value).trim()).filter(Boolean)
      : [];
    if (neighborhoods.length > 0 || niches.length > 0) {
      return `${neighborhoods.join(", ") || "-"} | ${niches.join(", ") || "-"}`;
    }

    return null;
  };

  const renderLead = (lead: LeadScore, duplicateMap: Map<string, { canonicalId: string; reason: string; count: number }>) => {
    const audit = lead.business.websiteAudits[0];
    const contacts = lead.business.contacts;
    const rating = lead.business.rating;
    const reviewCount = lead.business.userRatingsTotal;
    const primaryType = lead.business.primaryType || "unknown";
    const contactMethod = lead.contactMethod || "UNKNOWN";
    const dupInfo = duplicateMap.get(lead.id);
    const isCanonical = dupInfo && dupInfo.canonicalId === lead.id;
    const primaryNeighborhood = getLeadPrimaryNeighborhood(lead);

    const contactMethodBadge = {
      EMAIL: "bg-green-100 text-green-800",
      DM: "bg-blue-100 text-blue-800",
      CALL: "bg-yellow-100 text-yellow-800",
      UNKNOWN: "bg-gray-100 text-gray-800",
    }[contactMethod];

    return (
      <div
        key={lead.id}
        className="grid grid-cols-12 gap-3 border-b px-4 py-3 text-sm last:border-b-0 min-w-[1800px]"
      >
        <div className="col-span-3">
          <div className="flex items-center gap-2">
            <p className="font-medium">{cleanBusinessName(lead.business.name)}</p>
            {isCanonical && dupInfo && dupInfo.count > 0 && (
              <span className="inline-block rounded bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-800">
                +{dupInfo.count} duplicates
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500">
            {primaryType}
            {lead.business.addressText && (
              <> · {lead.business.addressText.split(",")[0]}</>
            )}
          </p>
          {primaryNeighborhood && (
            <p className="mt-1 text-[11px] text-zinc-500">
              Area: {primaryNeighborhood}
            </p>
          )}
          {getLeadSourceLabel(lead) && (
            <p className="mt-1 text-[11px] text-zinc-500">
              Source: {getLeadSourceLabel(lead)}
            </p>
          )}
        </div>
        <div className="font-semibold">{lead.score}</div>
        <div className="text-xs text-zinc-600">
          {rating ? (
            <>
              * {rating.toFixed(1)}
              <br />
              <span className="text-zinc-400">
                {reviewCount || 0} reviews
              </span>
            </>
          ) : (
            <span className="text-zinc-400">No rating</span>
          )}
        </div>
        <div className="col-span-2">
          <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${contactMethodBadge}`}>
            {contactMethod}
          </span>
          <div className="mt-1 text-xs space-y-0.5">
            {contacts?.email && (
              <div>
                <a 
                  href={`mailto:${contacts.email}`}
                  className="text-blue-600 hover:underline truncate block"
                  title={contacts.email}
                >
                  {contacts.email}
                </a>
              </div>
            )}
            {!contacts?.email && contacts?.instagramUrl && (
              <div>
                <a 
                  href={contacts.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-pink-600 hover:underline flex items-center gap-1"
                >
                  <span>IG</span>
                  <span>{extractInstagramHandle(contacts.instagramUrl)}</span>
                </a>
              </div>
            )}
            {!contacts?.email && contacts?.facebookUrl && (
              <div>
                <a 
                  href={contacts.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 hover:underline"
                >
                  Facebook
                </a>
              </div>
            )}
            {!contacts?.email && !contacts?.instagramUrl && !contacts?.facebookUrl && contacts?.phone && (
              <div className="text-zinc-700">{contacts.phone}</div>
            )}
          </div>
        </div>
        <div className="col-span-2 text-xs">
          {contacts?.websiteUrl ? (
            <>
              <a
                href={contacts.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline truncate block"
              >
                {contacts.websiteUrl.replace(/^https?:\/\/(www\.)?/, '')}
              </a>
              {audit && audit.qualityScore != null && (
                <span className={`mt-1 inline-block px-1.5 py-0.5 rounded ${
                  audit.qualityScore >= 75 ? 'bg-green-100 text-green-800' :
                  audit.qualityScore >= 50 ? 'bg-yellow-100 text-yellow-800' :
                  'bg-red-100 text-red-800'
                }`}>
                  Quality: {audit.qualityScore}/100
                </span>
              )}
            </>
          ) : (
            <span className="text-zinc-400">No website</span>
          )}
        </div>
        <div className="col-span-2">
          {lead.outreachMessage && (
            <div className="space-y-1">
              <button
                onClick={() => copyToClipboard(lead.outreachMessage!, lead.id, 'message')}
                className="w-full rounded bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700"
              >
                {copiedId === lead.id && copiedType === 'message' ? '[OK] Copied!' : 'Copy message'}
              </button>
              {lead.outreachSubject && (
                <button
                  onClick={() => copyToClipboard(lead.outreachSubject!, lead.id, 'subject')}
                  className="w-full rounded border border-zinc-300 px-2 py-1 text-xs text-zinc-700 hover:bg-zinc-50"
                >
                  {copiedId === lead.id && copiedType === 'subject' ? '[OK] Copied!' : 'Copy subject'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900">
      <main className="mx-auto flex w-full max-w-[1800px] flex-col gap-6">
        <header className="space-y-2">
          <Link className="text-sm text-zinc-600" href="/">
            {"<-"} Back to search
          </Link>
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-semibold">Scan results</h1>
            {(scan.status === "done" || scan.status === "error") && (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRerun}
                  disabled={rerunning}
                  className="rounded border border-blue-300 bg-white px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                >
                  {rerunning ? "Running..." : "Rerun"}
                </button>
                {leadScores.length > 0 && (
                  <>
                <button
                  onClick={copyAllMessages}
                  className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                >
                  {copiedId === 'all' ? '[OK] Copied!' : 'Copy all'}
                </button>
                <button
                  onClick={viewAllResults}
                  className="rounded bg-purple-600 px-4 py-2 text-sm font-medium text-white hover:bg-purple-700 transition-colors"
                >
                  View all
                </button>
                <a
                  href={`/api/scans/${scanId}/export`}
                  download
                  className="rounded bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 transition-colors"
                >
                  Download CSV
                </a>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center gap-3 text-sm text-zinc-600">
            <span>
              Status: <span className="font-medium">{scan.status}</span>
            </span>
            <span>·</span>
            <span>Radius {scan.radiusM}m</span>
            <span>·</span>
            <span>Areas: {getNeighborhoodLabel()}</span>
            <span>·</span>
            <span>Niches: {getKeywordLabel()}</span>
            {progress && progress.total > 0 && (
              <>
                <span>·</span>
                <span>
                  {progress.processed}/{progress.total} processed
                </span>
              </>
            )}
          </div>
        </header>

        {scan.error && (
          <div className="rounded border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            Error: {scan.error}
          </div>
        )}

        {scan.status === "done" && (
          <div className="flex items-center gap-4 rounded border bg-white px-4 py-3 text-sm">
            <span className="font-medium text-zinc-700">
              {showSections 
                ? `Showing ${displayWebsiteLeads.length} website + ${displayAutomationLeads.length} automation leads`
                : `Showing ${displayCombinedLeads.length} of ${leadScores.length} results`
              }
            </span>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showAll}
                onChange={(e) => setShowAll(e.target.checked)}
                className="h-4 w-4"
              />
              <span className="text-zinc-600">Show all (including unreachable)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showLowPriority}
                onChange={(e) => setShowLowPriority(e.target.checked)}
                className="h-4 w-4"
              />
              <span className="text-zinc-600">Show low-priority categories</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showDuplicates}
                onChange={(e) => setShowDuplicates(e.target.checked)}
                className="h-4 w-4"
              />
              <span className="text-zinc-600">Show duplicates</span>
            </label>
          </div>
        )}

        {isProcessing && (
          <div className="flex items-center gap-3 rounded border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-200 border-t-blue-800"></div>
            <span>
              {progress && progress.total > 0
                ? `Processing ${progress.processed} of ${progress.total} businesses...`
                : "Searching for businesses..."}
            </span>
          </div>
        )}

        {showSections ? (
          <>
            {displayWebsiteLeads.length > 0 && (
              <section className="rounded border bg-white overflow-auto">
                <div className="bg-blue-50 border-b px-4 py-2">
                  <h2 className="text-sm font-semibold text-blue-900">
                    Website Leads - {displayWebsiteLeads.length} leads
                  </h2>
                  <p className="text-xs text-blue-700">These businesses need a new website or improvements to their current site</p>
                </div>
                <div className="grid grid-cols-12 gap-3 border-b px-4 py-3 text-xs font-semibold uppercase text-zinc-500 min-w-[1800px]">
                  <div className="col-span-3">Business</div>
                  <div>Score</div>
                  <div>Rating</div>
                  <div className="col-span-2">Contact</div>
                  <div className="col-span-3">Website</div>
                  <div className="col-span-2">Outreach Message</div>
                </div>
                {displayWebsiteLeads.map((lead) => renderLead(lead, duplicateMap))}
              </section>
            )}

            {displayAutomationLeads.length > 0 && (
              <section className="rounded border bg-white overflow-auto">
                <div className="bg-purple-50 border-b px-4 py-2">
                  <h2 className="text-sm font-semibold text-purple-900">
                    Automation Leads - {displayAutomationLeads.length} leads
                  </h2>
                  <p className="text-xs text-purple-700">These businesses have a good website but could benefit from chatbots or automation</p>
                </div>
                <div className="grid grid-cols-12 gap-3 border-b px-4 py-3 text-xs font-semibold uppercase text-zinc-500 min-w-[1800px]">
                  <div className="col-span-3">Business</div>
                  <div>Score</div>
                  <div>Rating</div>
                  <div className="col-span-2">Contact</div>
                  <div className="col-span-3">Website</div>
                  <div className="col-span-2">Outreach Message</div>
                </div>
                {displayAutomationLeads.map((lead) => renderLead(lead, duplicateMap))}
              </section>
            )}
          </>
        ) : (
          <section className="rounded border bg-white overflow-auto">
            <div className="grid grid-cols-12 gap-3 border-b px-4 py-3 text-xs font-semibold uppercase text-zinc-500 min-w-[1800px]">
              <div className="col-span-3">Business</div>
              <div>Score</div>
              <div>Rating</div>
              <div className="col-span-2">Contact</div>
              <div className="col-span-3">Website</div>
              <div className="col-span-2">Outreach Message</div>
            </div>
            {displayCombinedLeads.map((lead) => renderLead(lead, duplicateMap))}
          </section>
        )}

        {displayCombinedLeads.length === 0 && displayWebsiteLeads.length === 0 && !isProcessing && scan.status === "done" && (
          <div className="rounded border bg-white px-6 py-12 text-center">
            <p className="text-zinc-600">
              No leads found matching the current filters. Try enabling &quot;Show all&quot; or other options.
            </p>
          </div>
        )}

        {showTextModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
            <div className="w-full max-w-4xl rounded-lg bg-white shadow-xl">
              <div className="flex items-center justify-between border-b px-6 py-4">
                <h2 className="text-lg font-semibold">All Results</h2>
                <div className="flex items-center gap-2">
                  <button
                    onClick={copyAllText}
                    className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    {copiedId === 'modal' ? '[OK] Copied!' : 'Copy all text'}
                  </button>
                  <button
                    onClick={() => setShowTextModal(false)}
                    className="rounded bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-300"
                  >
                    Close
                  </button>
                </div>
              </div>
              <div className="max-h-[70vh] overflow-y-auto p-6">
                <pre className="whitespace-pre-wrap text-sm font-mono text-zinc-800">
                  {textContent}
                </pre>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
