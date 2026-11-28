import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  cert,
  getApp as getAdminApp,
  getApps as getAdminApps,
  initializeApp as initializeAdminApp,
  type App as AdminApp,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore, type Firestore as AdminFirestore } from 'firebase-admin/firestore';
import type {
  AffiliateApprovalStatus,
  AffiliateLinkRecord,
  AffiliatePlacement,
  AffiliatePlatform,
  ArticleRecord,
  CategoryRecord,
  PublicAffiliateRecommendation,
  PublicSitePayload,
  RedirectRecord,
  ResourceRecord,
  SiteSettingsRecord,
  UnsplashCandidate,
  UnsplashSearchResultPayload,
} from './src/lib/contentTypes.ts';
import {
  mergeApprovedSupportingMedia,
  toPublicAffiliateRecommendation,
} from './src/lib/editorial.ts';
import {
  normalizeUnsplashSearchQuery,
} from './src/lib/unsplash.ts';
import {
  approveAffiliateByMerchantAndProductServer,
  autoApproveArticleImagesServer,
  executeServerBulkImport,
  fetchUnsplashOrientationPhotosCached,
  markUrlManuallyVerifiedServer,
  publishSelectedArticlesServer,
  recheckArticleUrlsServer,
  UNSPLASH_CACHE_TTL_MS,
  unsplashCombinedSearchCache,
} from './src/lib/serverBulkImport.ts';
import {
  loadActiveRedirectsFromFirestore,
  loadPublicSiteFromFirestore,
  mapArticleDoc,
  mapCategoryDoc,
  mapPublicMediaDoc,
  mapResourceDoc,
  mapSiteSettingsDoc,
} from './src/lib/firestorePublic.ts';
import { buildSiteConfigFromSettings } from './src/lib/staticSiteGenerator.ts';
import {
  matchRoute,
  normalizePathname,
  parsePageNumberFromSearch,
} from './src/lib/router.ts';
import {
  buildRobotsTxt,
  buildSitemapXml,
  renderSeoHeadTags,
  resolvePageSeoMeta,
} from './src/lib/seo.ts';
import { buildJsonLdGraphForRoute } from './src/lib/schema.ts';
import { escapeAttr, isSafeUrl } from './src/lib/sanitize.ts';
import { isSafePublicHttpsUrl } from './src/lib/bulkImport.ts';
import { App } from './src/App.tsx';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = IS_PROD ? Number(process.env.PORT || 3000) : 3000;

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  apiKey?: string;
}

