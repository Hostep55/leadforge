import { computeQualityScore } from "../src/lib/audit/computeQualityScore";

console.log("Testing Quality Score Computation\n");

// Test 1: Perfect site
console.log("=== Test 1: Perfect site (all flags good) ===");
const perfect = computeQualityScore({
  reachable: true,
  https: true,
  hasViewportMeta: true,
  slowFlag: false,
});
console.log(`Score: ${perfect}`);
console.log(perfect === 100 ? "PASS" : "FAIL");

// Test 2: Unreachable site (fatal)
console.log("\n=== Test 2: Unreachable site (should return 0) ===");
const unreachable = computeQualityScore({
  reachable: false,
  https: true,
  hasViewportMeta: true,
  slowFlag: false,
});
console.log(`Score: ${unreachable}`);
console.log(unreachable === 0 ? "PASS" : "FAIL");

// Test 3: Slow site
console.log("\n=== Test 3: Slow site (slowFlag=true) ===");
const slow = computeQualityScore({
  reachable: true,
  https: true,
  hasViewportMeta: true,
  slowFlag: true,
});
console.log(`Score: ${slow}`);
console.log(`Expected: 80 (100 - 20), Got: ${slow}`);
console.log(slow === 80 ? "PASS" : "FAIL");

// Test 4: No HTTPS
console.log("\n=== Test 4: No HTTPS ===");
const noHttps = computeQualityScore({
  reachable: true,
  https: false,
  hasViewportMeta: true,
  slowFlag: false,
});
console.log(`Score: ${noHttps}`);
console.log(`Expected: 85 (100 - 15), Got: ${noHttps}`);
console.log(noHttps === 85 ? "PASS" : "FAIL");

// Test 5: Not mobile-friendly
console.log("\n=== Test 5: Not mobile-friendly ===");
const noMobile = computeQualityScore({
  reachable: true,
  https: true,
  hasViewportMeta: false,
  slowFlag: false,
});
console.log(`Score: ${noMobile}`);
console.log(`Expected: 85 (100 - 15), Got: ${noMobile}`);
console.log(noMobile === 85 ? "PASS" : "FAIL");

// Test 6: All problems (but reachable)
console.log("\n=== Test 6: All problems (no HTTPS, no mobile, slow) ===");
const allProblems = computeQualityScore({
  reachable: true,
  https: false,
  hasViewportMeta: false,
  slowFlag: true,
});
console.log(`Score: ${allProblems}`);
console.log(`Expected: 50 (100 - 15 - 15 - 20), Got: ${allProblems}`);
console.log(allProblems === 50 ? "PASS" : "FAIL");

// Test 7: Null flags should not crash
console.log("\n=== Test 7: Null flags (should handle gracefully) ===");
const nullFlags = computeQualityScore({
  reachable: true,
  https: null,
  hasViewportMeta: null,
  slowFlag: null,
});
console.log(`Score: ${nullFlags}`);
console.log(`Expected: 100 (nulls are not penalized), Got: ${nullFlags}`);
console.log(nullFlags === 100 ? "PASS" : "FAIL");

// Summary
console.log("\n=== SUMMARY ===");
const tests = [
  perfect === 100,
  unreachable === 0,
  slow === 80,
  noHttps === 85,
  noMobile === 85,
  allProblems === 50,
  nullFlags === 100,
];
const passed = tests.filter(Boolean).length;
console.log(`Passed: ${passed}/7 tests`);
if (passed === 7) {
  console.log("ALL TESTS PASSED");
} else {
  console.log("SOME TESTS FAILED");
}
