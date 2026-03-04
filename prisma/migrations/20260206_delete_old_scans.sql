-- Delete all existing scans and their related data
-- This will cascade delete: LeadScore, and through Business cascade: Contacts, WebsiteAudit
DELETE FROM "Scan";

-- Optional: Also clean up orphaned PlacesSearchCache and PlaceDetailsCache if needed
-- DELETE FROM "PlacesSearchCache";
-- DELETE FROM "PlaceDetailsCache";
