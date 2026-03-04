import { getContactMethod } from "../src/lib/contacts/getContactMethod";

console.log("Testing Contact Method Detection\n");

const testCases = [
  {
    name: "Phone only (non-empty)",
    input: { phone: "+1 514-123-4567" },
    expected: "CALL",
  },
  {
    name: "Phone with whitespace only",
    input: { phone: "   " },
    expected: "UNKNOWN",
  },
  {
    name: "Empty phone string",
    input: { phone: "" },
    expected: "UNKNOWN",
  },
  {
    name: "Email present",
    input: { email: "test@example.com", phone: "+1 514-123-4567" },
    expected: "EMAIL",
  },
  {
    name: "Instagram only",
    input: { instagramUrl: "https://instagram.com/test" },
    expected: "DM",
  },
  {
    name: "Facebook only",
    input: { facebookUrl: "https://facebook.com/test" },
    expected: "DM",
  },
  {
    name: "Phone after email/social check",
    input: { phone: "+1 514-123-4567" },
    expected: "CALL",
  },
  {
    name: "Null contacts",
    input: null,
    expected: "UNKNOWN",
  },
  {
    name: "Empty object",
    input: {},
    expected: "UNKNOWN",
  },
];

let passed = 0;
let failed = 0;

testCases.forEach((test) => {
  const result = getContactMethod(test.input as any);
  const success = result === test.expected;
  
  if (success) {
    console.log(`PASS ${test.name}: ${result}`);
    passed++;
  } else {
    console.log(`FAIL ${test.name}: Expected ${test.expected}, got ${result}`);
    failed++;
  }
});

console.log(`\n${passed} passed, ${failed} failed`);

if (failed > 0) {
  process.exit(1);
}
