import type { Business } from "@prisma/client";
import type { PlaceDetails } from "@/lib/google/placeDetails";
import { validateContacts } from "@/lib/contacts/validateContacts";

export type ConversionProbabilityResult = {
  score: number;
  breakdown: {
    needScore: number;
    needReason: string;
    reachabilityScore: number;
    reachabilityReason: string;
    businessQualityScore: number;
    businessQualityDetails: string[];
    nicheBonus: number;
    nicheTier: string;
    penalties: number;
    penaltyReasons: string[];
    dampening: number;
    finalScore: number;
  };
  multiplier: number;
  pitchAngle: string;
};

type ScoringInput = {
  business: Business;
  details: PlaceDetails | null;
  hasWebsite: boolean;
  audit: any | null;
  contacts: any | null;
  websiteUrl?: string | null;
};

export function computeLeadScoreGoogle(input: ScoringInput): ConversionProbabilityResult {
  const websiteUrl = input.websiteUrl || input.contacts?.websiteUrl || input.details?.website || null;
  
  const validatedContacts = input.contacts 
    ? validateContacts(input.contacts, websiteUrl)
    : { email: null, instagramUrl: null, facebookUrl: null, phone: null };

  let needScore = 0;
  let needReason = "";
  let reachabilityScore = 0;
  let reachabilityReason = "";
  let businessQualityScore = 0;
  const businessQualityDetails: string[] = [];
  let nicheBonus = 0;
  let nicheTier = "";
  let penalties = 0;
  const penaltyReasons: string[] = [];

  const needResult = calculateNeedScore(input.hasWebsite, websiteUrl, input.audit);
  needScore = needResult.score;
  needReason = needResult.reason;

  const reachabilityResult = calculateReachabilityScore(validatedContacts);
  reachabilityScore = reachabilityResult.score;
  reachabilityReason = reachabilityResult.reason;

  const qualityResult = calculateBusinessQuality(input.business, input.details, validatedContacts);
  businessQualityScore = qualityResult.score;
  businessQualityDetails.push(...qualityResult.details);

  const nicheResult = calculateNicheBonus(input.business);
  nicheBonus = nicheResult.bonus;
  nicheTier = nicheResult.tier;

  const penaltyResult = calculatePenalties(input.business, input.details);
  penalties = penaltyResult.total;
  penaltyReasons.push(...penaltyResult.reasons);

  // Apply need-based dampening: low need reduces the weight of convertibility factors.
  // needFactor ranges from 0.0 (no need) to 1.0 (max need = 40).
  // dampening ranges from 0.35 (clean site) to 1.0 (no website).
  const needFactor = needScore / 40;
  const dampening = 0.35 + 0.65 * needFactor;
  const convertibility = reachabilityScore + businessQualityScore + nicheBonus;
  const rawScore = needScore + Math.round(convertibility * dampening) + penalties;
  const finalScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  const pitchAngle = generatePitchAngle(needReason, reachabilityReason, finalScore);

  return {
    score: finalScore,
    breakdown: {
      needScore,
      needReason,
      reachabilityScore,
      reachabilityReason,
      businessQualityScore,
      businessQualityDetails,
      nicheBonus,
      nicheTier,
      penalties,
      penaltyReasons,
      dampening,
      finalScore,
    },
    multiplier: 1.0,
    pitchAngle,
  };
}

