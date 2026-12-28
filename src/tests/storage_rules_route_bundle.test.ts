import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const rules = readFileSync("storage.rules", "utf8");
// Firebase wildcards must occupy a full path segment. "v{version}" fails the compiler.
assert.ok(rules.includes("match /routes/{routeId}/{version}/{fileName}"));
assert.equal(rules.split("version.matches('^v[1-9][0-9]*$')").length - 1, 3);
assert.match(rules, /routeDoc\(routeId\)\.data\.status == 'published'/);
assert.match(rules, /routeDoc\(routeId\)\.data\.isPrivate != true/);
assert.match(rules, /routeDoc\(routeId\)\.data\.creatorId == request\.auth\.uid/);
assert.match(rules, /allow create, update: if validRouteArtifactWrite/);
assert.match(rules, /allow delete: if isAdmin\(\).*version\.matches/);
const deleteRule = rules.match(/allow delete: if isAdmin\(\)[^;]+;/)?.[0] ?? "";
assert.doesNotMatch(deleteRule, /request\.resource/);
assert.match(rules, /request\.resource\.contentType == 'application\/gpx\+xml'/);
assert.match(rules, /request\.resource\.contentType == 'application\/vnd\.pmtiles'/);
assert.match(rules, /request\.resource\.size > 0/);
assert.doesNotMatch(rules, /\/databases\/\(default\)\//, "storage.rules must target the named Firestore database");
assert.match(rules, /\/databases\/ai-studio-trekkingbolivia-1ecbcee3-c0a9-40f1-afd9-79c9d37c0926\/documents\/users\//, "isAdmin must query named Firestore DB");
assert.match(rules, /\/databases\/ai-studio-trekkingbolivia-1ecbcee3-c0a9-40f1-afd9-79c9d37c0926\/documents\/routes\//, "routeDoc must query named Firestore DB");
assert.doesNotMatch(rules, /wfernando\.aguilarm@gmail\.com/, "No hardcoded personal admin email in storage.rules");
console.log("Storage route bundle rules: named DB, no hardcoded email, published/private read and safe admin write/delete contract passed");
