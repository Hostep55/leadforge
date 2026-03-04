# Pre-Filter Implementation Summary

## Overview

Added a pre-filtering step between Nearby Search and Place Details API calls to reduce API costs and eliminate junk results at the source.

## Changes Made

### 1. Database Schema (prisma/schema.prisma)

Added two new JSON fields to the Scan model:
- `preFilterJson`: Stores filtering statistics (original count, filtered count, and breakdown by filter type)
- `filteredOutJson`: Stores details of filtered-out places (place_id, name, and reason)

Migration applied: `20260206173727_add_prefilter_fields`

### 2. Pre-Filter Function (src/lib/google/placesSearch.ts)

Added `preFilterResults()` function that applies three filters in order:

#### Filter 1: By Google Place Types
Removes any result whose `types` array contains any of these 32 excluded types:
- Transit/Infrastructure: parking, atm, bank, gas_station, post_office, transit_station, train_station, bus_station, subway_station, airport
- Public Services: school, university, library, church, mosque, synagogue, cemetery, hospital, fire_station, police, city_hall, local_government_office, courthouse, embassy
- Low-Value Retail: shopping_mall, department_store, supermarket, grocery_or_supermarket, convenience_store, storage, self_storage, lodging

#### Filter 2: By Business Name Keywords
Removes results whose name (case-insensitive) contains any of these keywords:

Known Chains:
- mcdonald, tim hortons, starbucks, subway, burger king, wendy, a&w, pizza pizza, st-hubert, harvey's, couche-tard, dépanneur/depanneur
- jean coutu, pharmaprix, shoppers drug, dollarama, walmart, costco, maxi, iga extra, metro plus, provigo, loblaws
- canadian tire, home depot, rona, réno-dépôt, best buy
- bell canada, rogers, vidéotron
- desjardins, td bank, rbc, bmo, scotiabank, national bank

Low-Priority Keywords:
- apartments, apartment, condos, condo, condominiums, résidence/residence, résidences, habitation, habitations, logement, logements
- stationnement, parking, storage, entreposage
- tour, tours, building, plaza, centre commercial, mall
- école, school, church, église, mosquée, synagogue
- garderie, daycare, cpé, cpe

#### Filter 3: Early Duplicate Detection
Removes results with duplicate names (case-insensitive, trimmed). Keeps only the first occurrence.

### 3. Scan Pipeline Integration (src/lib/scans/runner.ts)

Modified the scan runner to:
1. Call `nearbySearch()` to get raw candidates
2. Apply `preFilterResults()` before calling Place Details API
3. Store pre-filter stats and filtered-out records in the Scan record
4. Only call Place Details API for filtered candidates

The integration logs:
- `[runScan] Found raw candidates: X`
- `Pre-filter: X → Y (removed N by types, N by name, N as duplicates)`
- `[runScan] After pre-filter: Y`

## Type Exports

Added new types for better type safety:
- `PreFilterStats`: Statistics about filtering results
- `FilteredOutRecord`: Record of a filtered-out place

## Testing

Created and verified a standalone test that confirms:
- 8 mock businesses → 2 remaining
- 3 removed by types (bank, parking, lodging)
- 2 removed by name (McDonald's, Tim Hortons)
- 1 removed as duplicate (duplicate business name)

## Expected Impact

For a scan of "Westmount, Montreal" radius 1500m with no keyword:
- Expected to eliminate at least 30% of results before reaching Place Details API
- Reduces API costs significantly
- Eliminates junk at the source (banks, ATMs, transit stations, big chains, residential buildings, etc.)

## Data Tracking

All filtering decisions are:
1. Logged to console during scan execution
2. Stored in `Scan.preFilterJson` for analytics
3. Tracked individually in `Scan.filteredOutJson` for audit/review

This allows for:
- Monitoring false positives
- Adjusting filter rules based on real data
- Reporting on cost savings
