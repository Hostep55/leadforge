import { findDuplicates, selectCanonical } from "../src/lib/dedupe/findDuplicates";

console.log("Testing Duplicate Detection\n");

const mockResults = [
  {
    id: "lead-1",
    business: {
      id: "biz-1",
      name: "Roper Clinic",
      addressText: "123 Main St",
      lat: 45.48,
      lng: -73.59,
      userRatingsTotal: 20,
    },
    contacts: {
      phone: "(514) 937-8000",
      websiteUrl: null,
    },
    leadScore: {
      score: 75,
      confidenceScore: 60,
    },
  },
  {
    id: "lead-2",
    business: {
      id: "biz-2",
      name: "Dr Roper - Roper Clinic",
      addressText: "123 Main St",
      lat: 45.48,
      lng: -73.59,
      userRatingsTotal: 5,
    },
    contacts: {
      phone: "514-937-8000",
      websiteUrl: null,
    },
    leadScore: {
      score: 70,
      confidenceScore: 50,
    },
  },
  {
    id: "lead-3",
    business: {
      id: "biz-3",
      name: "Test Cafe",
      addressText: "456 Other St",
      lat: 45.50,
      lng: -73.60,
      userRatingsTotal: 50,
    },
    contacts: {
      phone: "(514) 123-4567",
      websiteUrl: "https://testcafe.com",
    },
    leadScore: {
      score: 60,
      confidenceScore: 80,
    },
  },
  {
    id: "lead-4",
    business: {
      id: "biz-4",
      name: "Test Cafe Downtown",
      addressText: "456 Other St",
      lat: 45.50,
      lng: -73.60,
      userRatingsTotal: 30,
    },
    contacts: {
      phone: null,
      websiteUrl: "https://www.testcafe.com",
    },
    leadScore: {
      score: 55,
      confidenceScore: 70,
    },
  },
] as any;

console.log("=== Finding Duplicates ===");
const groups = findDuplicates(mockResults);

console.log(`Found ${groups.length} duplicate groups\n`);

groups.forEach((group, idx) => {
  console.log(`Group ${idx + 1}:`);
  console.log(`  Canonical: ${group.canonicalId}`);
  console.log(`  Duplicates: ${group.duplicateIds.join(", ")}`);
  console.log(`  Reason: ${group.reason}`);
  console.log();
});

console.log("=== Testing Canonical Selection ===");
const ropers = [mockResults[0], mockResults[1]];
const canonicalRoper = selectCanonical(ropers);
console.log(`Canonical Roper: ${canonicalRoper} (should be lead-1 with score 75)`);

if (canonicalRoper === "lead-1") {
  console.log("✓ PASS: Canonical selection correct");
} else {
  console.log("✗ FAIL: Expected lead-1");
}

console.log("\nExpected groups:");
console.log("1. Roper Clinic duplicates (same phone)");
console.log("2. Test Cafe duplicates (same website host)");

if (groups.length === 2) {
  console.log("\n✓ PASS: Found expected number of groups");
} else {
  console.log(`\n✗ FAIL: Expected 2 groups, got ${groups.length}`);
}
