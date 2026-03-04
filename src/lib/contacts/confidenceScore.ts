import type { Business } from "@prisma/client";

type ConfidenceInput = {
  business: Business;
  contacts: {
    phone?: string | null;
    email?: string | null;
    instagramUrl?: string | null;
    facebookUrl?: string | null;
    websiteUrl?: string | null;
  } | null;
  hasWebsite: boolean;
};

export function calculateConfidenceScore(input: ConfidenceInput): number {
  let score = 0;

  if (input.business.addressText) {
    score += 20;
  }

  if (input.contacts?.phone) {
    score += 15;
  }

  if (input.hasWebsite && input.contacts?.websiteUrl) {
    score += 20;
  }

  if (input.business.rating && input.business.userRatingsTotal && input.business.userRatingsTotal >= 10) {
    score += 20;
  }

  if (input.contacts?.email || input.contacts?.instagramUrl || input.contacts?.facebookUrl) {
    score += 15;
  }

  if (input.business.businessStatus === "OPERATIONAL") {
    score += 10;
  }

  return Math.min(100, Math.max(0, score));
}
