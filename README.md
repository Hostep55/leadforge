# LeadForge MVP

LeadForge is a local lead generation MVP for Montreal. It uses Google Maps Platform to find businesses, audits websites, extracts contacts, and ranks prospects with an explainable lead score.

## Requirements

- Node.js 18+
- Postgres running locally
- Google Maps API key with Places API (New) and Geocoding API enabled

## Setup

1. Install dependencies:

```bash
npm install
```

2. Get a Google Maps API key:

   - Go to https://console.cloud.google.com/
   - Create a new project or select an existing one
   - Enable these APIs:
     - Places API (New)
     - Geocoding API
   - Create an API key in "Credentials"
   - (Optional but recommended) Restrict the key to your server IP

3. Configure environment variables:

```bash
cp .env.example .env
```

Update `.env`:
- Set `DATABASE_URL` to your local Postgres connection string
- Set `GOOGLE_MAPS_API_KEY` to your Google API key from step 2
- Set `MOCK_MODE=false` to use real data (or `true` to test without API calls)

4. Run Prisma to set up database:

```bash
npx prisma db push
```

5. Start the dev server:

```bash
npm run dev
```

Open http://localhost:3000 (or the port shown in terminal).

## Features

- **Business Search**: Uses Google Places API to find real local businesses
- **Geocoding**: Converts addresses to coordinates automatically
- **Website Audit**: Checks HTTPS, mobile responsiveness, load time
- **Contact Extraction**: Finds emails, social media, phone numbers
- **Lead Scoring**: Ranks prospects 0-100 with explainable breakdown based on:
  - Website quality
  - Google ratings & review count
  - Contactability
  - Business size (targets SMBs, penalizes chains)
  - Niche multipliers for high-value industries
- **Demo Landing Pages**: Generates tailored landing page demos per business
- **Prospect Management**: Save, track status, and export to CSV
- **Smart Caching**: All API responses cached to minimize costs

## Cost Control

- Geocoding results cached for 7 days
- Place search results cached for 24 hours
- Place details cached for 7 days
- Max 120 places per scan
- Max 3 pages of results per search
- Concurrent request limiting

## API Costs (Google Maps Platform)

- Places Nearby Search: ~$0.032 per request
- Place Details: ~$0.017 per request (uses field masks to minimize cost)
- Geocoding: ~$0.005 per request

Typical scan cost: $1-3 depending on results (cached scans are free)

## Mock Mode

Set `MOCK_MODE=true` in `.env` to test without API calls. Uses fixtures that simulate Google responses.

## API overview

- `POST /api/scans` - Create a new scan with location/radius/keyword
- `GET /api/scans` - List recent scans
- `GET /api/scans/:id` - Get scan results with lead scores
- `GET /api/prospects` - List saved prospects
- `POST /api/prospects` - Save a business as prospect
