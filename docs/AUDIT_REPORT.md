# Production Readiness Audit

Date: 2026-11-26 · Branch: `feat/production-readiness` (on top of `feat/roles-trips-community`)

I read every backend file, audited the React client and checked the dependencies. This document lists what I found, what is now fixed (with tests), and what is still open. The open items have owners in [ROADMAP.md](ROADMAP.md).

Severity scale: **Critical** = exploitable now or causes data loss/outage · **High** = serious abuse or breakage likely in production · **Medium** = real bug or weakness with limited impact · **Low** = hygiene.

---

## 1. Summary

| Area | Before | After |
|---|---|---|
| Automated tests | 77 (75 pass, 2 skipped) | 91 (89 pass, 2 skipped), plus a client production build |
| Known vulnerable backend packages | 33 (3 critical, 15 high) | **0** |
| Known vulnerable client packages | 74 (3 critical, 28 high) | 10 (4 high, 6 moderate). All are unreachable or admin-only, see §4 |
| Ready to run on Google Cloud Run | No (local disk uploads, no health checks, no graceful shutdown, CSP broke pages served by the API) | Yes (see [DEPLOY_GCP.md](DEPLOY_GCP.md)) |
| Runs on more than one instance | Live updates and rate limits silently break | Works when `REDIS_URL` is set |

---

## 2. Findings that are now fixed

### Critical
| # | Finding | Fix | Test |
|---|---|---|---|
| C1 | **One bad socket message crashed the whole server.** A guest could send `socket.emit('typing', null)`. Destructuring `null` throws, the process-level `uncaughtException` handler exits, and every user is disconnected. | Handlers read `payload?.postId` | `production.test.js`: "a malformed socket event does not crash the server" |
| C2 | **Pre-account takeover.** An attacker signs up with a victim's email (no email verification). When the victim later uses "Continue with Google", they land in the attacker's account, and the attacker still knows its password. | Google sign-in on an unverified account replaces the password with a random one, marks the email verified and revokes all old sessions (`passwordChangedAt`). | Covered by session-revocation test; Google token verification itself needs Firebase |
| C3 | **Pages served by the backend were broken in production.** Helmet's default CSP (`img-src 'self'`, `connect-src 'self'`) blocked Unsplash images, map tiles, Firebase sign-in popups and analytics on `/post/*` and `/trip/*`. Those are exactly the pages people share on WhatsApp. | Explicit CSP that allows only the needed hosts and still blocks inline scripts | "security headers allow remote images and Firebase sign-in…" |
| C4 | **Uploads were stored on the container disk.** Cloud Run (and any autoscaled host) loses them on every deploy or restart. 100 MB uploads also exceed Cloud Run's 32 MB request limit. | New storage layer (`services/storage.service.js`): Google Cloud Storage when `GCS_BUCKET` is set, local disk otherwise. Cap is 30 MB (`UPLOAD_MAX_MB`). | "uploads are typed by their content…" |