function calculateNeedScore(
  hasWebsite: boolean,
  websiteUrl: string | null,
  audit: any | null
): { score: number; reason: string } {
  // CASE 1: No website at all
  if (!hasWebsite || !websiteUrl) {
    return { score: 40, reason: "No website found anywhere" };
  }

  if (!audit) {
    return { score: 0, reason: "Website exists, audit pending" };
  }

  const hostname = extractHostname(websiteUrl);
  
  // Check URL params for Wix indicators
  let isWixViaParams = false;
  try {
    const parsed = new URL(websiteUrl);
    const utmMedium = parsed.searchParams.get('utm_medium') || '';
    const utmSource = parsed.searchParams.get('utm_source') || '';
    if (utmMedium.toLowerCase().includes('wix') || utmSource.toLowerCase().includes('wix')) {
      isWixViaParams = true;
    }
  } catch {
    // Invalid URL, continue
  }
  
  const thirdPartyPlatformSites = [
    // Booking-only platforms (not a real owned website)
    'booksy.com',
    'booksy.biz',
    'fresha.com',
    'vagaro.com',
    'acuityscheduling.com',
    'schedulicity.com',
    'genbook.com',
    'glossgenius.com',
    'styleseat.com',
    'squareup.com',
    'calendly.com',
    // Profile/marketplace pages used as "website"
    'facebook.com',
    'yelp.com',
    'yellowpages.ca',
    'pagesjaunes.ca',
  ];

  const freeBuilders = [
    // Website builders (free-tier)
    'square.site',
    'wix.com',
    'weebly.com',
    'wordpress.com',
    'godaddysites.com',
    'jimdosite.com',
    'carrd.co',
    'webflow.io',
    'netlify.app',
    'getsqr.co',
    'sites.google.com',
    'my.canva.site',
    'beacons.ai',
    'milkshake.app',
    'strikingly.com',
    'site123.com',
    'ucraft.com',
    'mozellosite.com',
    'yolasite.com',
    // Link-in-bio / landing pages
    'flow.page',
    'linktr.ee',
    'linkin.bio',
    'lnk.bio',
    'tap.bio',
    'campsite.bio',
    'hoo.be',
    'bio.link',
    'stan.store',
    'shorby.com',
    'bit.ly',
  ];

  const isSquarespace = hostname.includes('squarespace.com') && !hostname.startsWith('www.squarespace.com');
  const isThirdPartyPlatform = thirdPartyPlatformSites.some((domain) => hostname.includes(domain));
  const isFreeBuilder = freeBuilders.some(builder => hostname.includes(builder));

  // CASE 2: Third-party platform page detected (strong website need).
  if (isThirdPartyPlatform) {
    return { score: 36, reason: `Third-party platform page (${hostname})` };
  }

  // CASE 3: Free-tier builder detected
  if (isFreeBuilder || isSquarespace || isWixViaParams) {
    return { score: 33, reason: `Free-tier/builder site (${hostname}${isWixViaParams ? ' - Wix via params' : ''})` };
  }

  // CASE 4: Website unreachable
  if (!audit.reachable) {
    return { score: 30, reason: "Website unreachable or returns error" };
  }

  // CASE 5: Website exists and is reachable - ACCUMULATE ISSUES
  let needScore = 0;
  const issues: string[] = [];
  
  const hasHttps = audit.https === true;
  const hasViewport = audit.hasViewportMeta === true;
  const ttfbMs = audit.ttfbMs || 0;
  const pageBytes = audit.pageBytes || 0;
  
  // No HTTPS: +15
  if (!hasHttps) {
    needScore += 15;
    issues.push('No HTTPS');
  }
  
  // No viewport meta (not mobile-friendly): +12
  if (!hasViewport) {
    needScore += 12;
    issues.push('No viewport meta');
  }
  
  // TTFB issues (mutually exclusive, pick the worse one)
  if (ttfbMs > 1500) {
    needScore += 8;
    issues.push(`Very slow TTFB (${ttfbMs}ms)`);
  } else if (ttfbMs > 800) {
    needScore += 5;
    issues.push(`Slow TTFB (${ttfbMs}ms)`);
  }
  
  // Page size issues (mutually exclusive, pick the worse one)
  const pageMB = pageBytes / 1000000;
  if (pageBytes > 5000000) {
    needScore += 8;
    issues.push(`Very heavy page (${pageMB.toFixed(1)}MB)`);
  } else if (pageBytes > 2000000) {
    needScore += 5;
    issues.push(`Heavy page (${pageMB.toFixed(1)}MB)`);
  } else if (pageBytes > 1000000) {
    needScore += 3;
    issues.push(`Large page (${pageMB.toFixed(1)}MB)`);
  }
  
  // Cap at 40
  needScore = Math.min(needScore, 40);
  
  if (needScore === 0) {
    return { score: 0, reason: "Website exists, audit clean" };
  }
  
  return { 
    score: needScore, 
    reason: issues.join(', ')
  };
}

