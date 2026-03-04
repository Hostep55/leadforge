import { validateContacts } from "./validateContacts";

export type ContactMethod = "EMAIL" | "DM" | "CALL" | "UNKNOWN";

type ContactInfo = {
  email?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  phone?: string | null;
  websiteUrl?: string | null;
};

function isNonEmpty(value?: string | null): boolean {
  return !!value && value.trim().length > 0;
}

export function getContactMethod(
  contacts: ContactInfo | null
): ContactMethod {
  if (!contacts) return "UNKNOWN";

  const validated = validateContacts(contacts, contacts.websiteUrl || null);

  if (isNonEmpty(validated.email)) return "EMAIL";
  if (isNonEmpty(validated.instagramUrl) || isNonEmpty(validated.facebookUrl)) {
    return "DM";
  }
  if (isNonEmpty(validated.phone)) return "CALL";

  return "UNKNOWN";
}
