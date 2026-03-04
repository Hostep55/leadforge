import { OSMBusiness } from "@/lib/osm/types";

export type ScoreBreakdownItem = {
  label: string;
  delta: number;
};

export type LeadScoreResult = {
  score: number;
  multiplier: number;
  breakdown: ScoreBreakdownItem[];
  pitchAngle: string | null;
};

type ScoreInput = {
  business: OSMBusiness;
  hasWebsite: boolean;
  audit: {
    reachable: boolean;
    https: boolean | null;
    hasViewportMeta: boolean | null;
    slowFlag: boolean | null;
  } | null;
  contacts: {
    email: string | null;
    instagramUrl: string | null;
    facebookUrl: string | null;
  };
  nameCounts?: Record<string, number>;
};

const CHAIN_NAMES = ["tim hortons", "mcdonald", "starbucks", "subway"];

export function computeLeadScore(input: ScoreInput): LeadScoreResult {
  const breakdown: ScoreBreakdownItem[] = [];
  const businessName = (input.business.tags.name ?? "").toLowerCase();
  let subtotal = 0;

  // A) Web presence
  if (!input.hasWebsite) {
    subtotal += 40;
    breakdown.push({ label: "No website", delta: 40 });
  }

  // B) Website audit
  if (input.hasWebsite && input.audit) {
    let auditScore = 0;
    if (!input.audit.reachable) {
      auditScore += 15;
      breakdown.push({ label: "Website unreachable", delta: 15 });
    }
    if (input.audit.https === false) {
      auditScore += 10;
      breakdown.push({ label: "No HTTPS", delta: 10 });
    }
    if (input.audit.hasViewportMeta === false) {
      auditScore += 8;
      breakdown.push({ label: "No viewport meta", delta: 8 });
    }
    if (input.audit.slowFlag === true) {
      auditScore += 7;
      breakdown.push({ label: "Slow site", delta: 7 });
    }
    if (auditScore > 25) {
      auditScore = 25;
    }
    subtotal += auditScore;
  }

  // C) Contactability
  let contactScore = 0;
  if (input.contacts.email) {
    contactScore += 12;
    breakdown.push({ label: "Email available", delta: 12 });
  }
  if (input.contacts.instagramUrl || input.contacts.facebookUrl) {
    contactScore += 8;
    breakdown.push({ label: "Social profile available", delta: 8 });
  }
  if (contactScore > 20) {
    contactScore = 20;
  }
  subtotal += contactScore;

  // D) Chain penalty
  const isChain =
    !!input.business.tags.brand ||
    !!input.business.tags.operator ||
    CHAIN_NAMES.some((name) => businessName.includes(name)) ||
    (input.nameCounts?.[businessName] ?? 0) >= 3;
  if (isChain) {
    subtotal -= 25;
    breakdown.push({ label: "Likely chain", delta: -25 });
  }

  // E) OSM completeness
  const hasAddress =
    !!input.business.tags["addr:street"] &&
    !!input.business.tags["addr:housenumber"] &&
    !!input.business.tags["addr:city"];
  const hasOpening = !!input.business.tags["opening_hours"];
  const hasPhone =
    !!input.business.tags["phone"] || !!input.business.tags["contact:phone"];
  if (hasAddress && hasOpening && hasPhone) {
    subtotal += 10;
    breakdown.push({ label: "Complete OSM profile", delta: 10 });
  }

  const multiplier = getNicheMultiplier(input.business);
  const score = clamp(Math.round(subtotal * multiplier), 0, 100);
  const pitchAngle = pickPitchAngle(breakdown);

  breakdown.push({
    label: `Multiplier ${multiplier.toFixed(2)}`,
    delta: 0,
  });

  return { score, multiplier, breakdown, pitchAngle };
}

function getNicheMultiplier(business: OSMBusiness): number {
  const category = Object.values(business.tags).join(" ").toLowerCase();
  const tierA = [
    "plumb",
    "electric",
    "hvac",
    "locksmith",
    "roof",
    "pest",
    "snow",
    "physio",
    "chiro",
    "massage",
    "dental",
    "podiatry",
    "medspa",
    "aesthetic",
    "laser",
    "premium salon",
    "barber",
  ];
  const tierB = [
    "renovation",
    "floor",
    "kitchen",
    "bath",
    "window",
    "door",
    "landscap",
    "accounting",
    "bookkeeping",
    "notary",
    "law",
    "mortgage",
    "insurance",
    "pet grooming",
    "vet",
  ];
  const tierC = ["restaurant", "cafe", "café"];

  if (tierA.some((keyword) => category.includes(keyword))) {
    return 1.2;
  }
  if (tierB.some((keyword) => category.includes(keyword))) {
    return 1.05;
  }
  if (tierC.some((keyword) => category.includes(keyword))) {
    return 0.9;
  }
  return 0.8;
}

function pickPitchAngle(breakdown: ScoreBreakdownItem[]): string | null {
  const labels = breakdown.map((item) => item.label);
  if (labels.includes("No website")) {
    return "Offer a fast, modern one-page site + clear CTA";
  }
  if (labels.includes("No HTTPS")) {
    return "Security/credibility upgrade";
  }
  if (labels.includes("No viewport meta")) {
    return "Mobile conversion fix";
  }
  if (labels.includes("Slow site")) {
    return "Speed + SEO basics";
  }
  if (
    labels.includes("Email available") === false &&
    labels.includes("Social profile available") === false
  ) {
    return "Add lead capture + contact options";
  }
  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
