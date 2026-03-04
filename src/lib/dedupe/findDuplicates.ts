type Business = {
  id: string;
  name: string;
  addressText: string | null;
  lat: number;
  lng: number;
};

type Contacts = {
  phone: string | null;
  websiteUrl: string | null;
};

type LeadScore = {
  score: number;
  confidenceScore: number;
};

export type ScanResult = {
  id: string;
  business: Business & { userRatingsTotal: number | null };
  contacts: Contacts | null;
  leadScore: LeadScore;
};

export type DuplicateGroup = {
  canonicalId: string;
  duplicateIds: string[];
  reason: "same_phone" | "same_website" | "same_address_name" | "multiple_signals";
};

function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return digits.slice(-10);
}

function normalizeWebsite(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.startsWith("http") ? url : `https://${url}`);
    return parsed.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

function tokenSimilarity(str1: string, str2: string): number {
  const tokens1 = new Set(str1.toLowerCase().split(/\s+/));
  const tokens2 = new Set(str2.toLowerCase().split(/\s+/));
  
  const intersection = new Set([...tokens1].filter(x => tokens2.has(x)));
  const union = new Set([...tokens1, ...tokens2]);
  
  return intersection.size / union.size;
}

export function findDuplicates(results: ScanResult[]): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const processed = new Set<string>();

  for (let i = 0; i < results.length; i++) {
    if (processed.has(results[i].id)) continue;

    const current = results[i];
    const duplicates: string[] = [];
    const reasons: string[] = [];

    const currentPhone = normalizePhone(current.contacts?.phone);
    const currentWebsite = normalizeWebsite(current.contacts?.websiteUrl);

    for (let j = i + 1; j < results.length; j++) {
      if (processed.has(results[j].id)) continue;

      const candidate = results[j];
      const candidatePhone = normalizePhone(candidate.contacts?.phone);
      const candidateWebsite = normalizeWebsite(candidate.contacts?.websiteUrl);

      let matchCount = 0;
      const matchReasons: string[] = [];

      if (currentPhone && candidatePhone && currentPhone === candidatePhone) {
        matchCount++;
        matchReasons.push("same_phone");
      }

      if (currentWebsite && candidateWebsite && currentWebsite === candidateWebsite) {
        matchCount++;
        matchReasons.push("same_website");
      }

      const distance = haversineDistanceMeters(
        current.business.lat,
        current.business.lng,
        candidate.business.lat,
        candidate.business.lng
      );

      if (distance < 30) {
        const nameSim = tokenSimilarity(current.business.name, candidate.business.name);
        if (nameSim >= 0.6) {
          matchCount++;
          matchReasons.push("same_address_name");
        }
      }

      if (matchCount >= 1) {
        duplicates.push(candidate.id);
        processed.add(candidate.id);
        if (matchCount > 1) {
          reasons.push("multiple_signals");
        } else {
          reasons.push(matchReasons[0]);
        }
      }
    }

    if (duplicates.length > 0) {
      const finalReason = reasons.includes("multiple_signals")
        ? "multiple_signals"
        : (reasons[0] as DuplicateGroup["reason"]);

      groups.push({
        canonicalId: current.id,
        duplicateIds: duplicates,
        reason: finalReason,
      });
    }
  }

  return groups;
}

export function selectCanonical(results: ScanResult[]): string {
  if (results.length === 0) return "";
  if (results.length === 1) return results[0].id;

  const sorted = [...results].sort((a, b) => {
    if (a.leadScore.score !== b.leadScore.score) {
      return b.leadScore.score - a.leadScore.score;
    }
    if (a.leadScore.confidenceScore !== b.leadScore.confidenceScore) {
      return b.leadScore.confidenceScore - a.leadScore.confidenceScore;
    }
    const aReviews = a.business.userRatingsTotal || 0;
    const bReviews = b.business.userRatingsTotal || 0;
    return bReviews - aReviews;
  });

  return sorted[0].id;
}
