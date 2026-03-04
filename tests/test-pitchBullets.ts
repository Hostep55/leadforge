import { generatePitchBullets } from "../src/lib/pitch/generatePitchBullets";

console.log("Testing Pitch Bullets Generator\n");

const testCases = [
  {
    name: "Business WITH website (should NOT say 'no website')",
    input: {
      business: {
        name: "Test Cafe",
        primaryType: "cafe",
        rating: 4.2,
        userRatingsTotal: 50,
      } as any,
      contacts: {
        websiteUrl: "https://testcafe.com",
        phone: "514-123-4567",
      } as any,
      websiteAudit: {
        reachable: true,
        https: true,
        hasViewportMeta: true,
        slowFlag: false,
        qualityScore: 85,
      } as any,
      contactMethod: "CALL" as const,
    },
  },
  {
    name: "Business WITHOUT website",
    input: {
      business: {
        name: "Test Plumber",
        primaryType: "plumber",
        rating: 4.0,
        userRatingsTotal: 10,
      } as any,
      contacts: {
        websiteUrl: null,
        phone: "514-123-4567",
      } as any,
      websiteAudit: null,
      contactMethod: "CALL" as const,
    },
  },
  {
    name: "Business with website but not mobile-friendly",
    input: {
      business: {
        name: "Test Dentist",
        primaryType: "dentist",
        rating: 4.5,
        userRatingsTotal: 100,
      } as any,
      contacts: {
        websiteUrl: "https://testdentist.com",
        email: "info@testdentist.com",
      } as any,
      websiteAudit: {
        reachable: true,
        https: true,
        hasViewportMeta: false,
        slowFlag: false,
        qualityScore: 55,
      } as any,
      contactMethod: "EMAIL" as const,
    },
  },
];

testCases.forEach((test, idx) => {
  console.log(`\n=== Test ${idx + 1}: ${test.name} ===`);
  const bullets = generatePitchBullets(test.input);
  
  console.log("1) PAIN:", bullets[0]);
  console.log("2) OUTCOME:", bullets[1]);
  console.log("3) OFFER:", bullets[2]);
  
  const hasWebsite = test.input.contacts?.websiteUrl;
  const mentionsNoWebsite = bullets.some(b => 
    b.toLowerCase().includes("no website") || 
    b.toLowerCase().includes("invisible online")
  );
  
  if (hasWebsite && mentionsNoWebsite) {
    console.log("\n✗ FAIL: Has website but bullets claim 'no website'");
  } else if (!hasWebsite && !mentionsNoWebsite) {
    console.log("\n⚠️  WARNING: No website but bullets don't mention it");
  } else {
    console.log("\n✓ PASS: Website status correctly reflected");
  }
});

// NEW Test: NO HARDCODED PERCENTAGES
console.log("\n\n=== Test 4: NO HARDCODED PERCENTAGES (credibility) ===");
const allBullets: string[] = [];
testCases.forEach((test) => {
  const bullets = generatePitchBullets(test.input);
  allBullets.push(...bullets);
});

const hasPercentages = allBullets.some((bullet) => bullet.includes("%"));

console.log(`Checking ${allBullets.length} bullets for '%' character...`);
if (hasPercentages) {
  console.log("\n✗ FAIL: Found hardcoded percentages:");
  allBullets.forEach((bullet, idx) => {
    if (bullet.includes("%")) {
      console.log(`  - Bullet ${idx + 1}: ${bullet}`);
    }
  });
} else {
  console.log("\n✓ PASS: No hardcoded percentages found");
  console.log("All bullets use soft language (many/most/a lot)");
}