### High
| # | Finding | Fix | Test |
|---|---|---|---|
| H1 | Upload type was trusted from the file **name**. An HTML or script file renamed `.jpg` was accepted and served from our domain. | Type is detected from the file's first bytes (JPEG/PNG/WEBP/AVIF/MP4/MOV/WEBM). Files get random names, so user-supplied names are never stored. | same |
| H2 | Request bodies were validated but **the raw body was still used**, so unknown fields slipped through (mass-assignment risk). | `validate()` now replaces `req.body` with the parsed result, which drops unknown keys. Schemas were completed (comments: rating, tripType, photoUrl…). | "comment author name and like counts cannot be forged" |
| H3 | Changing a password did not sign out stolen sessions. JWTs stayed valid for 7 days. | `passwordChangedAt` on the user. Older tokens are rejected (HTTP and sockets) and the current device gets a fresh cookie. | "changing the password signs out other sessions…" |
| H4 | Rate limits were per IP. Indian mobile carriers put thousands of users behind one IP (CGNAT), so one busy cell tower could lock everyone out. Limits were also per server instance. | Signed-in users are limited per account, guests per IP (IPv6-safe). Optional Redis store shares limits across instances and fails open if Redis is down. New limiters for messages, uploads, comments, discovery (15/day) and newsletter. | existing auth/AI tests |
| H5 | Real-time events break with more than one Cloud Run instance (a notification emitted on instance A never reaches a user on instance B). | Socket.io Redis adapter when `REDIS_URL` is set | manual (see DEPLOY) |
| H6 | Direct messages had no validation: unlimited length, invalid ids gave 500s that leaked Mongo error text, and you could message yourself or non-existent users. A self-chat query (`$all:[a,a]`) also matched **other people's** conversations. | Zod schema (1–2000 chars, ObjectId), recipient must exist, no self-messages, `$size: 2` on conversation lookups, last 200 messages only, errors go through the global handler. | "direct messages are validated" |
| H7 | Comment edits skipped the toxicity check (post something clean, then edit it into abuse). | Moderation on edit too | — |
| H8 | Comment notifications used a **client-supplied username** ("Admin just commented…"). The same was true of socket typing names. | Name comes from the verified account | "comment author name… cannot be forged" |
| H9 | Like counters could drift under concurrent likes (read-modify-write). | Single atomic `findOneAndUpdate` per toggle | "simultaneous likes are all counted" (10 parallel likes) |
| H10 | 5xx responses leaked internal error messages (Mongo errors, stack details). | Only deliberate errors (`errorHandler`) show their message; everything else says "Something went wrong". Cast/validation/duplicate/multer/body-parser errors map to proper 4xx. | "invalid ids return 400…" |
| H11 | AI "discover" let any signed-in user mass-create pages for made-up places, and the AI was never asked whether a place was real. | `isRealPlace` check (honest 404), all AI fields type-checked and length-capped, per-user daily limit, title collisions reuse the existing page. | existing discover tests |
| H12 | No cost ceiling on AI. A traffic spike or abuse could run up an unlimited bill on paid tiers. | `AI_DAILY_LIMIT` per instance. Itinerary, summary and toxicity answers are cached and de-duplicated in flight. | existing AI tests |
| H13 | The newsletter form was **fake**: it said "You're subscribed" and stored nothing. That is a trust and compliance problem. | Real `POST /api/newsletter/subscribe` (idempotent, rate-limited, doesn't reveal who is subscribed) plus an admin count/list endpoint | "newsletter sign-up is real…" |

### Medium
| # | Finding | Fix |
|---|---|---|
| M1 | WhatsApp/OG previews broke on titles containing `$'` or `$&` (JavaScript replacement patterns). | Function replacers. Site-wide OG defaults are removed before page-specific tags are added. |
| M2 | No health endpoints, so Cloud Run and load balancers couldn't tell when the DB was down. | `/healthz` (liveness) and `/readyz` (MongoDB ready), placed before the rate limiter |
| M3 | A failed first MongoDB connection was never retried (Mongoose doesn't retry the initial connect). | Exponential back-off retry; `/readyz` returns 503 until connected |
| M4 | No graceful shutdown. Cloud Run sends SIGTERM and in-flight requests were cut. | SIGTERM/SIGINT drain requests and sockets, close Mongo/Redis, 9 s hard stop |
| M5 | Logs were colourized text, so Cloud Logging couldn't read severity. | JSON logs with `severity` in production; `LOG_LEVEL`, `LOG_REQUESTS` |
| M6 | No compression or cache headers. | gzip; `/assets/*` immutable for 1 year, `index.html` no-cache; uploads cached 30 days |
| M7 | `bcrypt.hashSync`/`compareSync` blocked the event loop on every sign-in. | Async bcrypt. Sign-in also compares against a dummy hash for unknown emails (no timing leak). |
| M8 | Password minimum was 5 characters and had no maximum (bcrypt ignores bytes after 72). | 8–72 on sign-up and profile update |
| M9 | Profile-update username rules (7–20, no underscore) contradicted sign-up rules (3–25, underscore). Users from sign-up could fail profile saves. | Same rules everywhere. Profile picture must be https or our upload. |
| M10 | Deleting an account left comments, messages and conversations behind (privacy). | Cascade delete |
| M11 | Admin list endpoints accepted any `limit` (e.g. 10,000,000). | Capped at 50; negative `startIndex` clamped |
| M12 | Editing a destination silently ignored coordinates, hubs, budget and waypoints. | Added to the update whitelist with validators |
| M13 | Destination insights could be skewed by one person saving many trips. | One vote per traveler (latest report) |
| M14 | No limit on saved trips per user (storage abuse). | 200 per user |
| M15 | Every page view queried MongoDB (`getposts` had a cache object that was never read). | 60 s listing cache, flushed on every write (`POST_CACHE_TTL_SECONDS`) |
| M16 | Twitter share link didn't URL-encode the title. | Encoded, opened with `noopener` |
| M17 | Expired session: the UI stayed "logged in" and every action failed silently. | Global 401 guard signs the user out (`client/src/utils/sessionGuard.js`) |
| M18 | `config/db.js` was a broken, unused CommonJS file with a syntax error. | Deleted |
| M19 | Unused backend packages (`firebase` client SDK, `@google/generative-ai`, `mongodb`, `path` shim, `react-html-parser`, `dompurify`) carried most of the vulnerabilities. | Removed; `nodemon` moved to devDependencies |
| M20 | `*.bundle` files and docs would have been copied into the Docker image. | `.dockerignore` updated |

---

## 3. Deliberate behaviour changes (tell users / testers)
1. **Passwords must be 8+ characters for new sign-ups.** Existing users can still sign in with old passwords.
2. If someone signed up with email and password and later uses **Continue with Google** for the same email, their old password stops working and they keep using Google. This is the takeover fix (C2). Until a password-reset flow exists (Roadmap 1.12), they can't switch back to a password.
3. Uploads are limited to **30 MB** (Cloud Run limit). HEIC photos from iPhones are rejected with a clear message, because most browsers can't display them.
4. The production container listens on **8080** (Cloud Run default). docker-compose.prod pins it to 3000 for the nginx setup.

---

## 4. Still open (accepted for now, scheduled in the roadmap)
| Sev | Item | Why it's acceptable today | Roadmap |
|---|---|---|---|
| High | **No password reset / email verification** for email-password accounts | Google sign-in covers most users | 1.12 |
| High | **Toxicity check fails open** when every AI provider is down | Rare. Needs a report button and moderation queue. | 1.11 |
| High | Client `@grpc/grpc-js` advisory (inside the Firebase SDK) | Node-only Firestore code, not shipped to browsers (we don't use Firestore) | 4.x upgrades |
| Medium | `quill` 1.3.7 XSS advisory (`react-quill` editor) | Admin-only editor; output is sanitized with DOMPurify before display | 2.9 replace editor |
| Medium | `react-router` 6.x advisories | They mostly affect SSR/framework mode; we're a client-side SPA | 2.9 upgrade to v7 |
| Medium | OpenStreetMap public tiles aren't allowed for heavy production traffic | Now configurable: `VITE_MAP_TILE_URL` | 1.6 |
| Medium | Main JS bundle is 620 KB (190 KB gzipped) | Works, but slow on 3G in the hills | 2.8 |
| Medium | Media files aren't deleted when a story or account is deleted (storage only grows) | Cost is small at launch | 2.7 |
| Medium | Comment list fetches each author separately (N+1 requests) | Fine for under ~50 comments | 2.8 |
| Low | Live reader counts are per instance | Cosmetic | — |
| Low | `scratch/seed_data.js` wipes all posts if run by hand | Not wired to any npm script; excluded from the Docker image | delete when unused |
| Low | Firebase project `blog-348b3` is a personal project | Should move into the production GCP project | 1.1 |
| Low | `vercel.json` exists but Vercel can't run Socket.io | Ignore; Cloud Run is the target | — |

---

## 5. How to re-verify
```powershell
cd ai-driven-travel-diaries
npx -y -p node@22 node --test          # 91 tests, 89 pass, 2 skipped
npx -y -p node@22 npm audit --omit=dev # backend: 0 vulnerabilities
cd client; npx -y -p node@22 npm run build
```
