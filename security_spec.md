# Security Specification — Folio & Form Firestore Rules

## 1. Data Invariants
1. Unauthenticated visitors and non-admin authenticated users have **zero write access** to any Firestore collection.
2. Public visitors may only read `articles` and `resources` whose `status == 'published'`. Draft (`draft`), review (`in_review`), and archived (`archived`) records are strictly unreadable by non-admins.
3. `adminUsers` and `affiliateLinks` are never publicly readable or listable directly from Firestore; approved non-placeholder affiliate recommendations are stripped of internal `notes` on the server (`server.ts`) before inclusion in public SSR payloads. `media` records with `approvalStatus != 'approved'` remain strictly admin-only.
4. Every write requires `request.auth != null && request.auth.token.email_verified == true` and explicit admin status (`adminUsers/{uid}.active == true` or verified bootstrapped owner email).
5. Every document ID path variable must satisfy `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, length `<= 128`).
6. Every document creation enforces `keys().hasAll(...) && keys().hasOnly(...)`, strict bounded arrays (e.g. tags `<= 10`, supportingImages `<= 6`, faqItems `<= 12`, affiliateIds `<= 4`), `authorId == request.auth.uid` (for articles), and `createdAt == request.time && updatedAt == request.time`.
7. Every document update enforces `isValid[Entity](incoming())`, `incoming().createdAt == existing().createdAt`, `incoming().updatedAt == request.time`, and explicit `affectedKeys().hasOnly(...)` action allowlists.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)
1. **Unauthenticated Draft Read**: Unauthenticated `get`/`list` on `/articles` where `status == 'draft'`.
2. **Unauthenticated Article Create**: Unauthenticated `create` on `/articles/art-1`.
3. **Non-Admin Authenticated Write**: Authenticated verified non-admin user attempts `create` on `/articles/art-1`.
4. **Email Spoofing Attack**: User with `email == owner` but `email_verified == false` attempts admin write.
5. **Self-Privilege Escalation**: Non-admin user attempts to `create` `/adminUsers/{theirUid}` with `role: 'owner', active: true`.
6. **Shadow Ghost Field Injection**: Admin attempts `create` on `/categories/cat-1` with extra field `isSuperSecret: true`.
7. **ID Poisoning**: Attempt `create` on `/articles/../../etc/passwd` or 500-char document ID.
8. **Type / Size Poisoning**: Attempt `create` on `/articles/art-1` with `title` exceeding 180 chars or non-string `slug`.
9. **Timestamp Forgery**: Attempt `create` on `/articles/art-1` with backdated client `createdAt` instead of `request.time`.
10. **Immutable Field Mutation**: Attempt `update` on `/articles/art-1` modifying `createdAt` or `authorId`.
11. **PII / Affiliate Secret Scraping**: Non-admin attempts `get` or `list` on `/affiliateLinks` or `list` on `/adminUsers`.
12. **Unbounded Array / Invalid Platform Attack**: Attempt `create` on `/articles/art-1` with 25 tags/FAQs or create `/affiliateLinks/aff-1` with an invalid platform enum.
