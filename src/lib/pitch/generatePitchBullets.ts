import type { Business } from "@prisma/client";
import { getNicheContext } from "./nicheContexts";
import { extractInstagramHandle, extractFacebookHandle } from "../outreach/generateOutreachMessage";

type PitchInput = {
  business: Business;
  contacts: {
    websiteUrl?: string | null;
    email?: string | null;
    emailType?: "personal" | "domain" | null;
    instagramUrl?: string | null;
    facebookUrl?: string | null;
    phone?: string | null;
  } | null;
  websiteAudit: {
    reachable: boolean;
    https: boolean | null;
    hasViewportMeta: boolean | null;
    slowFlag: boolean | null;
    ttfbMs: number | null;
    pageBytes: number | null;
  } | null;
  contactMethod: "EMAIL" | "DM" | "CALL" | "UNKNOWN";
  scanLocation?: string;
};

type PitchSegment = "NO_WEBSITE" | "FREE_TIER" | "BAD_WEBSITE" | "GOOD_WEBSITE";

const FREE_TIER_PLATFORMS: Record<string, string> = {
  'flow.page': 'Flow Page',
  'netlify.app': 'Netlify',
  'godaddysites.com': 'GoDaddy',
  'square.site': 'Square',
  'wix.com': 'Wix',
  'weebly.com': 'Weebly',
  'getsqr.co': 'SQR',
  'bit.ly': 'Bitly',
  'linktr.ee': 'Linktree',
  'carrd.co': 'Carrd',
  'webflow.io': 'Webflow',
};

export function generatePitchBullets(input: PitchInput): [string, string, string] {
  const { business, contacts, websiteAudit } = input;
  
  const websiteUrl = contacts?.websiteUrl;
  const hasWebsite = !!(websiteUrl && websiteUrl.trim().length > 0);
  
  const segment = determineSegment(hasWebsite, websiteUrl, websiteAudit);
  
  // Get niche context for business
  const primaryType = (business as any).primaryType || "";
  const allTypes = ((business as any).typesJson as string[]) || [];
  const nicheContext = getNicheContext(primaryType, allTypes, business.name);
  
  // Get data for bullets
  const rating = business.rating || 0;
  const reviewCount = business.userRatingsTotal || 0;
  const neighborhood = extractNeighborhood(input.scanLocation || business.addressText || "");
  const nichePlural = nicheContext.introPhrase; // "les salons de barbier", "les cliniques dentaires"
  
  // BULLET 1 — The Problem
  const bullet1 = generateProblemBullet(segment, websiteUrl, websiteAudit);
  
  // BULLET 2 — The Opportunity
  const bullet2 = `${rating.toFixed(1)}★ on Google (${reviewCount} reviews) — ${nichePlural} in ${neighborhood}`;
  
  // BULLET 3 — Contact Method
  const bullet3 = generateContactBullet(contacts);
  
  return [bullet1, bullet2, bullet3];
}

function generateProblemBullet(
  segment: PitchSegment,
  websiteUrl: string | null | undefined,
  audit: any | null
): string {
  switch (segment) {
    case "NO_WEBSITE":
      return "No website — only found on Google Maps";
    
    case "FREE_TIER":
      const platformName = detectPlatform(websiteUrl || "");
      return `Site on ${platformName} — limited, slow, platform ads`;
    
    case "BAD_WEBSITE":
      return generateBadWebsiteBullet(audit);
    
    case "GOOD_WEBSITE":
    default:
      return "Good site — automation potential (bookings, chatbot)";
  }
}