function calculateReachabilityScore(contacts: {
  email: string | null;
  emailType?: "personal" | "domain" | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  phone: string | null;
}): { score: number; reason: string } {
  const MAX_REACHABILITY_POINTS = 40;
  const BASE_TEXT_POINTS = Math.round(MAX_REACHABILITY_POINTS * 0.9); // 36
  const BONUS_POOL_POINTS = MAX_REACHABILITY_POINTS - BASE_TEXT_POINTS; // 4

  const textMethods = [
    contacts.email ? "Email" : null,
    contacts.instagramUrl ? "Instagram" : null,
    contacts.facebookUrl ? "Facebook" : null,
  ].filter(Boolean) as string[];

  if (textMethods.length === 0) {
    if (contacts.phone) {
      return { score: 2, reason: "Phone only" };
    }
    return { score: 0, reason: "No contact method" };
  }

  const additionalMethodsCount = Math.max(0, textMethods.length - 1);
  const perAdditionalMethod = additionalMethodsCount > 0 ? BONUS_POOL_POINTS / additionalMethodsCount : 0;
  const bonusPoints = additionalMethodsCount * perAdditionalMethod;
  const totalScore = Math.min(MAX_REACHABILITY_POINTS, Math.round(BASE_TEXT_POINTS + bonusPoints));

  const reason =
    additionalMethodsCount > 0
      ? `${textMethods[0]} + ${additionalMethodsCount} additional text method${additionalMethodsCount > 1 ? "s" : ""}`
      : `${textMethods[0]} only`;

  return { score: totalScore, reason };
}

function calculateBusinessQuality(
  business: Business,
  details: PlaceDetails | null,
  contacts: any
): { score: number; details: string[] } {
  let score = 0;
  const qualityDetails: string[] = [];

  const rating = details?.rating || business.rating || 0;
  const reviewCount = details?.user_ratings_total || business.userRatingsTotal || 0;
  const businessStatus = details?.business_status || business.businessStatus || "";
  const hasHours = details?.opening_hours || details?.current_opening_hours;

  // RATING (max 8 pts)
  if (rating >= 4.5) {
    score += 8;
    qualityDetails.push(`Excellent rating (${rating.toFixed(1)}★)`);
  } else if (rating >= 4.0) {
    score += 6;
    qualityDetails.push(`Good rating (${rating.toFixed(1)}★)`);
  } else if (rating >= 3.5) {
    score += 3;
    qualityDetails.push(`Fair rating (${rating.toFixed(1)}★)`);
  } else if (rating >= 3.0) {
    score += 1;
    qualityDetails.push(`Mediocre rating (${rating.toFixed(1)}★)`);
  } else if (rating > 0) {
    qualityDetails.push(`Low rating (${rating.toFixed(1)}★)`);
  }

  // REVIEW COUNT — SWEET SPOT (max 7 pts)
  if (reviewCount >= 15 && reviewCount <= 100) {
    score += 7;
    qualityDetails.push(`Perfect sweet spot (${reviewCount} reviews)`);
  } else if (reviewCount >= 101 && reviewCount <= 300) {
    score += 5;
    qualityDetails.push(`Popular local business (${reviewCount} reviews)`);
  } else if (reviewCount >= 5 && reviewCount <= 14) {
    score += 4;
    qualityDetails.push(`Newer business (${reviewCount} reviews)`);
  } else if (reviewCount >= 301 && reviewCount <= 500) {
    score += 2;
    qualityDetails.push(`Large business (${reviewCount} reviews)`);
  } else if (reviewCount > 500) {
    score += 0;
    qualityDetails.push(`Very large/chain (${reviewCount} reviews)`);
  } else if (reviewCount < 5 && reviewCount > 0) {
    score += 1;
    qualityDetails.push(`Very few reviews (${reviewCount})`);
  }

  // OPERATIONAL STATUS (max 3 pts)
  if (businessStatus === 'OPERATIONAL') {
    score += 3;
    qualityDetails.push('Currently operational');
  } else if (businessStatus) {
    qualityDetails.push(`Not operational (${businessStatus})`);
  }

  // BUSINESS PRESENCE (max 2 pts)
  if (contacts.phone) {
    score += 1;
    qualityDetails.push('Has phone number');
  }
  
  if (hasHours) {
    score += 1;
    qualityDetails.push('Has business hours');
  }

  return { score, details: qualityDetails };
}

