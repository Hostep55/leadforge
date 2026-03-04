import { getContactMethod } from "./getContactMethod";
import type { ContactMethod } from "./getContactMethod";

export { getContactMethod };
export type { ContactMethod };

// Legacy alias for backward compatibility
export const determineContactMethod = getContactMethod;

export function calculateOutreachReadiness(contactMethod: ContactMethod): number {
  switch (contactMethod) {
    case "EMAIL": return 3;
    case "DM": return 2;
    case "CALL": return 1;
    case "UNKNOWN": return 0;
  }
}