function generateBadWebsiteBullet(audit: any | null): string {
  if (!audit) return "Site has issues";
  
  const issues: string[] = [];
  
  if (!audit.reachable) {
    return "Site shows error — unreachable";
  }
  
  if (!audit.https) {
    issues.push("not secure");
  }
  
  if (!audit.hasViewportMeta) {
    issues.push("not mobile-friendly");
  }
  
  const ttfbMs = audit.ttfbMs || 0;
  if (ttfbMs > 1500) {
    const seconds = (ttfbMs / 1000).toFixed(1);
    issues.push(`very slow (${seconds}s)`);
  }
  
  if (issues.length === 0) {
    return "Site has performance issues";
  }
  
  if (issues.length === 1) {
    return `Site ${issues[0]}`;
  }
  
  // Multiple issues: combine top 2
  return `Site ${issues[0]} + ${issues[1]}`;
}

function generateContactBullet(contacts: {
  email?: string | null;
  emailType?: "personal" | "domain" | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  phone?: string | null;
} | null): string {
  if (!contacts) return "No contact found";
  
  const hasInstagram = !!(contacts.instagramUrl);
  const hasFacebook = !!(contacts.facebookUrl);
  
  if (contacts.email) {
    let contactStr = "";
    
    if (contacts.emailType === "personal") {
      contactStr = `Personal email: ${contacts.email}`;
    } else {
      contactStr = `Email: ${contacts.email}`;
    }
    
    // Add multi-channel indicator
    if (hasInstagram) {
      const handle = extractInstagramHandle(contacts.instagramUrl);
      contactStr += ` (+IG ${handle})`;
    } else if (hasFacebook) {
      contactStr += " (+FB)";
    }
    
    return contactStr;
  }
  
  if (hasInstagram) {
    const handle = extractInstagramHandle(contacts.instagramUrl);
    if (hasFacebook) {
      return `Instagram: ${handle} (+FB)`;
    }
    return `Instagram: ${handle}`;
  }
  
  if (hasFacebook) {
    const fbHandle = extractFacebookHandle(contacts.facebookUrl);
    return `Facebook: ${fbHandle || contacts.facebookUrl}`;
  }
  
  if (contacts.phone) {
    return `Phone only: ${contacts.phone}`;
  }
  
  return "No contact found";
}

function extractNeighborhood(address: string): string {
  const neighborhoods = [
    'Plateau', 'Plateau Mont-Royal', 'Rosemont', 'Westmount', 'Mile End', 'Outremont',
    'Verdun', 'Villeray', 'Centre-ville', 'Downtown', 'Griffintown',
    'Hochelaga', 'Saint-Henri', 'Petite-Italie', 'Little Italy', 'Côte-des-Neiges',
    'NDG', 'Notre-Dame-de-Grâce', 'Ahuntsic', 'Cartierville', 'Saint-Laurent',
    'Lachine', 'LaSalle', 'Verdun', 'Pointe-Saint-Charles'
  ];
  
  const addressLower = address.toLowerCase();
  
  for (const hood of neighborhoods) {
    if (addressLower.includes(hood.toLowerCase())) {
      return hood;
    }
  }
  
  // Check for "Montreal" variants
  if (addressLower.includes('montreal') || addressLower.includes('montréal')) {
    return 'Montréal';
  }
  
  return 'Montréal';
}

function determineSegment(
  hasWebsite: boolean,
  websiteUrl: string | null | undefined,
  audit: any | null
): PitchSegment {
  if (!hasWebsite) {
    return "NO_WEBSITE";
  }
  
  if (websiteUrl && isFreeTierPlatform(websiteUrl)) {
    return "FREE_TIER";
  }
  
  if (audit) {
    if (!audit.reachable) {
      return "BAD_WEBSITE";
    }
    
    if (!audit.https || !audit.hasViewportMeta || audit.slowFlag) {
      return "BAD_WEBSITE";
    }
  }
  
  return "GOOD_WEBSITE";
}

function isFreeTierPlatform(url: string): boolean {
  const lower = url.toLowerCase();
  return Object.keys(FREE_TIER_PLATFORMS).some(platform => lower.includes(platform));
}

function detectPlatform(url: string): string {
  const lower = url.toLowerCase();
  for (const [platform, name] of Object.entries(FREE_TIER_PLATFORMS)) {
    if (lower.includes(platform)) {
      return name;
    }
  }
  return "current";
}
