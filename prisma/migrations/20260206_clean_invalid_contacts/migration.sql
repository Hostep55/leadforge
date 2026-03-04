-- Clean invalid Facebook URLs
UPDATE "Contacts"
SET "facebookUrl" = NULL
WHERE "facebookUrl" IS NOT NULL
  AND (
    "facebookUrl" LIKE '%facebook.com/tr%'
    OR "facebookUrl" LIKE '%facebook.com/share%'
    OR "facebookUrl" LIKE '%facebook.com/sharer%'
    OR "facebookUrl" LIKE '%facebook.com/dialog%'
    OR "facebookUrl" LIKE '%facebook.com/plugins%'
    OR "facebookUrl" LIKE '%facebook.com/people%'
    OR "facebookUrl" LIKE '%facebook.com/2008%'
    OR "facebookUrl" LIKE '%facebook.com/2009%'
    OR "facebookUrl" LIKE '%facebook.com/2010%'
    OR "facebookUrl" LIKE '%facebook.com/2011%'
    OR "facebookUrl" LIKE '%facebook.com/2012%'
    OR ("facebookUrl" LIKE '%facebook.com/profile.php%' AND "facebookUrl" NOT LIKE '%?id=%')
  );

-- Clean placeholder emails
UPDATE "Contacts"
SET "email" = NULL
WHERE LOWER("email") IN (
  'info@monsite.fr',
  'info@monsite.com',
  'info@mysite.com',
  'email@example.com',
  'your@email.com',
  'name@domain.com',
  'info@yoursite.com',
  'test@test.com',
  'admin@example.com',
  'contact@monsite.fr',
  'contact@mysite.com'
);

-- Clean social media URLs stored as websiteUrl
UPDATE "Contacts"
SET "websiteUrl" = NULL
WHERE "websiteUrl" IS NOT NULL
  AND (
    "websiteUrl" LIKE '%instagram.com%'
    OR "websiteUrl" LIKE '%facebook.com%'
    OR "websiteUrl" LIKE '%twitter.com%'
    OR "websiteUrl" LIKE '%x.com%'
    OR "websiteUrl" LIKE '%tiktok.com%'
    OR "websiteUrl" LIKE '%linkedin.com%'
    OR "websiteUrl" LIKE '%youtube.com%'
  );