function calculateNicheBonus(business: Business): { bonus: number; tier: string } {
  const types = (business.typesJson as string[]) || [];
  const primaryType = business.primaryType || "";
  const allTypes = [primaryType, ...types].map(t => t.toLowerCase()).join(' ');

  // S_PLUS tier: barber_shop, hair_care, beauty_salon, nail_salon, spa, massage
  if (allTypes.includes('barber') || allTypes.includes('hair_care') || allTypes.includes('hair_salon') ||
      allTypes.includes('beauty_salon') || allTypes.includes('nail_salon') || 
      allTypes.includes('spa') || allTypes.includes('massage')) {
    return { bonus: 15, tier: 'S_PLUS' };
  }

  // S tier: dentist, physiotherapist, chiropractor, optometrist, veterinary_care, doctor (private clinics)
  if (allTypes.includes('dentist') || allTypes.includes('dental') ||
      allTypes.includes('physiotherapist') || allTypes.includes('physical_therapist') ||
      allTypes.includes('chiropractor') || allTypes.includes('optometrist') ||
      allTypes.includes('veterinary') || allTypes.includes('doctor') || allTypes.includes('physician')) {
    return { bonus: 12, tier: 'S' };
  }

  // A tier: gym, fitness_center, yoga, martial_arts, dance, pilates, crossfit
  if (allTypes.includes('gym') || allTypes.includes('fitness') || 
      allTypes.includes('yoga') || allTypes.includes('martial_arts') ||
      allTypes.includes('dance_school') || allTypes.includes('pilates') || allTypes.includes('crossfit')) {
    return { bonus: 10, tier: 'A' };
  }

  // B tier: tattoo, pet_grooming, auto_repair, dry_cleaning, tailor, florist, bakery, jewelry, art_gallery, photography, music_school, driving_school, tutoring, accounting
  if (allTypes.includes('tattoo') || allTypes.includes('pet_grooming') || allTypes.includes('pet_store') ||
      allTypes.includes('auto_repair') || allTypes.includes('car_repair') ||
      allTypes.includes('dry_cleaning') || allTypes.includes('laundry') || allTypes.includes('tailor') ||
      allTypes.includes('florist') || allTypes.includes('bakery') || 
      allTypes.includes('jewelry') || allTypes.includes('art_gallery') ||
      allTypes.includes('photography') || allTypes.includes('music_school') ||
      allTypes.includes('driving_school') || allTypes.includes('tutoring') || allTypes.includes('accounting')) {
    return { bonus: 7, tier: 'B' };
  }

  // C tier: plumber, electrician, locksmith, moving, roofing, hvac, painter, handyman
  if (allTypes.includes('plumber') || allTypes.includes('electrician') || 
      allTypes.includes('locksmith') || allTypes.includes('moving') ||
      allTypes.includes('roofing') || allTypes.includes('hvac') || allTypes.includes('heating') ||
      allTypes.includes('painter') || allTypes.includes('handyman')) {
    return { bonus: 3, tier: 'C' };
  }

  // Excluded types (restaurants, bars, cafes, etc.) get 0 bonus
  if (allTypes.includes('restaurant') || allTypes.includes('cafe') || allTypes.includes('coffee') ||
      allTypes.includes('bar') || allTypes.includes('night_club') || allTypes.includes('fast_food') ||
      allTypes.includes('meal_delivery') || allTypes.includes('meal_takeaway')) {
    return { bonus: 0, tier: 'EXCLUDED' };
  }

  return { bonus: 0, tier: 'Unknown' };
}

