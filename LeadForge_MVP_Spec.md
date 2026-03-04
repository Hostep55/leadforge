# LeadForge — MVP Spec (Cursor Prompt)

You are Cursor acting as a senior full-stack engineer. Build an MVP web app called **“LeadForge”** for personal local lead generation in Montreal. The app finds businesses in a radius around a location (address/neighborhood or coordinates), audits their website quality, extracts contact channels, generates a high-converting demo landing page link, and ranks prospects with an explainable Lead Score (0–100). This is single-user local (no auth).

---

## NON-NEGOTIABLES / COMPLIANCE

- Do NOT scrape Google Maps or any Google consumer UI.
- Use OpenStreetMap data via Overpass API to discover businesses.
- Use Nominatim (OSM geocoder) to turn “neighborhood/address” into coordinates.
- Be respectful: cache, rate-limit, exponential backoff; add a descriptive User-Agent for Overpass/Nominatim.
- When fetching a business website for contact extraction / audit, keep it lightweight:
  - obey timeouts, concurrency limits, and robots.txt best-effort (at least do not hammer; optionally check robots).
  - fetch only a couple pages max (home + /contact if found).

---

## PRODUCT GOAL (MVP)

I want to contact businesses via email/social and share a demo landing page link. I will NOT visit them physically.  
The most important thing is filtering and ranking high-probability buyers so I don’t waste time.

---

## INPUTS

- Search by either:
  1) Address/neighborhood string (default city Montreal) + radius in meters, OR  
  2) Latitude/longitude + radius in meters
- Optional: category/keyword filter (e.g., “physio”, “barber”, “plumber”).
- Optional: “strict Montreal only” toggle (default ON).

---

## OUTPUTS

- Ranked list of businesses (highest Lead Score first).
- Each business shows:
  - name, category, address, distance
  - website status (none / exists / low-quality flags)
  - contact channels found (email, Instagram, Facebook, phone)
  - “Pitch angle” suggestions (e.g., “No website”, “No HTTPS”, “Mobile issues”, “Slow site”, “No clear CTA”)
  - “Explain score” breakdown (human-readable)
  - “Open demo landing” button (public link)
  - “Save prospect” and notes (status: new/contacted/follow-up/won/lost)

---

## TECH STACK (keep it simple, maintainable)

- Next.js 14+ (App Router) + TypeScript
- TailwindCSS + shadcn/ui for UI components
- Postgres + Prisma ORM
- No Redis, no complex queues. Use an in-process job runner with concurrency control (p-limit) and persist progress in DB.

---

## PAGES / UI

### 1) `/` (Search)
- Form:
  - location input (address/neighborhood) OR lat/lng
  - radius
  - keyword/category
  - “Run scan” button
- Show recent scans list.

### 2) `/scans/[id]`
- Shows scan progress: queued/running/done/error.
- Shows results table with filters:
  - min score, has website, has email, has social, category, “independent only”
- Sort options: score desc, distance asc.

### 3) `/prospects`
- Saved prospects with status + notes + last contacted date.
- Quick export to CSV.

### 4) `/demo/[demoId]`
- Public demo landing page per business (no login required to view)
- Looks polished with template matching business type.

---

## CORE DATA SOURCES (OSM)

- Use Overpass to search within radius around a point.
- Include nodes/ways/relations for commercial/service POIs:
  - amenity, shop, tourism, healthcare, office, craft, leisure, man_made where relevant
- Extract these tags when available:
  - name
  - addr:* (street, housenumber, postcode, city)
  - opening_hours
  - phone / contact:phone
  - email / contact:email
  - website / contact:website
  - facebook / contact:facebook
  - instagram / contact:instagram
  - brand, operator (for chain detection)
  - cuisine (restaurants), healthcare specialties, etc.

---

## WEB AUDIT (“auditoría web”)

For businesses with a websiteUrl, compute `WebsiteSignals`:

- reachable: boolean (HEAD/GET with timeout)
- finalUrl (after redirects)
- https: boolean
- hasViewportMeta: boolean (search HTML)
- pageBytes: number (size of HTML response)
- ttfbMs: number (time to first byte)
- slowFlag: boolean if ttfbMs > threshold OR pageBytes > threshold
- notes array (e.g., “No HTTPS”, “No viewport”, “Very slow”, “Unreachable”)

---

## CONTACT RESOLUTION

- Prefer OSM tags first (email/social).
- If missing, fetch the website home page HTML and extract:
  - `mailto:` emails
  - Instagram/Facebook links
- If none found, try one more page:
  - detect “contact” link (href contains: `contact`, `contactez`, `contact-us`, `nous-joindre`) and fetch it once.
- Store contactSources (OSM vs website) for transparency.

---

## LEAD SCORING (0–100) + EXPLAINABILITY

Implement deterministic scoring with these weights and rules:

### A) Web presence (max +40)
- If no websiteUrl from OSM AND not found on site crawl: +40
- Else: +0

### B) Website audit quality (max +25; only if website exists)
- If unreachable: +15
- If not https: +10
- If no viewport meta: +8
- If slowFlag: +7  
Cap B at 25 total.

### C) Contactability (max +20)
- If email found: +12
- If instagram or facebook found: +8  
Cap C at 20.

### D) SMB vs Chain penalty (0 or −25)
Apply −25 if chain/franchise likely:
- If brand/operator tags exist OR name matches a known chain list OR repeated identical names in scan area above a threshold.  
(Implement simple heuristics; keep it explainable.)

