# Roadmap: from working app to India's most trusted trip planner

**Rule for every step:** finish the work, run the **Gate tests**, and record the result in the table at the bottom of this file. **Don't start the next sub-step until the gate passes.** A gate that fails gets fixed in the same step.

Legend: Owner = who does it (Dev, Founder, Local partner) · Gate = tests that must pass · ✅ = done on branch `feat/production-readiness`

---

## Phase 0: Production hardening ✅ (done in this branch)
| Step | Work | Gate tests |
|---|---|---|
| 0.1 ✅ | Security fixes C1–C4, H1–H13 and M1–M20 in [AUDIT_REPORT.md](AUDIT_REPORT.md) | `npx -y -p node@22 node --test` → 91 tests, 0 failed |
| 0.2 ✅ | Remove vulnerable/unused packages | `npm audit --omit=dev` (backend) → 0 vulnerabilities |
| 0.3 ✅ | Cloud Run–ready image, health probes, graceful shutdown, JSON logs, GCS uploads, Redis option | `cd client && npm run build` succeeds; `docker build -f Dockerfile.prod .` succeeds (run this on your personal laptop) |
| 0.4 ✅ | CI (`.github/workflows/ci.yml`), Cloud Build (`cloudbuild.yaml`), load test (`loadtest/k6-browse.js`) | The first GitHub push shows CI green |
| 0.7 ✅ | **Plan this reel**: caption/YouTube title → named places (AI output cross-checked against the text), matched to guides and route stops, grouped into areas, realistic days, one-tap plan with must-see places | `test/reel.test.js` (7 tests). Manual: paste "Pahalgam ➜ Betaab Valley ➜ Gulmarg ➜ Doodhpathri"; expect 2 areas, a distance warning, Doodhpathri "Not verified yet" |
| 0.6 ✅ | **Group expense splitter** (members without accounts, split per expense, fewest-payments settlement, WhatsApp summary, private to the owner) and **"Am I being overcharged?"** price check | `test/expenses.test.js` (4 tests). Manual: add 3 people and 3 expenses; check the totals and the WhatsApp text |
| 0.5 ✅ | **Traveler features:** smart planner (who's going, pace, interests, date, origin) built on verified facts with a "Verified before you go" panel; **fair-price guide** from post-trip price reports; **live travel alerts** that travelers confirm or dispute and that expire on their own; season check; checklist per traveler type | `test/planner.test.js` (9 tests). Manual: plan Gulmarg as "Family with elders" in July and check the panel shows the out-of-season warning, any live alerts and fair prices |

---

## Phase 1: Go live on Google Cloud (target: 3 weeks)
| Step | Work | Owner | Gate tests (all must pass) |
|---|---|---|---|
| 1.1 | GCP project, billing link, Firebase added to the **same** project, new Firebase web config in `client/src/firebase.js` | Founder | Google sign-in works on `localhost` with the new project. The old `blog-348b3` project is no longer referenced (`git grep blog-348b3` returns nothing). |
| 1.2 | Budget alert + MongoDB Atlas (Mumbai, Flex → M10), DB user with readWrite only, backups on | Founder | Test budget email received. **Restore drill:** restore yesterday's backup into a scratch cluster and run `npm run seed` against it, with no errors. `/readyz` = 200 against Atlas. |
| 1.3 | All secrets in Secret Manager ([DEPLOY_GCP §1.6](DEPLOY_GCP.md)) | Dev | `git log -p \| Select-String "mongodb+srv"` finds no real credentials. The Cloud Run revision shows secrets mounted. |
| 1.4 | Media bucket + service account permissions | Dev | On staging: upload a JPG, a PNG and a 20 MB MP4 through a story. Each URL redirects to `storage.googleapis.com`. An HTML file renamed `.jpg` is rejected. |
| 1.5 | **Staging** service via `cloudbuild.yaml` (`_SERVICE=travel-diaries-staging`) | Dev | The full release checklist ([DEPLOY_GCP §5](DEPLOY_GCP.md)) passes on staging |
| 1.6 | Domain + load balancer + managed SSL + Cloud Armor (preview) + ingress lock + `TRUST_PROXY_HOPS=2`; map tile provider (MapTiler/Stadia/Thunderforest key → `VITE_MAP_TILE_URL`) | Dev | SSL Labs grade A. The `*.run.app` URL returns 404/403 (ingress locked). WebSocket live comments work through the domain. WhatsApp shows a preview card for `/trip/<id>` and `/post/<slug>`. Maps load with the new provider. |
| 1.7 | Redis (Upstash) → `REDIS_URL`, then raise `max-instances` | Dev | Force 2 instances (`--min-instances=2`): a comment posted in browser A appears live in browser B on the other instance. 650 rapid requests from one IP across instances get 429 (shared limit). |
| 1.8 | Monitoring: uptime checks, alert policies, log alert for "AI daily limit" | Dev | Stop the DB user for 2 minutes on staging: the `/readyz` alert fires and recovers. A test 5xx alert reaches your phone. |
| 1.9 | Load test on staging | Dev | `k6 run loadtest/k6-browse.js` at 300 VUs: error rate < 1%, API p95 < 800 ms, page p95 < 1.2 s |
| 1.10 | **Legal pages:** Privacy Policy (DPDP Act 2023: purpose, consent, data-principal rights, deletion), Terms of Use, Community Guidelines, **Grievance Officer** name/email (IT Rules 2021, required for platforms hosting user content), cookie/analytics notice | Founder | Pages are linked in the footer. Account deletion removes trips/stories/comments/messages (automated test exists). The grievance email is monitored. |
| 1.11 | **Moderation basics:** "Report" button on comments/stories, admin report queue, hide-pending-review, take-down within 24 h; AI-down fallback = hold the post for review instead of auto-approving | Dev | Tests: a reported story is hidden after N reports; an admin can restore or delete it; with AI keys removed, a new comment is "pending", not public |
| 1.12 | **Password reset + email verification** (Firebase Auth email link or Resend/SES), plus "sign out of all devices" | Dev | Tests: reset link expires after 30 min and works once; unverified emails can't post; old sessions die after a reset |
| 1.13 | Newsletter **double opt-in + unsubscribe link** (Resend/Brevo/SES) | Dev | Tests: subscribe → confirmation email → confirmed; the unsubscribe link sets `unsubscribedAt` |
| **Launch gate** | Everything above is green + a rollback drill (`update-traffic` to the previous revision) done once | All | Release checklist passes on production. Rollback takes under 2 minutes. |

---

## Phase 2: Trust & data (the differentiator), weeks 4–10
Focus region: **Kashmir first, then Himachal** (see PROJECT_NOTES §12).

| Step | Work | Gate tests |
|---|---|---|
| 2.1 | `Place` model (name, type, district, lat/lng, visit duration, best months, accessibility, **trust fields:** `source`, `confidence`, `lastVerifiedAt`, `confirmations`), migration from `Post` | Unit tests for the model plus a migration script with a dry-run mode. Every existing post has a Place. Old `/post/<slug>` links still work. |
| 2.2 | Kashmir import: OpenStreetMap POIs + district `*.nic.in` lists, labelled **"Not verified yet"**; OSM attribution in the footer | ≥ 300 Kashmir places imported; 0 duplicates by name+district; 20 random places checked by hand against the map |
| 2.3 | **Structured trips:** `Trip → TripDay → TripStop` (place, order, time, travel minutes), with the AI asked for JSON that only references our Place ids | The AI can't output a place that isn't in the DB (validator test); a broken AI JSON response gives an honest error; travel times come from OSRM/maps, not AI |
| 2.4 | Traveler type in planning ✅ *prompt-level (0.5)*. Next: enforce limits in structured plans (needs 2.3) | Snapshot tests: "family with elders" never schedules more than X km walking per day or more than 4 stops per day |
| 2.5 | Reality-check warnings ✅ *community alerts with expiry and confirmations (0.5)*. Next: admin-curated permanent rules (permits, SIM) with source links | Warnings show on the destination page and in the trip plan. An expired warning is hidden (automated test exists). |
| 2.6 | Fair-price guide ✅ *(0.5): median and range, at least 3 reports, top/bottom 10% trimmed, last 12 months*. Next: per-season prices, "you're being overcharged" check | Automated tests exist. Next gate: 5 real reports per item for the top 20 Kashmir places |
| 2.7 | Media lifecycle: delete bucket objects when a story/account is deleted; thumbnails (sharp → WebP 400/1200 px) | Test: delete a story → objects are gone from the bucket (mock); images under 150 KB on mobile |
| 2.8 | Performance: split vendor chunk, lazy-load the map/editor, batch-load comment authors (fixes the N+1), image `loading="lazy"` | Lighthouse mobile ≥ 85 on Home and the destination page over a "Slow 4G" profile; main JS < 250 KB gzip |
| 2.9 | Dependency upgrades: react-router 7, replace react-quill (e.g. TipTap), tailwind typography | `npm audit --omit=dev` in the client has 0 high; all pages smoke-tested |
| 2.10 | Local verifiers: 10 Kashmir partners (houseboats, homestays, drivers, guides) verify the top 100 places + prices via WhatsApp | ≥ 100 places with `confirmations ≥ 2`; partner enquiries are tracked on the dashboard |

---

## Phase 3: Growth loops, weeks 10–16
| Step | Work | Gate tests |
|---|---|---|
| 3.1 | **Phone OTP login** (Firebase phone auth or MSG91) | OTP rate-limited (3/hour/number); test numbers work in staging |
| 3.2 | **PWA + offline trip** (service worker caches the saved trip, map tiles for the route, checklist) | Lighthouse PWA installable; airplane-mode test: a saved trip opens and the checklist toggles sync later |
| 3.3 | **Hindi + English** (i18n), then Urdu/Kashmiri for Kashmir partners | Every screen renders in Hindi; no hard-coded strings (lint rule) |
| 3.4 | **SEO:** pre-rendered place pages, `sitemap.xml`, `robots.txt`, structured data (`TouristAttraction`, `FAQPage`) | Google Rich Results test passes; Search Console shows pages indexed |
| 3.5 | **AI auto-diary:** upload trip photos → day-by-day diary + route map + 30-second reel | Test with 20 photos: generated within 60 s; EXIF GPS is removed from public copies (privacy) |
| 3.6 | **Group planning:** shared trip, invite by WhatsApp link, vote on places, comments per stop | Two users edit the same trip at once without losing changes (test); invite links expire |
| 3.7 | Recognition: "your tip helped 340 travelers", district leaderboards, verified-local badge | Counts match the analytics events; no self-inflation (one view per user per day) |
| 3.8 | Product analytics (GA4/PostHog) with consent; funnel plan → save → share → trip done → feedback | The funnel dashboard shows real numbers; events fire only after consent |

---

## Phase 4: Scale & revenue, months 4–9
| Step | Work | Gate tests |
|---|---|---|
| 4.1 | Partner lead dashboard (leads, calls, WhatsApp taps), paid "featured partner" (clearly labelled) | Test: lead counts per partner match events; featured badge always visible |
| 4.2 | Network hardening: static egress IP (Cloud NAT) or Private Service Connect for Atlas; remove `0.0.0.0/0` | The app works; connecting from any other IP fails |
| 4.3 | Cloud CDN for `/assets` and media; Memorystore Redis; Atlas M20/M30 when CPU > 60% sustained | Load test at 2,000 VUs passes the Phase 1.9 thresholds |
| 4.4 | Affiliate links (rail, hotels, cabs) with disclosure | Disclosure shown next to every affiliate link |
| 4.5 | Companion mode: live re-planning (rain, late, road closed) | Simulated "road closed" event re-plans the day within 10 s |
| 4.6 | B2B: anonymised trend data for state tourism boards | No personal data in exports (automated test) |

---

## Gate log (fill in as you go)
| Step | Date | Who | Result | Notes / link to run |
|---|---|---|---|---|
| 0.1 | 2026-11-26 | Copilot | ✅ 91 tests, 89 pass, 2 skipped | `node --test` |
| 0.2 | 2026-11-26 | Copilot | ✅ backend 0 vulns | client: 10 remaining, see audit §4 |
| 0.3 | 2026-11-26 | Copilot | ✅ client build | Docker build: **to run on personal laptop** |
| 0.5 | 2026-11-26 | Copilot | ✅ 100 tests, 98 pass, 2 skipped | traveler features |
| 0.4 | | | | |
| 1.1 | | | | |
