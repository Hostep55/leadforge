import type { Business } from "@prisma/client";
import { getNicheContext } from "../pitch/nicheContexts";

type OutreachInput = {
  business: Business;
  contacts: {
    websiteUrl?: string | null;
    email?: string | null;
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
  pitchBullets: [string, string, string];
  leadCategory?: "WEBSITE" | "AUTOMATION";
  sourceNeighborhood?: string;
};

type PitchSegment = "NO_WEBSITE" | "FREE_TIER" | "BAD_WEBSITE" | "GOOD_WEBSITE";

type OutreachResult = {
  message: string;
  subject: string | null;
  channel: 'INSTAGRAM_DM' | 'FACEBOOK_DM' | 'EMAIL' | 'NONE';
  segment: PitchSegment;
};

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

export function generateOutreachMessage(input: OutreachInput): OutreachResult {
  const { business, contacts, websiteAudit, contactMethod, pitchBullets, leadCategory, sourceNeighborhood } = input;
  
  const cleanName = cleanBusinessName(business.name);
  const websiteUrl = contacts?.websiteUrl;
  const hasWebsite = !!(websiteUrl && websiteUrl.trim().length > 0);
  const segment = determineSegment(hasWebsite, websiteUrl, websiteAudit);
  const neighborhood = sourceNeighborhood || extractNeighborhood(business.addressText || "");
  
  // Get niche context for business
  const primaryType = (business as any).primaryType || "";
  const allTypes = ((business as any).typesJson as string[]) || [];
  const nicheContext = getNicheContext(primaryType, allTypes, business.name);
  
  // Use explicit category when provided; fallback to segment heuristic.
  const isWebsiteLead = leadCategory
    ? leadCategory === "WEBSITE"
    : segment !== "GOOD_WEBSITE";
  const primaryBullet = selectPrimaryBullet(pitchBullets, isWebsiteLead);
  
  let channel: 'INSTAGRAM_DM' | 'FACEBOOK_DM' | 'EMAIL' | 'NONE' = 'NONE';
  let message = '';
  let subject: string | null = null;
  
  if (contactMethod === 'EMAIL' && contacts?.email) {
    channel = 'EMAIL';
    subject = generateEmailSubject(segment, cleanName, websiteUrl, isWebsiteLead);
    message = generateEmailMessage(cleanName, neighborhood, pitchBullets, primaryBullet, nicheContext, isWebsiteLead);
  } else if (contactMethod === 'DM') {
    if (contacts?.instagramUrl) {
      channel = 'INSTAGRAM_DM';
      message = generateDMMessage(cleanName, primaryBullet);
    } else if (contacts?.facebookUrl) {
      channel = 'FACEBOOK_DM';
      message = generateDMMessage(cleanName, primaryBullet);
    }
  }
  
  return {
    message,
    subject,
    channel,
    segment,
  };
}

export function cleanBusinessName(name: string): string {
  const original = name;
  let clean = name;
  
  // 1. Cut at first " - " (space dash space)
  const dashIdx = clean.indexOf(' - ');
  if (dashIdx > 0) {
    clean = clean.substring(0, dashIdx).trim();
  }
  
  // 2. Cut at first " | " (space pipe space)
  const pipeIdx = clean.indexOf(' | ');
  if (pipeIdx > 0) {
    clean = clean.substring(0, pipeIdx).trim();
  }
  
  // 3. Cut at first " — " (em dash with spaces)
  const emDashIdx = clean.indexOf(' — ');
  if (emDashIdx > 0) {
    clean = clean.substring(0, emDashIdx).trim();
  }
  
  // 4. Cut at first " · " (middle dot with spaces)
  const middleDotIdx = clean.indexOf(' · ');
  if (middleDotIdx > 0) {
    clean = clean.substring(0, middleDotIdx).trim();
  }
  
  // 5. Remove parenthetical content at the end (but not if entire name is in parentheses)
  if (!clean.startsWith('(') || !clean.endsWith(')')) {
    clean = clean.replace(/\s*\(.*\)\s*$/, '').trim();
  } else {
    // If entire name is in parens, remove them
    clean = clean.replace(/^\(|\)$/g, '').trim();
  }
  
  // 6. Also split on "-" WITHOUT spaces if followed by a capital letter (like "Ghanem- DentistesJarry")
  clean = clean.replace(/[-–]\s*([A-Z][a-z]).*$/, '').trim();
  
  // 7. Remove trailing location/legal suffixes (only if name still has 2+ words after removal)
  const locationSuffixes = [
    'Montreal', 'Montréal', 'MTL', 'Mtl', 'Laval', 'Longueuil',
    'Inc', 'Inc.', 'Ltd', 'Ltd.', 'Ltée', 'Ltee', 'Enr', 'Enr.', 'S.E.N.C.', 'SENC',
    'Plateau', 'Mile End', 'Mile-End', 'Rosemont', 'Villeray', 'Outremont', 'NDG', 
    'Verdun', 'Griffintown', 'Old Montreal', 'Vieux-Montréal', 'Westmount'
  ];
  
  for (const suffix of locationSuffixes) {
    const pattern = new RegExp(`\\b${suffix.replace(/\./g, '\\.')}\\s*$`, 'i');
    const testClean = clean.replace(pattern, '').trim();
    // Only apply if result has at least 2 words
    if (testClean.split(/\s+/).length >= 2) {
      clean = testClean;
    }
  }
  
  // 8. Handle comma-separated descriptors
  // "La Canadienne, Boutique Laurier" -> "La Canadienne"
  if (clean.includes(',')) {
    const beforeComma = clean.split(',')[0].trim();
    const afterComma = clean.split(',').slice(1).join(',').trim().toLowerCase();
    
    const descriptorWords = [
      'boutique', 'salon', 'studio', 'clinique', 'centre', 'bar', 'resto', 
      'shop', 'store', 'succursale', 'plaza', 'place', 'mail', 'restaurant',
      'cafe', 'café', 'bistro', 'garage', 'atelier'
    ];
    
    const hasDescriptor = descriptorWords.some(word => afterComma.includes(word));
    if (hasDescriptor && beforeComma.length >= 2) {
      clean = beforeComma;
    }
  }
  
  // 9. Trim whitespace, remove double spaces
  clean = clean.replace(/\s+/g, ' ').trim();
  
  // Remove trailing period or comma
  clean = clean.replace(/[.,]\s*$/, '').trim();
  
  // Remove redundant type words at end if name is long enough without them
  // "Plomberie V.I.P. Plombier Rosemont" → "Plomberie V.I.P."
  const redundantSuffixes = /\s+(Plombier|Barbier|Dentiste|Coiffure|Salon|Barbershop|Restaurant|Bistro|Café|Cafe)\s+\w+$/i;
  const withoutSuffix = clean.replace(redundantSuffixes, '');
  if (withoutSuffix.length >= 5) {
    clean = withoutSuffix;
  }
  
  // Convert ALL CAPS to Title Case (but only if entire name is caps and length > 3)
  if (clean === clean.toUpperCase() && clean.length > 3) {
    clean = clean.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  }
  
  // 10. Safety check: if cleaned name is less than 2 characters, use original
  if (clean.length < 2) {
    return original;
  }
  
  return clean;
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
    if (!audit.reachable || !audit.https || !audit.hasViewportMeta || audit.slowFlag) {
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
  return "actuelle";
}

function extractNeighborhood(address: string): string {
  const neighborhoods = ['Plateau', 'Rosemont', 'Westmount', 'Mile End', 'Outremont', 
                         'Verdun', 'Villeray', 'Centre-ville', 'Downtown', 'Griffintown',
                         'Hochelaga', 'Saint-Henri', 'Petite-Italie', 'Little Italy'];
  
  for (const hood of neighborhoods) {
    if (address.toLowerCase().includes(hood.toLowerCase())) {
      return hood;
    }
  }
  
  return 'Montréal';
}

function shortenBullet(bullet: string, maxWords: number): string {
  const words = bullet.split(/\s+/);
  if (words.length <= maxWords) return bullet;
  
  const shortened = words.slice(0, maxWords).join(' ');
  const lastChar = shortened[shortened.length - 1];
  if (lastChar === ',' || lastChar === ';') {
    return shortened.slice(0, -1) + '.';
  }
  if (lastChar !== '.' && lastChar !== '!' && lastChar !== '?') {
    return shortened + '...';
  }
  return shortened;
}

function generateDMMessage(businessName: string, primaryBullet: string): string {
  return `Bonjour!

${primaryBullet}

On a créé un exemple de site pour ${businessName} — vous pouvez le voir ici: [LIEN_DEMO]

C'est gratuit et sans engagement. Répondez 'oui' si ça vous intéresse!`;
}

function generateEmailMessage(
  businessName: string,
  neighborhood: string,
  bullets: [string, string, string],
  primaryBullet: string,
  nicheContext: any,
  isWebsiteLead: boolean
): string {
  const intro = isWebsiteLead
    ? `Je m'appelle [VOTRE_NOM] et j'aide ${nicheContext.introPhrase} de ${neighborhood} à attirer plus de ${nicheContext.clientWord} avec un site web professionnel.`
    : `Je m'appelle [VOTRE_NOM] et j'aide ${nicheContext.introPhrase} de ${neighborhood} à automatiser leur prise de rendez-vous et communication avec leurs ${nicheContext.clientWord}.`;
  
  return `Bonjour,

${intro}

${primaryBullet}

${bullets[1]}

On a préparé un exemple pour ${businessName} — vous pouvez le voir ici: [LIEN_DEMO]

C'est sans engagement. Si ça vous plaît, répondez à ce courriel et on en discute.

Bonne journée!
[VOTRE_NOM]
[VOTRE_TELEPHONE]`;
}

function selectPrimaryBullet(
  bullets: [string, string, string],
  isWebsiteLead: boolean
): string {
  if (isWebsiteLead) {
    return bullets[0];
  }

  // For automation leads, avoid opening with website-problem bullets
  // when we have a clearer automation angle available.
  const automationCandidate = bullets.find((bullet) =>
    /automation|bookings|chatbot|rendez-vous/i.test(bullet)
  );
  if (automationCandidate) {
    return automationCandidate;
  }

  const looksLikeWebsiteIssue =
    /not secure|no https|not mobile|slow|unreachable|error|free-tier|platform ads|no website/i.test(
      bullets[0]
    );

  if (looksLikeWebsiteIssue) {
    return "Good site — automation potential (bookings, chatbot)";
  }

  return bullets[0];
}

function generateEmailSubject(
  segment: PitchSegment,
  businessName: string,
  websiteUrl: string | null | undefined,
  isWebsiteLead: boolean
): string {
  if (!isWebsiteLead) {
    return `Automatisez les réservations et questions de vos clients — démo gratuite`;
  }

  switch (segment) {
    case "NO_WEBSITE":
      return `Un site web pour ${businessName} — exemple gratuit`;
      
    case "FREE_TIER":
      const platformName = websiteUrl ? detectPlatform(websiteUrl) : "votre plateforme actuelle";
      return `${businessName} — un site plus professionnel que ${platformName}?`;
      
    case "BAD_WEBSITE":
      return `${businessName} — votre site web a un problème`;
      
    case "GOOD_WEBSITE":
    default:
      return `Automatisez les réservations et questions de vos clients — démo gratuite`;
  }
}

export function extractInstagramHandle(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/^\//, '').replace(/\/$/, '');
    const handle = path.split('/')[0].split('?')[0];
    if (handle && handle.length > 0) {
      return '@' + handle;
    }
  } catch {
    // Fallback
  }
  return null;
}

export function extractFacebookHandle(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/^\//, '').replace(/\/$/, '');
    const parts = path.split('/');
    if (parts[0] && parts[0].length > 0 && parts[0] !== 'profile.php') {
      return parts[0];
    }
  } catch {
    // Fallback
  }
  return null;
}
