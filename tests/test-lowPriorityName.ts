import { isLowPriority } from "../src/lib/google/isLowPriority";

console.log("Testing Low-Priority Detection with Name Fallback\n");

// Test 1: Type-based detection (should work as before)
console.log("=== Test 1: Type-based detection ===");
const test1 = isLowPriority({
  primaryType: "apartment_building",
  types: ["apartment_building", "establishment"],
  businessName: "Some Random Name",
});
console.log(`apartment_building type -> ${test1}`);
console.log(test1 ? "PASS" : "FAIL");

// Test 2: Name-based detection with generic types
console.log("\n=== Test 2: Name-based detection (apartments) ===");
const test2 = isLowPriority({
  primaryType: "unknown",
  types: ["establishment", "point_of_interest"],
  businessName: "Whitehall Apartments",
});
console.log(`"Whitehall Apartments" with generic types -> ${test2}`);
console.log(test2 ? "PASS" : "FAIL");

// Test 3: Name-based detection (condo)
console.log("\n=== Test 3: Name-based detection (condo) ===");
const test3 = isLowPriority({
  primaryType: "unknown",
  types: ["establishment", "point_of_interest"],
  businessName: "Le 4300 Condominium",
});
console.log(`"Le 4300 Condominium" with generic types -> ${test3}`);
console.log(test3 ? "PASS" : "FAIL");

// Test 4: Name-based detection (tower)
console.log("\n=== Test 4: Name-based detection (tower) ===");
const test4 = isLowPriority({
  primaryType: "unknown",
  types: ["establishment"],
  businessName: "Westmount Tower Residences",
});
console.log(`"Westmount Tower Residences" with generic types -> ${test4}`);
console.log(test4 ? "PASS" : "FAIL");

// Test 5: Clinic with generic types (should NOT be low priority)
console.log("\n=== Test 5: Clinic with generic types (should NOT flag) ===");
const test5 = isLowPriority({
  primaryType: "unknown",
  types: ["establishment", "point_of_interest"],
  businessName: "Roper Clinic",
});
console.log(`"Roper Clinic" with generic types -> ${test5}`);
console.log(!test5 ? "PASS" : "FAIL");

// Test 6: Business with specific type (should NOT use name fallback)
console.log("\n=== Test 6: Specific type (should NOT use name fallback) ===");
const test6 = isLowPriority({
  primaryType: "doctor",
  types: ["doctor", "health", "establishment"],
  businessName: "Tower Medical Center",
});
console.log(`"Tower Medical Center" with doctor type -> ${test6}`);
console.log(!test6 ? "PASS" : "FAIL");

// Test 7: French keywords (résidence)
console.log("\n=== Test 7: French keyword (résidence) ===");
const test7 = isLowPriority({
  primaryType: "unknown",
  types: ["establishment"],
  businessName: "Les Résidences du Parc",
});
console.log(`"Les Résidences du Parc" with generic types -> ${test7}`);
console.log(test7 ? "PASS" : "FAIL");

// Test 8: French keywords (immeuble)
console.log("\n=== Test 8: French keyword (immeuble) ===");
const test8 = isLowPriority({
  primaryType: "unknown",
  types: ["establishment"],
  businessName: "Immeuble Westmount",
});
console.log(`"Immeuble Westmount" with generic types -> ${test8}`);
console.log(test8 ? "PASS" : "FAIL");

// Summary
console.log("\n=== SUMMARY ===");
const passed = [test1, test2, test3, test4, !test5, !test6, test7, test8].filter(Boolean).length;
console.log(`Passed: ${passed}/8 tests`);
if (passed === 8) {
  console.log("ALL TESTS PASSED");
} else {
  console.log("SOME TESTS FAILED");
}
