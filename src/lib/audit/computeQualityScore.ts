type AuditFlags = {
  reachable: boolean;
  https: boolean | null;
  hasViewportMeta: boolean | null;
  slowFlag: boolean | null;
};

/**
 * Computes a deterministic quality score (0-100) from audit flags.
 * 
 * Logic:
 * - Start at 100
 * - Unreachable site = 0 (fatal)
 * - Missing HTTPS = -15
 * - Not mobile-friendly = -15
 * - Slow loading = -20
 * - Clamp to 0..100
 */
export function computeQualityScore(flags: AuditFlags): number {
  if (!flags.reachable) {
    return 0; // Fatal: site is down
  }

  let score = 100;

  if (flags.https === false) {
    score -= 15;
  }

  if (flags.hasViewportMeta === false) {
    score -= 15;
  }

  if (flags.slowFlag === true) {
    score -= 20;
  }

  return Math.max(0, Math.min(100, score));
}
