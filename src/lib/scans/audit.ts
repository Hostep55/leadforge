import { env } from "@/lib/env";
import { computeQualityScore } from "@/lib/audit/computeQualityScore";

export type WebsiteAuditResult = {
  reachable: boolean;
  finalUrl: string | null;
  https: boolean | null;
  hasViewportMeta: boolean | null;
  pageBytes: number | null;
  ttfbMs: number | null;
  slowFlag: boolean | null;
  qualityScore: number; // 0-100, lower is worse
  qualityIssues: string[];
  notes: string[];
};

const DEFAULT_TIMEOUT_MS = 8000;
const SLOW_TTFB_MS = 5000;
const SLOW_BYTES = 8000000;

export async function auditWebsite(
  websiteUrl: string | null
): Promise<WebsiteAuditResult | null> {
  if (!websiteUrl) {
    return null;
  }

  if (env.mockMode) {
    return {
      reachable: true,
      finalUrl: websiteUrl,
      https: websiteUrl.startsWith("https://"),
      hasViewportMeta: true,
      pageBytes: 42000,
      ttfbMs: 320,
      slowFlag: false,
      qualityScore: 75,
      qualityIssues: [],
      notes: [],
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  const notes: string[] = [];
  try {
    const start = Date.now();
    const response = await fetch(websiteUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    const ttfbMs = Date.now() - start;
    const finalUrl = response.url;
    
    // Si el status no es OK (200-299), aún consideramos el sitio "reachable" si respondió
    const isReachable = response.status < 500; // Cualquier cosa excepto errores de servidor
    
    const html = await response.text();
    const pageBytes = Buffer.byteLength(html, "utf8");
    const https = finalUrl.startsWith("https://");
    const hasViewportMeta = /<meta[^>]*name=["']viewport["'][^>]*>/i.test(html);
    const slowFlag = ttfbMs > SLOW_TTFB_MS || pageBytes > SLOW_BYTES;

    // Quality checks for modern web standards
    const qualityIssues: string[] = [];

    // Basic checks (for qualityIssues array - debugging only)
    if (!https) {
      notes.push("No HTTPS");
      qualityIssues.push("No HTTPS");
    }
    if (!hasViewportMeta) {
      notes.push("No viewport meta");
      qualityIssues.push("Not mobile-responsive");
    }
    if (slowFlag) {
      notes.push("Slow or heavy page");
      qualityIssues.push("Slow loading");
    }

    // Compute quality score deterministically from flags
    const qualityScore = computeQualityScore({
      reachable: isReachable,
      https,
      hasViewportMeta,
      slowFlag,
    });

    if (!isReachable) {
      notes.push(`HTTP ${response.status}`);
    }

    return {
      reachable: isReachable,
      finalUrl,
      https,
      hasViewportMeta,
      pageBytes,
      ttfbMs,
      slowFlag,
      qualityScore,
      qualityIssues,
      notes,
    };
  } catch (error) {
    // Para errores de red/timeout, marcamos como unreachable
    // pero agregamos nota específica
    const errorMsg = error instanceof Error ? error.message : "Unknown error";
    
    return {
      reachable: false,
      finalUrl: null,
      https: websiteUrl.startsWith("https://"), // Podemos saber esto del URL
      hasViewportMeta: null,
      pageBytes: null,
      ttfbMs: null,
      slowFlag: null,
      qualityScore: 0,
      qualityIssues: ["Site unreachable"],
      notes: [`Check failed: ${errorMsg.includes("abort") ? "Timeout" : "Network error"}`],
    };
  } finally {
    clearTimeout(timeout);
  }
}
