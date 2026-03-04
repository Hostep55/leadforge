import { env } from "@/lib/env";
import { validateContacts } from "@/lib/contacts/validateContacts";

type ContactResult = {
  email: string | null;
  phone: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  websiteUrl: string | null;
  sources: string[];
};

const CONTACT_LINK_PATTERNS = [
  /contact/i,
  /contactez/i,
  /contact-us/i,
  /nous-joindre/i,
];

export async function resolveContacts(
  business: { name: string; place_id: string; address?: string | null },
  websiteUrl: string | null
): Promise<ContactResult> {
  const sources: string[] = [];

  // No OSM tags in Google Maps data, start empty
  let email: string | null = null;
  let phone: string | null = null;
  let instagramUrl: string | null = null;
  let facebookUrl: string | null = null;

  if (env.mockMode) {
    const validated = validateContacts({ email, phone, instagramUrl, facebookUrl, websiteUrl }, websiteUrl);
    return { ...validated, sources };
  }

  const merged = { email, phone, instagramUrl, facebookUrl };
  if (websiteUrl) {
    const homeHtml = await fetchHtml(websiteUrl);
    const fromHome = extractContacts(homeHtml);
    Object.assign(merged, mergeContacts(merged, fromHome));

    if (hasMissing(merged) && homeHtml) {
      const contactUrl = findContactLink(websiteUrl, homeHtml);
      if (contactUrl) {
        const contactHtml = await fetchHtml(contactUrl);
        const fromContact = extractContacts(contactHtml);
        Object.assign(merged, mergeContacts(merged, fromContact));
      }
    }
  }

  if (
    merged.email ||
    merged.instagramUrl ||
    merged.facebookUrl ||
    merged.phone
  ) {
    sources.push("website");
  }

  // Fallback: search independently for each missing social channel.
  // Having FB does not skip IG search and vice versa.
  const needsIg = !merged.instagramUrl;
  const needsFb = !merged.facebookUrl;
  if (needsIg || needsFb) {
    const fromSearch = await findSocialProfilesBySearch(business, { needsIg, needsFb });
    if (fromSearch.instagramUrl && needsIg) {
      merged.instagramUrl = fromSearch.instagramUrl;
      sources.push("web_search_ig");
    }
    if (fromSearch.facebookUrl && needsFb) {
      merged.facebookUrl = fromSearch.facebookUrl;
      sources.push("web_search_fb");
    }
  }

  const validated = validateContacts({ ...merged, websiteUrl }, websiteUrl);

  return { ...validated, sources };
}

function mergeContacts(
  base: Partial<ContactResult>,
  incoming: Partial<ContactResult>
): ContactResult {
  return {
    email: base.email ?? incoming.email ?? null,
    phone: base.phone ?? incoming.phone ?? null,
    instagramUrl: base.instagramUrl ?? incoming.instagramUrl ?? null,
    facebookUrl: base.facebookUrl ?? incoming.facebookUrl ?? null,
    sources: [],
  };
}

function hasMissing(contacts: Partial<ContactResult>): boolean {
  return (
    !contacts.email || (!contacts.instagramUrl && !contacts.facebookUrl)
  );
}

function extractContacts(html: string | null): Partial<ContactResult> {
  if (!html) return {};

  const emailMatch = html.match(
    /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[A-Za-z]{2,})/i
  );
  const email = emailMatch ? emailMatch[1] : null;

  // Build a combined text of all href values + raw HTML to cover links
  // whether they appear as plain URLs or inside anchor tags.
  const hrefs = Array.from(html.matchAll(/href=["']([^"']+)["']/gi)).map((m) => m[1]);
  const searchText = [html, ...hrefs].join("\n");

  const igMatch = searchText.match(
    /https?:\/\/(?:www\.)?instagram\.com\/([a-zA-Z0-9._][a-zA-Z0-9._-]{0,28}[a-zA-Z0-9_])/i
  );
  const fbMatch = searchText.match(
    /https?:\/\/(?:www\.)?facebook\.com\/([a-zA-Z0-9._-]+)/i
  );

  return {
    email,
    instagramUrl: igMatch ? `https://www.instagram.com/${igMatch[1]}` : null,
    facebookUrl: fbMatch ? `https://www.facebook.com/${fbMatch[1]}` : null,
  };
}

function findContactLink(baseUrl: string, html: string): string | null {
  const links = Array.from(html.matchAll(/href=["']([^"']+)["']/gi)).map(
    (match) => match[1]
  );
  for (const link of links) {
    if (CONTACT_LINK_PATTERNS.some((pattern) => pattern.test(link))) {
      try {
        return new URL(link, baseUrl).toString();
      } catch {
        continue;
      }
    }
  }
  return null;
}

