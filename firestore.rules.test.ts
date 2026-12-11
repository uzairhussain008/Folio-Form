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

test('firestore.rules allows editor updates on bulk-imported articles with manuallyVerifiedUrls, sourceReferences, faqItems, supportingImages, and unsplashSearchTerms', () => {
  const extractKeyList = (marker: string): string[] => {
    const start = rulesContent.indexOf(marker);
    assert.ok(start !== -1, `Missing marker: ${marker}`);
    const end = rulesContent.indexOf('])', start);
    assert.ok(end !== -1, `Missing closing bracket for: ${marker}`);
    return [...rulesContent.slice(start, end).matchAll(/'([^']+)'/g)].map((m) => m[1]);
  };

  const hasAll = extractKeyList('function isValidArticle(data) {\n      return data.keys().hasAll([');
  const hasOnly = extractKeyList('&& data.keys().hasOnly([');
  const affectedHasOnly = extractKeyList('incoming().diff(existing()).affectedKeys().hasOnly([');

  const importedDocKeys = [
    'title', 'slug', 'subtitle', 'excerpt', 'introduction', 'bodyHtml',
    'coverImageUrl', 'coverImageAlt', 'coverImageCreditName', 'coverImageCreditUrl',
    'coverImageUnsplashUrl', 'coverImageWidth', 'coverImageHeight', 'supportingImages',
    'pinterestImageUrl', 'pinterestImageAlt', 'pinterestImageCreditName',
    'pinterestImageCreditUrl', 'pinterestImageUnsplashUrl',
    'pinterestTitle', 'pinterestDescription', 'pinterestKeywords', 'pinterestOverlayText',
    'categorySlug', 'subcategorySlug', 'tags', 'focusKeyword', 'secondaryKeywords', 'relatedTopics',
    'authorId', 'authorName', 'authorProfile', 'status', 'isFeatured', 'isEditorPick',
    'readingTimeMinutes', 'seoTitle', 'seoDescription', 'canonicalUrl',
    'ogTitle', 'ogDescription', 'ogImage', 'quickAnswer', 'keyTakeaways', 'faqItems',
    'sourceReferences', 'relatedArticleSlugs', 'relatedResourceSlugs', 'affiliateIds', 'schemaType',
    'searchIntent', 'researchSummary', 'outlinePlan', 'editorialReviewNotes',
    'aiAssistedDraft', 'showAdPlacements', 'flaggedBrokenUrls', 'manuallyVerifiedUrls', 'lastUrlCheckAt',
    'unsplashSearchTerms', 'publishedAt', 'createdAt', 'updatedAt',
  ];

  for (const requiredKey of hasAll) {
    assert.ok(importedDocKeys.includes(requiredKey), `Imported doc missing required key: ${requiredKey}`);
  }
  for (const key of importedDocKeys) {
    assert.ok(hasOnly.includes(key), `isValidArticle hasOnly missing key: ${key}`);
    if (key !== 'authorId' && key !== 'createdAt') {
      assert.ok(affectedHasOnly.includes(key), `allow update affectedKeys().hasOnly missing key: ${key}`);
    }
  }

  assert.match(rulesContent, /isValidSourceReferencesList\(items\)\s*\{[\s\S]*?items\.size\(\)\s*<=\s*10/);
  assert.match(rulesContent, /isValidFaqList\(items\)\s*\{[\s\S]*?items\.size\(\)\s*<=\s*12/);
  assert.match(rulesContent, /isValidTagsList\(tags\)\s*\{[\s\S]*?isValidStringList\(tags,\s*10,\s*60\)/);
  assert.match(rulesContent, /isValidSupportingImagesList\(items\)\s*\{[\s\S]*?items\.size\(\)\s*<=\s*6/);
  assert.match(rulesContent, /isValidManuallyVerifiedUrlsList\(items\)\s*\{[\s\S]*?items\.size\(\)\s*<=\s*50/);
  assert.match(rulesContent, /isValidFlaggedUrlsList\(items\)\s*\{[\s\S]*?items\.size\(\)\s*<=\s*50/);
  assert.ok(rulesContent.includes('isBootstrappedOwner()'));
});

test('firestore.rules allows public read and admin-only verified approved writes on publicAffiliates while keeping affiliateLinks admin-only', () => {
  assert.ok(blueprint.firestore['/publicAffiliates/{linkId}'], 'Blueprint missing /publicAffiliates/{linkId}');
  assert.ok(blueprint.entities.PublicAffiliate, 'Blueprint missing PublicAffiliate entity');

  assert.match(
    rulesContent,
    /match \/affiliateLinks\/\{linkId\}\s*\{[\s\S]*?allow get: if isValidId\(linkId\) && isAdmin\(\);[\s\S]*?allow list: if isBootstrappedOwner\(\);/,
  );

  const pubMatch = rulesContent.match(/match \/publicAffiliates\/\{linkId\}\s*\{([\s\S]*?)\n\s*\}/);
  assert.ok(pubMatch, 'Missing match /publicAffiliates/{linkId} block');
  const pubBlock = pubMatch[1];
  assert.ok(pubBlock.includes('allow get: if isValidId(linkId);'));
  assert.ok(pubBlock.includes('allow list: if true;'));
  assert.ok(!pubBlock.includes('get(') && !pubBlock.includes('exists('), 'publicAffiliates match block ok');
  assert.ok(pubBlock.includes('isValidPublicAffiliate(incoming())'));
  assert.ok(pubBlock.includes('isAdmin()'));
  assert.ok(pubBlock.includes('isApprovedSourceAffiliate(linkId, incoming().affiliateUrl)'));
  assert.ok(pubBlock.includes('allow delete: if isValidId(linkId) && isAdmin();'));

  const extractPubKeys = (marker: string): string[] => {
    const start = rulesContent.indexOf(marker);
    assert.ok(start !== -1, `Missing marker: ${marker}`);
    const end = rulesContent.indexOf('])', start);
    assert.ok(end !== -1, `Missing closing bracket for: ${marker}`);
    return [...rulesContent.slice(start, end).matchAll(/'([^']+)'/g)].map((m) => m[1]);
  };

  const expectedFields = [
    'merchant',
    'platform',
    'productName',
    'description',
    'ctaText',
    'affiliateUrl',
    'disclosure',
    'placement',
    'linkedArticleIds',
  ];
  const pubHasAll = extractPubKeys('function isValidPublicAffiliate(data) {\n      return data.keys().hasAll([');
  const pubHasOnlyStart = rulesContent.indexOf('&& data.keys().hasOnly([', rulesContent.indexOf('function isValidPublicAffiliate'));
  const pubHasOnlyEnd = rulesContent.indexOf('])', pubHasOnlyStart);
  const pubHasOnly = [...rulesContent.slice(pubHasOnlyStart, pubHasOnlyEnd).matchAll(/'([^']+)'/g)].map((m) => m[1]);

  assert.deepEqual(pubHasAll, expectedFields);
  assert.deepEqual(pubHasOnly, expectedFields);
  assert.ok(rulesContent.includes('isValidRealHttpsUrl(data.affiliateUrl)'));
  assert.ok(rulesContent.includes("get(/databases/$(database)/documents/affiliateLinks/$(linkId)).data.approvalStatus == 'approved'"));
});

test('firestore.rules permits bootstrapped verified owner updates on bulk-imported articles with status transitions and pending affiliateIds', () => {
  assert.match(
    rulesContent,
    /function isBootstrappedOwner\(\)\s*\{\s*return isVerified\(\) && request\.auth\.token\.email == 'uzairmohammad051@gmail\.com';\s*\}/,
  );
  assert.match(
    rulesContent,
    /match \/articles\/\{articleId\}[\s\S]*?allow update: if isValidId\(articleId\)\s*&& isValidArticle\(incoming\(\)\)\s*&& isAdmin\(\)\s*&& incoming\(\)\.authorId == existing\(\)\.authorId\s*&& incoming\(\)\.createdAt == existing\(\)\.createdAt\s*&& incoming\(\)\.updatedAt == request\.time/,
  );
  assert.ok(rulesContent.includes("data.publishedAt == null || data.publishedAt is timestamp || (data.publishedAt is string && data.publishedAt.size() <= 40)"));
  assert.ok(rulesContent.includes("data.readingTimeMinutes is number && data.readingTimeMinutes >= 1 && data.readingTimeMinutes <= 180"));
  assert.ok(rulesContent.includes("isValidUnsplashSearchTerms(data.unsplashSearchTerms)"));
});

test('firestore.rules validates optional pinterestDomainVerify on siteSettings in blueprint and update allowlist', () => {
  assert.ok(blueprint.entities.SiteSettings.properties.pinterestDomainVerify);
  assert.equal(blueprint.entities.SiteSettings.properties.pinterestDomainVerify.maxLength, 160);

  assert.match(
    rulesContent,
    /function isValidSiteSettings\(data\)[\s\S]*?'pinterestDomainVerify'[\s\S]*?!\('pinterestDomainVerify' in data\) \|\| \(data\.pinterestDomainVerify is string && data\.pinterestDomainVerify\.size\(\) <= 160\)/,
  );
  assert.match(
    rulesContent,
    /match \/siteSettings\/\{settingId\}[\s\S]*?affectedKeys\(\)\.hasOnly\([\s\S]*?'pinterestDomainVerify'[\s\S]*?\)/,
  );
});