### E) OSM completeness (max +10)
+10 if has address + opening_hours + phone (any contact:phone accepted).

### F) Niche multiplier (applies to subtotal)

Define niche tiers and multipliers:

- Tier A ×1.2:
  - plumbing, electrician, HVAC, locksmith, roofing, pest control, snow removal
  - physiotherapy, chiropractic, massage clinic, dental (small/medium), podiatry
  - medspa/aesthetics/laser clinic, premium salon/barber

- Tier B ×1.05:
  - renovation contractors, flooring, kitchen/bath, windows/doors, landscaping
  - accounting/bookkeeping, notary, boutique law, mortgage broker, insurance broker
  - pet grooming, small vet clinics

- Tier C ×0.9:
  - restaurants/cafés (unless clearly premium—ignore premium detection in MVP)

- Default ×0.8 for unknown categories

Compute:

- subtotal = A + B + C + E + penalty
- score = clamp( round( subtotal * multiplier ), 0, 100 )

Explain Score:
- Return a list of human-readable reasons with point deltas and multiplier used.
- Also output a “Pitch Angle” string based on top reasons:
  - No website -> “Offer a fast, modern one-page site + clear CTA”
  - No HTTPS -> “Security/credibility upgrade”
  - No viewport -> “Mobile conversion fix”
  - Slow -> “Speed + SEO basics”
  - Low contactability -> “Add lead capture + contact options”

---

## DEMO LANDING GENERATOR (polished but safe)

Goal: produce a shareable demo page link that looks tailored by niche WITHOUT using copyrighted images from the business.

Approach:
- Use template-driven design (6 templates) + content personalization:
  - Home Services
  - Health Clinic
  - Beauty / Aesthetics
  - Contractor / Renovation
  - Professional Services
  - Restaurant / Café
- Each template defines:
  - layout sections (hero, services, trust badges, area served, hours, CTA, footer)
  - typography pair (choose from 2–3 Google Fonts total; keep minimal)
  - color palette (predefined per template)
- Images:
  - Use included local “royalty-free placeholders” in `/public/stock` (simple abstract gradients / SVG illustrations).
  - Do NOT automatically copy the business’s photos.
  - Optionally show a “Replace with your photos” placeholder section.
- Copy:
  - Generate service bullet points based on OSM category.
  - Use location (“Serving Montreal / <neighborhood>”) and CTA (Call/Email).
  - If no phone/email, show generic “Request a quote” form (stores submissions locally for MVP).

Demo link:
- `/demo/[demoId]` is public.
- Each scan result can create a demo record; “Open demo” button opens it.

---

## DATABASE (Prisma models)

- Scan:
  - id, createdAt, locationQuery, lat, lng, radiusM, keyword, status, progressJson, error
- Business:
  - id, osmType (node/way/relation), osmId, name, lat, lng, tagsJson, category, addressText, distanceM
- WebsiteAudit:
  - id, businessId, checkedAt, reachable, finalUrl, https, hasViewportMeta, pageBytes, ttfbMs, slowFlag, notesJson
- Contacts:
  - id, businessId, email, phone, instagramUrl, facebookUrl, sourcesJson
- LeadScore:
  - id, scanId, businessId, score, multiplier, breakdownJson, pitchAngle
- Prospect:
  - id, businessId, status, notes, createdAt, updatedAt, lastContactedAt
- DemoLanding:
  - id, businessId, templateKey, publicSlug, generatedAt, contentJson (copy, palette, fontKey)

---

## SCAN PIPELINE (in-process, persisted)

When “Run scan”:

1) Geocode if needed (Nominatim) -> lat/lng.
2) Overpass query for POIs within radius.
3) Normalize/dedupe (osmType+osmId unique).
4) Upsert businesses in DB.
5) For each business:
   - Resolve contacts (OSM tags first, then website crawl if website exists).
   - Run website audit (if website exists).
   - Compute lead score + breakdown; save.
6) Mark scan done.

Performance/safety:
- Concurrency limit for website fetches (e.g., 3–5).
- Timeouts everywhere (e.g., 8–10 seconds).
- Cache:
  - Nominatim results by query string.
  - Overpass results by (lat,lng,radius,keyword) hash for a short TTL in DB (no Redis).
- Provide a “Mock mode” that uses fixtures so the app runs without network.

---

## IMPLEMENTATION PLAN (build in this order)

1) Scaffold Next.js app + Tailwind + shadcn/ui
2) Prisma schema + migrations + Docker Compose (Postgres)
3) Nominatim geocoder module with caching
4) Overpass client + query builder for radius search + normalization
5) Scan creation + progress persistence
6) WebsiteAudit + Contacts resolver modules
7) Lead scoring module + explainability
8) UI: scans list, results table, filters, business drawer
9) Prospect saving + CSV export
10) Demo landing templates + public demo route

---

## DELIVERABLES

- Full working repo with:
  - docker-compose.yml for Postgres
  - prisma schema + migrations
  - .env.example
  - README with setup + usage
  - Mock fixtures to demo without network
- Clean code:
  - zod validation for inputs
  - typed modules
  - structured error handling
  - no overengineering

---

## OUTPUT FORMAT FROM CURSOR

- Print the full project tree.
- Then provide the key files with complete code.
- Ensure “pnpm dev” runs and scanning works (mock mode if no network).
- Include clear instructions to switch mock mode off and run real scans.

---

Now implement the MVP exactly as specified.
