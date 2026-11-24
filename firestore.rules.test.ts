import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf-8');
const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf-8'),
);

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const collections = Object.keys(blueprint.firestore).map((p) => p.split('/')[1]);
  for (const col of collections) {
    assert.ok(
      rulesContent.includes(`match /${col}/`),
      `Missing match block for collection /${col}`,
    );
  }
});

test('firestore.rules enforces default deny, email_verified, and zero list get()/exists() calls', () => {
  assert.ok(rulesContent.includes('match /{document=**} {\n      allow read, write: if false;'));
  assert.ok(rulesContent.includes('request.auth.token.email_verified == true'));

  // Verify no allow list line invokes get( or exists(
  const listLines = rulesContent
    .split('\n')
    .filter((line) => line.trim().startsWith('allow list:'));
  assert.ok(listLines.length >= 10);
  for (const line of listLines) {
    assert.ok(!line.includes('get(') && !line.includes('exists('), `Cost violation in: ${line}`);
  }
});

test('firestore.rules keeps drafts, adminUsers, and affiliateLinks private from public reads', () => {
  assert.match(rulesContent, /match \/articles\/\{articleId\}[\s\S]*?existing\(\)\.status == 'published'/);
  assert.match(rulesContent, /match \/affiliateLinks\/\{linkId\}[\s\S]*?allow get: if isValidId\(linkId\) && isAdmin\(\);/);
  assert.match(rulesContent, /match \/adminUsers\/\{uid\}[\s\S]*?allow get: if isValidId\(uid\) && isVerified\(\) && \(request\.auth\.uid == uid \|\| isAdmin\(\)\);/);
});

test('firestore.rules restricts affiliate platforms to the 5 supported networks and blocks approved empty URLs', () => {
  assert.ok(!rulesContent.includes('CJ Affiliate'));
  assert.ok(rulesContent.includes("['Adobe', 'Elementor', 'Envato', 'ClickBank', 'Hostinger']"));
  assert.ok(rulesContent.includes("data.approvalStatus != 'approved' || (data.affiliateUrl.size() >= 8"));
  assert.ok(rulesContent.includes("'BlogPosting'"));
  assert.ok(rulesContent.includes('isValidManuallyVerifiedUrlsList'));
  assert.ok(rulesContent.includes("'manuallyVerifiedUrls'"));
});
