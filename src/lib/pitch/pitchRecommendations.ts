import type { Business, WebsiteAudit } from "@prisma/client";

type PitchInput = {
  business: Business;
  contacts: {
    websiteUrl?: string | null;
    phone?: string | null;
    email?: string | null;
    instagramUrl?: string | null;
    facebookUrl?: string | null;
  } | null;
  websiteAudit: WebsiteAudit | null;
  contactMethod: "EMAIL" | "DM" | "CALL" | "UNKNOWN";
};

/**
 * Generates 3 pitch bullets following Pain-Outcome-Offer structure
 * Always exactly 3 bullets, max 110 chars each
 */
export function generatePitchRecommendations(input: PitchInput): [string, string, string] {
  const { business, contacts, websiteAudit, contactMethod } = input;
  
  const hasWebsite = !!contacts?.websiteUrl;
  const rating = business.rating || 0;
  const reviewCount = business.userRatingsTotal || 0;
  const primaryType = (business as any).primaryType || "unknown";
  const nicheTier = (business as any).nicheTier || "DEFAULT";

  // Determine niche category
  const isHealth = primaryType.includes("doctor") || primaryType.includes("dentist") || 
                   primaryType.includes("medical") || primaryType.includes("physiotherapist") ||
                   primaryType.includes("chiropractor");
  
  const isHomeService = primaryType.includes("plumber") || primaryType.includes("electrician") ||
                        primaryType.includes("hvac") || primaryType.includes("locksmith") ||
                        primaryType.includes("roofing") || primaryType.includes("pest_control");
  
  const isBeauty = primaryType.includes("beauty") || primaryType.includes("spa") ||
                   primaryType.includes("barber") || primaryType.includes("salon");
  
  const isProfessional = primaryType.includes("lawyer") || primaryType.includes("accounting") ||
                         primaryType.includes("real_estate");

  let painBullet = "";
  let outcomeBullet = "";
  let offerBullet = "";

  // === PAIN BULLET (Bullet 1) ===
  if (!hasWebsite) {
    painBullet = "You're invisible online - 70% of customers check websites before calling or visiting.";
  } else if (websiteAudit && !websiteAudit.reachable) {
    painBullet = "Your website is down—potential customers see errors instead of your business.";
  } else if (websiteAudit) {
    const qualityScore = (websiteAudit as any).qualityScore || 100;
    if (!websiteAudit.https && !websiteAudit.hasViewportMeta) {
      painBullet = "No HTTPS + not mobile-friendly - you're losing 60%+ of mobile visitors instantly.";
    } else if (!websiteAudit.hasViewportMeta) {
      painBullet = "Your site isn't mobile-optimized - 60% of visitors leave within 3 seconds on phones.";
    } else if (!websiteAudit.https) {
      painBullet = "No HTTPS security - browsers warn visitors your site is 'Not Secure' before they enter.";
    } else if (websiteAudit.slowFlag) {
      painBullet = "Slow load time kills conversions - every extra second costs 7% of potential customers.";
    } else if (qualityScore < 60) {
      painBullet = "Outdated website design signals 'out of business' - modern customers expect better.";
    } else {
      painBullet = "You have a site but no clear next step - visitors don't know how to contact or book.";
    }
  }

  // === OUTCOME BULLET (Bullet 2) - Niche-specific ===
  if (isHealth) {
    outcomeBullet = "Online booking + clear services = 40% more new patients & fewer no-shows.";
  } else if (isHomeService) {
    outcomeBullet = "Quote form + emergency CTA = 3x more qualified leads & less time on the phone.";
  } else if (isBeauty) {
    outcomeBullet = "Service menu + gallery + booking = 50% more appointments without extra ad spend.";
  } else if (isProfessional) {
    outcomeBullet = "Professional site + lead capture = instant credibility & 2x consultation requests.";
  } else {
    // Generic outcome
    if (rating >= 4.4 && reviewCount >= 20) {
      outcomeBullet = "You're trusted locally—a modern site converts that trust into 30% more customers.";
    } else if (reviewCount < 15) {
    outcomeBullet = "Build visibility & trust faster - a pro site + SEO puts you ahead of competitors.";
    } else {
      outcomeBullet = "Professional online presence = more credibility, more leads, less time wasted.";
    }
  }

  // === OFFER BULLET (Bullet 3) - Based on contact method ===
  if (contactMethod === "EMAIL") {
    offerBullet = "I can draft a one-page site + clear CTA in 48h - want to see a quick outline?";
  } else if (contactMethod === "DM") {
    offerBullet = "I'll link your IG to a booking funnel in 48h - reply 'yes' for a free mockup.";
  } else if (contactMethod === "CALL") {
    offerBullet = "Simple site so customers stop calling for hours/prices - I can show you in 10min.";
  } else {
    offerBullet = "Low-risk setup: one-page site + contact form—I'll handle tech, you just review.";
  }

  return [painBullet, outcomeBullet, offerBullet];
}