function calculatePenalties(
  business: Business,
  details: PlaceDetails | null
): { total: number; reasons: string[] } {
  let total = 0;
  const reasons: string[] = [];

  const name = business.name.toLowerCase();
  const knownChains = [
    // Fast Food / Coffee
    'mcdonald', 'tim hortons', 'starbucks', 'second cup', 'van houtte',
    'burger king', 'wendy', 'subway', 'a&w', 'pizza pizza', 'domino',
    'papa john', 'five guys', 'popeyes', 'chick-fil-a', 'taco bell', 'kfc',
    'st-hubert', 'harvey', 'benny', 'cora', 'la belle province', 'valentine', 'ashton',
    // Retail
    'la canadienne', 'aldo', 'le chateau', 'ardene', 'winners', 'homesense',
    'marshalls', 'dollarama', 'simons', 'reitmans', 'reitman', 'laura',
    'penningtons', 'addition elle',
    // Grocery/Convenience
    'couche-tard', 'metro', 'iga', 'provigo', 'maxi', 'super c', 'adonis',
    'pa supermarche',
    // Pharmacy
    'jean coutu', 'pharmaprix', 'shoppers drug', 'uniprix', 'brunet', 'familiprix',
    // Department stores
    'walmart', 'costco', 'loblaws',
    // Home improvement
    'canadian tire', 'home depot', 'rona', 'home hardware', 'patrick morin',
    'bmr', 'canac',
    // Electronics
    'best buy',
    // Telecom
    'bell', 'rogers', 'videotron', 'telus', 'fido', 'koodo', 'fizz',
    // Banks
    'desjardins', 'td bank', 'rbc', 'bmo', 'scotiabank', 'national bank',
    'cibc', 'hsbc', 'laurentian',
    // Sports/Outdoor
    'la cordee', 'sail', 'sports experts', 'atmosphere', 'decathlon',
    'sport chek', 'running room',
    // Tea/Specialty
    "david's tea", 'davidstea', 'teavana',
  ];

  // Known chain detection
  if (knownChains.some(chain => name.includes(chain))) {
    total -= 40;
    reasons.push('Known chain/franchise');
  }

  // Partial name matching for corporate keywords
  if (name.includes('franchise') || name.includes('succursale') || name.includes('bannière')) {
    total -= 40;
    reasons.push('Contains franchise/branch indicator');
  }

  if (name.includes('corp') || name.includes('corporation') || name.includes('holding')) {
    total -= 40;
    reasons.push('Contains corporate identifier');
  }

  // High review count penalty (adjusted thresholds based on niche tier)
  const reviewCount = details?.user_ratings_total || business.userRatingsTotal || 0;
  const nicheTier = business.nicheTier || 'DEFAULT';

  if (reviewCount > 500) {
    // Get niche tier for smarter penalty
    const tierLower = nicheTier.toLowerCase();
    
    // C tier or DEFAULT with 500+ reviews: likely too big/chain
    if (tierLower === 'c' || tierLower === 'default' || tierLower === 'unknown') {
      total -= 50;
      reasons.push(`Very high review count for tier ${nicheTier} (${reviewCount}), likely chain`);
    }
    // B tier with 500+ reviews: moderate penalty
    else if (tierLower === 'b') {
      total -= 20;
      reasons.push(`High review count for tier B (${reviewCount}), possibly chain`);
    }
    // A, S, S_PLUS tiers: popular local business is still good, no penalty
  }

  const businessStatus = details?.business_status || business.businessStatus || "";
  if (businessStatus && businessStatus !== 'OPERATIONAL') {
    total -= 100;
    reasons.push(`Not operational (${businessStatus})`);
  }

  return { total, reasons };
}

function generatePitchAngle(needReason: string, reachabilityReason: string, finalScore: number): string {
  if (needReason.includes("No website")) {
    return "Offer modern one-page site with booking/contact";
  }

  if (needReason.includes("Free-tier") || needReason.includes("builder")) {
    return "Professional upgrade with custom domain";
  }

  if (needReason.includes("unreachable")) {
    return "Fix broken website + add lead capture";
  }

  if (needReason.includes("No HTTPS")) {
    return "Security upgrade + mobile optimization";
  }

  if (needReason.includes("viewport") || needReason.includes("mobile")) {
    return "Mobile-first redesign";
  }

  if (needReason.includes("slow")) {
    return "Speed optimization + SEO";
  }

  if (reachabilityReason.includes("Phone only") || reachabilityReason.includes("No contact")) {
    return "Add online booking + contact forms";
  }

  return "Improve online presence + lead generation";
}

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}
