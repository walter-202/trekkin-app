import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const rules = readFileSync("firestore.rules", "utf8");
const previewRule = rules.match(/function isValidRoutePreview\(data\) \{([\s\S]*?)\n    \}/)?.[1];

assert.ok(previewRule, "Firestore rules must define a bounded route preview contract");
assert.match(previewRule, /data\.version is int && data\.version == 1/);
assert.match(previewRule, /data\.encoding == 'polyline6'/);
assert.match(previewRule, /data\.polyline\.size\(\) <= 4096/);
assert.match(previewRule, /data\.pointCount >= 2 && data\.pointCount <= 200/);
assert.match(previewRule, /data\.bbox\.minLng <= data\.bbox\.maxLng/);
assert.match(previewRule, /data\.bbox\.minLat <= data\.bbox\.maxLat/);
assert.match(rules, /'preview' in data && isValidRoutePreview\(data\.preview\) && !\('waypoints' in data\)/);

// Security & schema hardening invariants
assert.doesNotMatch(rules, /wfernando\.aguilarm@gmail\.com/, "No hardcoded personal admin email in firestore.rules");
assert.match(rules, /allow get: if isOwner\(userId\) \|\| isAdmin\(\);/, "Users get restricted to owner or admin");
assert.match(rules, /allow list: if isAdmin\(\);/, "Users list restricted to admin");
assert.match(rules, /userId != request\.auth\.uid \|\|\s*\(incoming\(\)\.role == existing\(\)\.role &&\s*incoming\(\)\.isBlocked == existing\(\)\.isBlocked\)/, "Admins cannot self-block or self-change role");
assert.match(rules, /existing\(\)\.status in \['draft', 'rejected'\] &&\s*incoming\(\)\.status in \['draft', 'in_review'\]/, "Route creators cannot mutate or downgrade in_review/published routes");
assert.match(rules, /function isValidRouteArtifact[\s\S]*?data\.keys\(\)\.hasOnly\(\[[^\]]*'downloadUrl'[^\]]*\]\)/, "isValidRouteArtifact enforces allowed keys with hasOnly");
assert.match(rules, /data\.downloadUrl\.matches\('\^https:\/\//, "downloadUrl must use https://");
assert.match(rules, /coverImageUrl/, "Optional coverImageUrl allowed on routes");
assert.match(rules, /elevationGainM/, "Optional elevationGainM allowed on routes");
assert.match(rules, /isOfflineCached/, "Optional isOfflineCached allowed on routes");
assert.match(rules, /estimatedOfflineSizeMB/, "Optional estimatedOfflineSizeMB allowed on routes");
assert.match(rules, /startPoint/, "Optional startPoint validated on routes");
assert.match(rules, /endPoint/, "Optional endPoint validated on routes");
assert.match(rules, /data\.origin in \['route', 'plan', 'free'\]/, "Activity origin enum allowed on activities");
assert.doesNotMatch(rules, /Sin HU-09 no hay rol moderador/, "Stale Sin HU-09 comment removed");

console.log("Firestore rules: bounded preview, PII protection, anti-self-lockout, artifact hasOnly and route/activity schemas passed");