function readFirebaseAppletConfig(): FirebaseAppletConfig {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf-8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

function initFirebaseAdmin(): { app: AdminApp; db: AdminFirestore } | null {
  try {
    const cfg = readFirebaseAppletConfig();
    if (!cfg.projectId || cfg.projectId === 'remixed-project-id') {
      return null;
    }

    let app: AdminApp;
    if (getAdminApps().length > 0) {
      app = getAdminApp();
    } else {
      const rawSecret = (
        process.env.FIREBASE_SERVICE_ACCOUNT ||
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
        ''
      ).trim();

      if (rawSecret) {
        try {
          const parsed = JSON.parse(rawSecret) as ServiceAccount;
          app = initializeAdminApp({
            credential: cert(parsed),
            projectId: cfg.projectId,
          });
        } catch (secretErr) {
          console.error(
            'Invalid FIREBASE_SERVICE_ACCOUNT JSON; falling back to default credentials:',
            secretErr instanceof Error ? secretErr.message : String(secretErr),
          );
          app = initializeAdminApp({
            projectId: cfg.projectId,
          });
        }
      } else {
        app = initializeAdminApp({
          projectId: cfg.projectId,
        });
      }
    }

    const dbId = cfg.firestoreDatabaseId;
    const db =
      dbId && dbId !== '(default)' && dbId !== 'remixed-firestore-database-id'
        ? getAdminFirestore(app, dbId)
        : getAdminFirestore(app);

    return { app, db };
  } catch (err) {
    console.error(
      'Firebase Admin initialization warning:',
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

const firebaseAdminServices = initFirebaseAdmin();

function mapServerAffiliateToPublic(
  id: string,
  data: Record<string, unknown>,
): PublicAffiliateRecommendation | null {
  const record: AffiliateLinkRecord = {
    id,
    platform: String(data.platform || 'Adobe') as AffiliatePlatform,
    merchantName: String(data.merchantName || data.partnerName || ''),
    productName: String(data.productName || data.publicLabel || ''),
    productCategory: String(data.productCategory || ''),
    standardUrl: String(data.standardUrl || ''),
    affiliateUrl: String(data.affiliateUrl || data.destinationUrl || ''),
    description: String(data.description || ''),
    ctaText: String(data.ctaText || ''),
    placement: String(data.placement || 'in-article') as AffiliatePlacement,
    disclosureText: String(data.disclosureText || ''),
    approvalStatus: String(data.approvalStatus || 'pending') as AffiliateApprovalStatus,
    lastVerifiedDate: String(data.lastVerifiedDate || ''),
  };
  return toPublicAffiliateRecommendation(record);
}

async function loadPublicSiteForServer(): Promise<PublicSitePayload> {
  if (firebaseAdminServices) {
    try {
      const { db } = firebaseAdminServices;
      const [categoriesSnap, articlesSnap, resourcesSnap, settingsSnap, affiliatesSnap, mediaSnap] =
        await Promise.all([
          db.collection('categories').orderBy('sortOrder', 'asc').limit(200).get(),
          db.collection('articles').where('status', '==', 'published').limit(200).get(),
          db.collection('resources').where('status', '==', 'published').limit(200).get(),
          db.collection('siteSettings').doc('global').get(),
          db.collection('affiliateLinks').where('approvalStatus', '==', 'approved').limit(200).get(),
          db.collection('media').where('approvalStatus', '==', 'approved').limit(500).get(),
        ]);

      const approvedMedia = mediaSnap.docs.map((d) => mapPublicMediaDoc(d.id, d.data()));
      const categories: CategoryRecord[] = categoriesSnap.docs.map((d) =>
        mapCategoryDoc(d.id, d.data()),
      );
      const articles: ArticleRecord[] = articlesSnap.docs
        .map((d) => {
          const mapped = mapArticleDoc(d.id, d.data());
          const supportingImages = mergeApprovedSupportingMedia(mapped, approvedMedia);
          return {
            ...mapped,
            ...(supportingImages.length > 0 ? { supportingImages } : { supportingImages: undefined }),
          };
        })
        .sort((a, b) => (b.publishedAt || b.updatedAt).localeCompare(a.publishedAt || a.updatedAt));
      const resources: ResourceRecord[] = resourcesSnap.docs.map((d) =>
        mapResourceDoc(d.id, d.data()),
      );

      const siteSettings = settingsSnap.exists
        ? mapSiteSettingsDoc(settingsSnap.id, settingsSnap.data() || {})
        : null;

      const approvedAffiliates = affiliatesSnap.docs
        .map((d) => mapServerAffiliateToPublic(d.id, d.data() || {}))
        .filter((item): item is PublicAffiliateRecommendation => Boolean(item));

      return {
        configured: true,
        databaseStatus: 'connected',
        siteSettings,
        categories,
        articles,
        resources,
        approvedAffiliates,
      };
    } catch {
      // Fallback to rule-guarded public Firestore query if Admin SDK lacks IAM/secret yet
    }
  }
  return loadPublicSiteFromFirestore();
}

async function loadActiveRedirectsForServer(): Promise<RedirectRecord[]> {
  if (firebaseAdminServices) {
    try {
      const snap = await firebaseAdminServices.db
        .collection('redirects')
        .where('active', '==', true)
        .get();
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          fromPath: String(data.fromPath || ''),
          toPath: String(data.toPath || ''),
          statusCode: (Number(data.statusCode) === 302 ? 302 : 301) as 301 | 302,
          active: Boolean(data.active),
        };
      });
    } catch {
      // Fallback to rule-guarded public Firestore query
    }
  }
  return loadActiveRedirectsFromFirestore();
}

function getBaseUrl(req: express.Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function resolveEffectiveBaseUrl(
  req: express.Request,
  siteSettings?: SiteSettingsRecord | null,
): string {
  if (siteSettings?.canonicalBaseUrl && isSafeUrl(siteSettings.canonicalBaseUrl)) {
    return siteSettings.canonicalBaseUrl.replace(/\/+$/, '');
  }
  return getBaseUrl(req);
}

async function verifyFirebaseIdTokenOnServer(idToken: string): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
} | null> {
  if (!idToken) return null;

  if (firebaseAdminServices) {
    try {
      const decoded = await getAdminAuth(firebaseAdminServices.app).verifyIdToken(idToken);
      if (decoded.uid && decoded.email) {
        return {
          uid: decoded.uid,
          email: decoded.email,
          emailVerified: Boolean(decoded.email_verified),
        };
      }
    } catch {
      // Try Identity Toolkit fallback below if needed
    }
  }

  const apiKey = readFirebaseAppletConfig().apiKey || '';
  if (!apiKey) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      users?: { localId?: string; email?: string; emailVerified?: boolean }[];
    };
    const u = json.users?.[0];
    if (!u?.localId || !u?.email) return null;
    return {
      uid: u.localId,
      email: u.email,
      emailVerified: Boolean(u.emailVerified),
    };
  } catch {
    return null;
  }
}

