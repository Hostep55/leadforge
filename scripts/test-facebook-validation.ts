// Test script to verify Facebook URL validation
import { cleanFacebookUrl } from '../src/lib/contacts/validateContacts';

const testCases = [
  // Should REJECT
  { url: 'https://facebook.com/p', expected: null, reason: 'short path (1 char)' },
  { url: 'https://www.facebook.com/p', expected: null, reason: 'short path with www' },
  { url: 'https://m.facebook.com/p', expected: null, reason: 'short path with m.' },
  { url: 'https://facebook.com/me', expected: null, reason: 'short path "me"' },
  { url: 'https://facebook.com/l', expected: null, reason: 'short path "l"' },
  { url: 'https://facebook.com/pg', expected: null, reason: 'short path "pg"' },
  { url: 'https://facebook.com/share', expected: null, reason: 'platform page "share"' },
  { url: 'https://facebook.com/sharer', expected: null, reason: 'platform page "sharer"' },
  { url: 'https://facebook.com/events', expected: null, reason: 'platform page "events"' },
  { url: 'https://facebook.com/2008', expected: null, reason: 'year path "2008"' },
  { url: 'https://facebook.com/profile.php', expected: null, reason: 'profile.php without id' },
  
  // Should PASS
  { url: 'https://facebook.com/lotuspalmmassage', expected: 'https://facebook.com/lotuspalmmassage', reason: 'valid page' },
  { url: 'https://facebook.com/BarHenriettaMileEnd', expected: 'https://facebook.com/BarHenriettaMileEnd', reason: 'valid page with caps' },
  { url: 'https://facebook.com/candynailbar', expected: 'https://facebook.com/candynailbar', reason: 'valid page' },
  { url: 'https://facebook.com/lnfshopmtl', expected: 'https://facebook.com/lnfshopmtl', reason: 'valid page' },
  { url: 'https://facebook.com/profile.php?id=123456', expected: 'https://facebook.com/profile.php?id=123456', reason: 'profile.php with id' },
];

console.log('Testing Facebook URL validation...\n');

let passed = 0;
let failed = 0;

for (const test of testCases) {
  const result = cleanFacebookUrl(test.url);
  const success = result === test.expected;
  
  if (success) {
    passed++;
    console.log(`✓ PASS: ${test.reason}`);
  } else {
    failed++;
    console.log(`✗ FAIL: ${test.reason}`);
    console.log(`  URL: ${test.url}`);
    console.log(`  Expected: ${test.expected}`);
    console.log(`  Got: ${result}`);
  }
}

console.log(`\n${passed} passed, ${failed} failed`);

if (failed === 0) {
  console.log('\n✓ All tests passed!');
  process.exit(0);
} else {
  console.log(`\n✗ ${failed} test(s) failed`);
  process.exit(1);
}
