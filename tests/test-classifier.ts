import { classifyBusinessType } from "../src/lib/google/typeClassifier";

console.log("Testing Type Classifier\n");

const testCases = [
  {
    name: "Plumber",
    types: ["establishment", "plumber", "point_of_interest"],
  },
  {
    name: "Convenience Store",
    types: ["establishment", "convenience_store", "store"],
  },
  {
    name: "Doctor",
    types: ["doctor", "health", "establishment"],
  },
  {
    name: "Generic Establishment",
    types: ["establishment", "point_of_interest"],
  },
  {
    name: "Real Estate",
    types: ["real_estate_agency", "establishment"],
  },
  {
    name: "Restaurant",
    types: ["restaurant", "food", "establishment"],
  },
];

testCases.forEach((test) => {
  const result = classifyBusinessType(test.types);
  console.log(`${test.name}:`);
  console.log(`  Primary Type: ${result.primaryType}`);
  console.log(`  Tier: ${result.nicheTier}`);
  console.log(`  Multiplier: ${result.nicheMultiplier}x`);
  console.log(`  Labels: ${result.labels.join(", ")}`);
  console.log();
});