async function authorizeAdminRequest(req: express.Request): Promise<{
  ok: true;
  uid: string;
  email: string;
  role: 'owner' | 'editor';
  bootstrapOwner: boolean;
} | {
  ok: false;
  status: 401 | 403;
  error: string;
}> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Missing token' };
  }

  const verified = await verifyFirebaseIdTokenOnServer(token);
  if (!verified || !verified.emailVerified) {
    return { ok: false, status: 401, error: 'Invalid or unverified token' };
  }

  const ownerEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (ownerEmail && verified.email.toLowerCase() === ownerEmail) {
    return {
      ok: true,
      uid: verified.uid,
      email: verified.email,
      role: 'owner',
      bootstrapOwner: true,
    };
  }

  if (firebaseAdminServices) {
    try {
      const adminDoc = await firebaseAdminServices.db
        .collection('adminUsers')
        .doc(verified.uid)
        .get();
      if (adminDoc.exists) {
        const data = adminDoc.data();
        if (data?.active === true) {
          return {
            ok: true,
            uid: verified.uid,
            email: verified.email,
            role: data.role === 'owner' ? 'owner' : 'editor',
            bootstrapOwner: false,
          };
        }
      }
    } catch {
      // Fall through
    }
  }

  return { ok: false, status: 403, error: 'Account email is not authorized.' };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  // Baseline security headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/admin') || req.path.startsWith('/api/admin')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'folio-and-form' });
  });

  app.get('/api/content/public', async (_req, res) => {
    const payload = await loadPublicSiteForServer();
    if (payload.databaseStatus === 'connected') {
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }
    res.json(payload);
  });

  function getSafeSiteDeployHookUrl(): string | null {
    const raw = (process.env.SITE_DEPLOY_HOOK_URL || '').trim();
    if (!raw || !isSafePublicHttpsUrl(raw)) return null;
    return raw;
  }

  // Server-side admin verification using Admin SDK verifyIdToken + ADMIN_EMAIL / adminUsers
  app.post('/api/admin/session', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({
        isAdmin: false,
        role: null,
        error: authResult.error,
      });
    }
    return res.json({
      isAdmin: true,
      role: authResult.role,
      bootstrapOwner: authResult.bootstrapOwner,
      hasDeployHook: Boolean(getSafeSiteDeployHookUrl()),
    });
  });

  // Admin-only static site deploy hook trigger (calls server-only SITE_DEPLOY_HOOK_URL)
  app.post('/api/admin/deploy-site', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }

    const hookUrl = getSafeSiteDeployHookUrl();
    if (!hookUrl) {
      return res.status(503).json({
        error: 'SITE_DEPLOY_HOOK_URL is not configured or is not a valid public HTTPS URL.',
      });
    }

    try {
      const resp = await fetch(hookUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
      });
      const text = await resp.text().catch(() => '');
      let deployId = '';
      try {
        const parsed = JSON.parse(text) as {
          success?: boolean;
          result?: { id?: string };
          id?: string;
        };
        deployId = String(parsed?.result?.id || parsed?.id || '');
      } catch {
        // Plain text or empty body
      }

      if (!resp.ok) {
        return res.status(502).json({
          ok: false,
          status: resp.status,
          error: `Deploy hook returned HTTP ${resp.status}.`,
        });
      }

      return res.json({
        ok: true,
        status: resp.status,
        message: deployId
          ? `Static site rebuild triggered (HTTP ${resp.status}, deploy ID ${deployId}).`
          : `Static site rebuild triggered (HTTP ${resp.status}).`,
      });
    } catch (err) {
      return res.status(502).json({
        ok: false,
        status: 502,
        error:
          err instanceof Error ? `Deploy hook request failed: ${err.message}` : 'Deploy hook request failed.',
      });
    }
  });

  // Admin-only Unsplash search (server-side UNSPLASH_ACCESS_KEY + 20-min cache + rate-limit handling)
  app.post('/api/admin/unsplash/search', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }

    const accessKey = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
    if (!accessKey) {
      return res.status(503).json({
        error:
          'UNSPLASH_ACCESS_KEY is not configured on the server. Add it to your server secrets or environment to enable image search.',
        code: 'MISSING_API_KEY',
      });
    }

    const body = (req.body || {}) as { topic?: unknown; keywords?: unknown };
    const topic = typeof body.topic === 'string' ? body.topic : '';
    const keywords = Array.isArray(body.keywords)
      ? body.keywords.filter((k): k is string => typeof k === 'string')
      : [];
    const normalizedQuery = normalizeUnsplashSearchQuery(topic, keywords);

    if (normalizedQuery.length < 2) {
      return res.status(400).json({
        error: 'Enter an article headline, focus topic, or keywords (at least 2 characters) before searching.',
      });
    }

    const cacheKey = normalizedQuery.toLowerCase();
    const cachedEntry = unsplashCombinedSearchCache.get(cacheKey);
    if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
      return res.json({
        ...cachedEntry.payload,
        cached: true,
      });
    }

    try {
      // Use 2 orientation calls (landscape + portrait) to preserve Unsplash Demo 50 req/hr quota
      const [landscapeRes, portraitRes] = await Promise.all([
        fetchUnsplashOrientationPhotosCached(normalizedQuery, 'landscape', 9, accessKey),
        fetchUnsplashOrientationPhotosCached(normalizedQuery, 'portrait', 5, accessKey),
      ]);

      const landscapePhotos = landscapeRes.candidates;
      const portraitPhotos = portraitRes.candidates;

      const heroCandidates = landscapePhotos.slice(0, 4);
      const supportingPool = [
        ...landscapePhotos.slice(1, 7),
        ...portraitPhotos.slice(1, 4),
      ];
      // Deduplicate supporting candidates by unsplashPhotoId
      const seen = new Set<string>();
      const supportingCandidates: UnsplashCandidate[] = [];
      for (const item of supportingPool) {
        if (!seen.has(item.unsplashPhotoId)) {
          seen.add(item.unsplashPhotoId);
          supportingCandidates.push(item);
        }
        if (supportingCandidates.length >= 8) break;
      }

      const pinterestCandidates = portraitPhotos.slice(0, 4);

      const payload: UnsplashSearchResultPayload = {
        heroCandidates,
        supportingCandidates,
        pinterestCandidates,
        cached: Boolean(landscapeRes.cached && portraitRes.cached),
        rateLimitRemaining: portraitRes.rateLimitRemaining ?? landscapeRes.rateLimitRemaining,
      };

      if (unsplashCombinedSearchCache.size >= 100) {
        const oldestKey = unsplashCombinedSearchCache.keys().next().value;
        if (oldestKey) unsplashCombinedSearchCache.delete(oldestKey);
      }
      unsplashCombinedSearchCache.set(cacheKey, {
        expiresAt: Date.now() + UNSPLASH_CACHE_TTL_MS,
        payload,
      });

      return res.json(payload);
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode) || 502
          : 502;
      return res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to query Unsplash API.',
      });
    }
  });

  // Admin-only Unsplash download event trigger (called only when photo is approved/used)
  app.post('/api/admin/unsplash/download', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }

    const accessKey = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
    if (!accessKey) {
      return res.status(503).json({
        error: 'UNSPLASH_ACCESS_KEY is not configured on the server.',
        code: 'MISSING_API_KEY',
      });
    }

    const rawLoc = typeof req.body?.downloadLocation === 'string' ? req.body.downloadLocation.trim() : '';
    let parsedLoc: URL;
    try {
      parsedLoc = new URL(rawLoc);
    } catch {
      return res.status(400).json({ error: 'Invalid Unsplash download_location URL.' });
    }

    if (parsedLoc.protocol !== 'https:' || parsedLoc.hostname !== 'api.unsplash.com') {
      return res.status(400).json({ error: 'downloadLocation must point to https://api.unsplash.com.' });
    }

    try {
      const resp = await fetch(parsedLoc.toString(), {
        headers: {
          Authorization: `Client-ID ${accessKey}`,
          'Accept-Version': 'v1',
        },
      });
      if (resp.status === 429) {
        return res.status(429).json({ error: 'Unsplash API rate limit reached while triggering download.' });
      }
      if (!resp.ok) {
        return res.status(502).json({ error: `Unsplash download trigger failed (${resp.status}).` });
      }
      return res.json({ triggered: true });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Unsplash download trigger failed.',
      });
    }
  });

  // Admin-only Bulk JSON Import (creates articles as in_review, resources as draft, verifies URLs, auto-picks pending Unsplash candidates)
  app.post('/api/admin/bulk-import', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    if (!firebaseAdminServices) {
      return res.status(503).json({
        error: 'Firebase Admin SDK is not initialized on the server. Check FIREBASE_SERVICE_ACCOUNT.',
      });
    }

    try {
      const accessKey = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
      const report = await executeServerBulkImport(
        firebaseAdminServices.db,
        req.body,
        authResult.uid,
        accessKey,
      );
      return res.json(report);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Bulk import failed unexpectedly.',
      });
    }
  });

  // Admin-only URL re-check for an article (updates flaggedBrokenUrls)
  app.post('/api/admin/articles/:id/check-urls', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    if (!firebaseAdminServices) {
      return res.status(503).json({ error: 'Firebase Admin SDK is not initialized.' });
    }

    const articleId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(articleId)) {
      return res.status(400).json({ error: 'Invalid article ID.' });
    }

    try {
      const result = await recheckArticleUrlsServer(firebaseAdminServices.db, articleId);
      return res.json(result);
    } catch (err) {
      return res.status(404).json({
        error: err instanceof Error ? err.message : 'Unable to check article URLs.',
      });
    }
  });

  // Admin-only: mark one non-200 URL on an article as manually verified (with note + date)
  app.post('/api/admin/articles/:id/verify-url', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    if (!firebaseAdminServices) {
      return res.status(503).json({ error: 'Firebase Admin SDK is not initialized.' });
    }

    const articleId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(articleId)) {
      return res.status(400).json({ error: 'Invalid article ID.' });
    }

    const body = (req.body || {}) as {
      url?: unknown;
      note?: unknown;
      verifiedDate?: unknown;
    };

    try {
      const result = await markUrlManuallyVerifiedServer(firebaseAdminServices.db, {
        articleId,
        url: typeof body.url === 'string' ? body.url : '',
        note: typeof body.note === 'string' ? body.note : '',
        verifiedDate: typeof body.verifiedDate === 'string' ? body.verifiedDate : undefined,
        actorEmail: authResult.email,
      });
      return res.json(result);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to mark URL as manually verified.',
      });
    }
  });

  // Admin-only: one-click auto-approve best pending images for selected article(s)
  app.post('/api/admin/articles/auto-approve-images', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    if (!firebaseAdminServices) {
      return res.status(503).json({ error: 'Firebase Admin SDK is not initialized.' });
    }

    const rawIds = (req.body as { articleIds?: unknown })?.articleIds;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one article.' });
    }

    const articleIds = rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
    if (articleIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one valid article ID.' });
    }

    try {
      const accessKey = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
      const reports = await autoApproveArticleImagesServer(
        firebaseAdminServices.db,
        articleIds,
        accessKey,
      );
      return res.json({ reports });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Auto-approve images failed.',
      });
    }
  });

  // Admin-only: set real affiliateUrl & approve affiliate recommendation by merchant + productName
  app.post('/api/admin/affiliates/approve-by-product', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    if (!firebaseAdminServices) {
      return res.status(503).json({ error: 'Firebase Admin SDK is not initialized.' });
    }

    const body = (req.body || {}) as {
      merchantName?: unknown;
      productName?: unknown;
      affiliateUrl?: unknown;
      lastVerifiedDate?: unknown;
    };

    try {
      const updated = await approveAffiliateByMerchantAndProductServer(
        firebaseAdminServices.db,
        {
          merchantName: typeof body.merchantName === 'string' ? body.merchantName : '',
          productName: typeof body.productName === 'string' ? body.productName : '',
          affiliateUrl: typeof body.affiliateUrl === 'string' ? body.affiliateUrl : '',
          lastVerifiedDate:
            typeof body.lastVerifiedDate === 'string' ? body.lastVerifiedDate : undefined,
        },
      );
      return res.json(updated);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to approve affiliate partner.',
      });
    }
  });

  // Admin-only: Publish selected articles with strict publish guardrails
  app.post('/api/admin/articles/publish-selected', async (req, res) => {
    const authResult = await authorizeAdminRequest(req);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    if (!firebaseAdminServices) {
      return res.status(503).json({ error: 'Firebase Admin SDK is not initialized.' });
    }

    const rawIds = (req.body as { articleIds?: unknown })?.articleIds;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one article to publish.' });
    }

    const articleIds = rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
    try {
      const result = await publishSelectedArticlesServer(firebaseAdminServices.db, articleIds);
      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Bulk publish failed.',
      });
    }
  });

  // Dynamic robots.txt & sitemap.xml from Firestore
  app.get('/robots.txt', async (req, res) => {
    const payload = await loadPublicSiteForServer().catch(() => null);
    const effectiveBase = resolveEffectiveBaseUrl(req, payload?.siteSettings);
    const extraRules = payload?.siteSettings?.robotsExtraRules || '';
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    res.type('text/plain').send(buildRobotsTxt(effectiveBase, extraRules));
  });

  app.get('/sitemap.xml', async (req, res) => {
    const payload = await loadPublicSiteForServer();
    const effectiveBase = resolveEffectiveBaseUrl(req, payload.siteSettings);
    const xml = buildSitemapXml(
      effectiveBase,
      payload.categories,
      payload.articles,
      payload.resources,
    );
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    res.type('application/xml').send(xml);
  });

  let vite: import('vite').ViteDevServer | undefined;
  if (!IS_PROD) {
    const { createServer } = await import('vite');
    vite = await createServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'custom',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
  }

  // SSR / Pre-rendered HTML handler for all public pages + admin shell
  app.get('*', async (req, res, next) => {
    try {
      const rawUrl = req.originalUrl;
      const pathname = normalizePathname(rawUrl);
      const pageNumber = parsePageNumberFromSearch(rawUrl);

      if (pathname.startsWith('/api/')) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(404).json({ error: 'API route not found' });
      }

      // Check Firestore redirects (301/302) before rendering page
      if (!pathname.startsWith('/admin')) {
        const redirects = await loadActiveRedirectsForServer();
        const matchRedir = redirects.find(
          (r) => normalizePathname(r.fromPath) === pathname,
        );
        if (matchRedir) {
          return res.redirect(matchRedir.statusCode, matchRedir.toPath);
        }
      }

      const payload: PublicSitePayload = await loadPublicSiteForServer();
      const effectiveBase = resolveEffectiveBaseUrl(req, payload.siteSettings);
      const siteConfig = buildSiteConfigFromSettings(payload.siteSettings);

      const matched = matchRoute(pathname, payload.categories);
      const seo = resolvePageSeoMeta(
        matched,
        siteConfig,
        payload.articles,
        payload.resources,
        payload.categories,
        payload.siteSettings,
        pageNumber,
      );
      const jsonLd = buildJsonLdGraphForRoute(matched, siteConfig, payload, effectiveBase);

      const templatePath = IS_PROD
        ? path.resolve(__dirname, 'dist', 'index.html')
        : path.resolve(__dirname, 'index.html');
      let template = fs.readFileSync(templatePath, 'utf-8');

      if (!IS_PROD && vite) {
        template = await vite.transformIndexHtml(rawUrl, template);
      }

      const appHtml = renderToString(
        React.createElement(App, {
          initialPath: rawUrl,
          initialPayload: payload,
        }),
      );

      const seoTags = renderSeoHeadTags(seo, effectiveBase, jsonLd);
      const serializedState = JSON.stringify(payload).replace(/</g, '\\u003c');
      const stateScript = `<script>window.__INITIAL_EDITORIAL_STATE__ = ${serializedState};</script>`;

      const finalHtml = template
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeAttr(seo.title)}</title>`)
        .replace(
          /<meta\s+name="description"[\s\S]*?\/>/,
          `<meta name="description" content="${escapeAttr(seo.description)}" />`,
        )
        .replace(
          /<meta\s+property="og:title"[\s\S]*?\/>/,
          `<meta property="og:title" content="${escapeAttr(seo.ogTitle || seo.title)}" />`,
        )
        .replace(
          /<meta\s+property="og:description"[\s\S]*?\/>/,
          `<meta property="og:description" content="${escapeAttr(seo.ogDescription || seo.description)}" />`,
        )
        .replace(/<meta\s+property="og:type"[\s\S]*?\/>\s*/i, '')
        .replace('<!--ssr-head-->', seoTags)
        .replace('<!--ssr-outlet-->', appHtml)
        .replace('<!--ssr-state-->', stateScript);

      if (seo.httpStatus === 404) {
        res.setHeader('X-Robots-Tag', 'noindex, follow');
        res.setHeader('Cache-Control', 'no-store');
      } else if (pathname.startsWith('/admin')) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Cache-Control', 'no-store');
      } else if (payload.databaseStatus === 'connected') {
        res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
      } else {
        res.setHeader('Cache-Control', 'no-store');
      }

      res.status(seo.httpStatus).setHeader('Content-Type', 'text/html; charset=utf-8').send(finalHtml);
    } catch (err) {
      if (!IS_PROD && vite && err instanceof Error) {
        vite.ssrFixStacktrace(err);
      }
      next(err);
    }
  });

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio & Form editorial server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    if (vite) {
      await vite.close().catch(() => {});
    }
    process.exit(0);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