async function fetchHtml(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      return null;
    }
    return await response.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function findSocialProfilesBySearch(
  business: { name: string; address?: string | null },
  options: { needsIg: boolean; needsFb: boolean } = { needsIg: true, needsFb: true }
): Promise<Partial<ContactResult>> {
  const name = business.name?.trim();
  if (!name) return {};

  const searches: Promise<string | null>[] = [];
  const igIndex = options.needsIg ? searches.push(
    fetchHtml(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${name} site:instagram.com`)}`)
  ) - 1 : -1;
  const fbIndex = options.needsFb ? searches.push(
    fetchHtml(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${name} site:facebook.com`)}`)
  ) - 1 : -1;

  const results = await Promise.all(searches);

  const igHtml = igIndex >= 0 ? results[igIndex] : null;
  const fbHtml = fbIndex >= 0 ? results[fbIndex] : null;

  let instagramUrl = igHtml
    ? pickFirstValidSocial(collectSocialCandidatesFromHtml(igHtml).instagram)
    : null;
  let facebookUrl = fbHtml
    ? pickFirstValidSocial(collectSocialCandidatesFromHtml(fbHtml).facebook)
    : null;

  // Broad fallback for still-missing channels.
  const stillNeedsIg = options.needsIg && !instagramUrl;
  const stillNeedsFb = options.needsFb && !facebookUrl;
  if (stillNeedsIg || stillNeedsFb) {
    const locationHint = business.address ? ` ${business.address}` : "";
    const broadQuery = `${name}${locationHint} instagram facebook`;
    const broadHtml = await fetchHtml(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(broadQuery)}`
    );
    if (broadHtml) {
      const broad = collectSocialCandidatesFromHtml(broadHtml);
      if (stillNeedsIg) instagramUrl = pickFirstValidSocial(broad.instagram);
      if (stillNeedsFb) facebookUrl = pickFirstValidSocial(broad.facebook);
    }
  }

  return { instagramUrl, facebookUrl };
}

function pickFirstValidSocial(candidates: string[]): string | null {
  for (const raw of candidates) {
    const cleaned = normalizeSocialUrl(raw);
    if (cleaned) return cleaned;
  }
  return null;
}

function collectSocialCandidatesFromHtml(html: string): { instagram: string[]; facebook: string[] } {
  const instagram = new Set<string>();
  const facebook = new Set<string>();

  const addMatches = (text: string) => {
    const ig = text.match(/https?:\/\/(?:www\.)?instagram\.com\/[a-zA-Z0-9._-]+/gi) || [];
    const fb = text.match(/https?:\/\/(?:www\.)?facebook\.com\/[a-zA-Z0-9._-]+/gi) || [];
    ig.forEach((v) => instagram.add(v));
    fb.forEach((v) => facebook.add(v));
  };

  // Direct links in document
  addMatches(html);

  // Decode common HTML entities and URL-encoded fragments
  const entityDecoded = decodeHtmlEntities(html);
  addMatches(entityDecoded);
  const percentDecoded = safeDecodeURIComponent(entityDecoded);
  if (percentDecoded) addMatches(percentDecoded);

  // Extract hrefs and inspect redirect parameters like uddg/u/url/q.
  const hrefs = Array.from(html.matchAll(/href=["']([^"']+)["']/gi)).map((m) => m[1]);
  for (const href of hrefs) {
    const decodedHref = decodeHtmlEntities(href);
    addMatches(decodedHref);
    const decodedPercentHref = safeDecodeURIComponent(decodedHref);
    if (decodedPercentHref) addMatches(decodedPercentHref);

    try {
      const parsed = new URL(decodedHref, "https://duckduckgo.com");
      const redirectParams = ["uddg", "u", "url", "q"];
      for (const param of redirectParams) {
        const value = parsed.searchParams.get(param);
        if (!value) continue;
        const decodedValue = safeDecodeURIComponent(value) || value;
        addMatches(decodedValue);
      }
    } catch {
      // Ignore malformed hrefs
    }
  }

  return {
    instagram: Array.from(instagram),
    facebook: Array.from(facebook),
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function normalizeSocialUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    parsed.search = "";
    parsed.hash = "";
    // Keep only first handle-like segment.
    const first = parsed.pathname.split("/").filter(Boolean)[0];
    if (!first) return null;
    parsed.pathname = `/${first}`;
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}
