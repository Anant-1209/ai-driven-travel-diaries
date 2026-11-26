# Travel Diaries – Project Notes

Last updated: 2026-11-26 (production-readiness pass, branch `feat/production-readiness`. See AUDIT_REPORT.md, DEPLOY_GCP.md, ROADMAP.md)

## 1. What the product is
- Travel blog + AI trip planner for India.
- Planner: which places to visit, order, time at each place, travel time between them, budget.
- Community: users post photos/videos, like, comment.
- Goal: very simple to use, actually helps plan a trip, hosted on own domain in production.

## 2. Tech stack (current)
- Frontend: React 18 + Vite, Tailwind + Flowbite, Redux Toolkit (redux-persist), Leaflet maps (OSM tiles), react-markdown, react-quill.
- Backend: Node.js + Express 4, MongoDB Atlas (Mongoose), Socket.io, multer (local disk uploads), node-cache, Zod, helmet, rate-limit, winston.
- AI: Gemini -> Groq -> xAI fallback chain.
- Auth: email/password (bcrypt + JWT cookie) + Google via Firebase.
- Deploy: Docker Compose (nginx frontend + node backend). `vercel.json` exists but won't work (Socket.io + disk uploads).

## 3. Completed so far (existing in repo)
- [x] 30 seeded Indian destinations with coordinates, waypoints, season, permits, budget (INR), nearest hubs.
- [x] Destination page: map route, animated tour, transit tab, save/bookmark.
- [x] Comments as reviews: rating, trip type, "worth it", photo, likes, live updates (Socket.io).
- [x] AI: itinerary (markdown), WanderBot chat, TL;DR summary, auto-tags, transit guide, "discover any place".
- [x] Direct messages between users (1:1 chat).
- [x] Admin dashboard (users, posts, comments).
- [x] Media upload (image/video) endpoint.
- [x] Zod validation on some routes, rate limiters, helmet, logging.
- [x] Docker setup (dev + prod).
- [x] Basic tests (seed data shape, validation, AI calls).

## 4. Fixed in this session
- [x] Google login now verifies Firebase ID token on server (was: trusted email from browser = anyone could log in as anyone).
- [x] JWT expires in 7 days; cookie `secure` in production, `sameSite=lax`.
- [x] Removed "first user to sign up becomes admin".
- [x] Sign-in error no longer reveals whether an email exists.
- [x] Fixed missing `errorHandler` import in user controller.
- [x] `firebase-admin` installed. **Set `FIREBASE_PROJECT_ID` in `.env`** (see `.env.example`).
- [x] All P0 security items, fake-data removal and deploy config below are done and tested (32 automated tests).
- [x] Project requires **Node 20 or 22** (Node 25+ breaks Google/JWT libraries). `.nvmrc` = 22.

## 5. Remaining – must fix before going live
Security
- [x] Remove public `GET /api/post/seed-data` (anyone can delete all posts).
- [x] Remove auto-seed on server startup; seed only via `npm run seed`.
- [x] `/api/ai/discover`: require login, escape regex input, stop saving raw AI HTML.
- [x] Sanitize post HTML before rendering (`PostPage` uses raw `dangerouslySetInnerHTML`).
- [x] Escape search regex in post search (slow-query / injection risk).
- [x] CORS + Socket.io: allow only our domain (currently any origin).
- [x] Socket.io: authenticate with JWT cookie (anyone can listen to anyone's notifications).
- [x] Stop logging `MONGO_URI` (contains password).

Bugs / config
- [x] `cors` package missing from `package.json` (works by luck).
- [x] `app.get("/")` adds middleware on every request (memory leak).
- [x] Vite dev proxy points to port 5000, server runs on 3000.
- [x] Planner page forces login (should work without login).
- [x] Transit error message never shown in UI.

Fake data (breaks user trust)
- [x] Remove hardcoded/invented trains in transit fallback (e.g. fake "12801 Superfast").
- [x] Remove fake "discover" fallback (fake coordinates, generic places).
- [x] Remove canned "Essential Travel Advice" reply when AI is down -> show honest "try again".
- [ ] Toxicity check passes everything when AI is down. (Roadmap 1.11: report button + hold-for-review.)

Production / hosting
- [x] Media to cloud storage: Google Cloud Storage driver (`GCS_BUCKET`); local disk in dev.
- [x] nginx: proxy `/uploads`, raise upload size limit (default 1 MB blocks uploads).
- [x] Node 18 -> Node 22 in Dockerfiles; backend runs as non-root.
- [x] Redis for rate limits + Socket.io across instances (optional `REDIS_URL`).
- [ ] Hosting: Google Cloud Run (Mumbai) + Atlas on GCP + load balancer/Cloud Armor + own domain. Config ready, see DEPLOY_GCP.md.
- [x] CI (GitHub Actions) + Cloud Build pipeline; JSON logs for Cloud Error Reporting. [ ] Uptime checks/alerts (Roadmap 1.8).
- [ ] Use a proper map tile provider (now configurable via `VITE_MAP_TILE_URL`, Roadmap 1.6).
- [x] Tests for auth and APIs (in-memory MongoDB; AI simulated, no live calls). 91 tests.

## 6. Missing compared to the product vision
- [x] Users can post photo/video **stories** linked to destinations, with likes (branch `feat/roles-trips-community`).
- [ ] No `Place` model – a "post" is really a destination page.
- [x] `Trip` model: save, share (WhatsApp + preview card), copy, PDF, checklist, countdown. (Itinerary still markdown, not structured stops.)
- [ ] AI doesn't use our database; it invents trains, prices, coordinates.
- [ ] No data trust fields (source, confidence, last verified, confirmations).
- [ ] No traveler type (family/couple/solo/friends) in planning.
- [ ] No OTP login.
- [x] Post-trip questions -> "What travelers report" on destination pages.
- [ ] Group planning, companion mode, AI auto-diary.

## 6b. Built on `feat/roles-trips-community` (77 automated tests + 22 Docker end-to-end checks)
- Admin: Make/Remove admin buttons (Dashboard > Users); role checked from DB on every request; last admin can't be deleted.
- Trips: save, WhatsApp share with preview card, copy, PDF, public/private, checklist, travel-date countdown.
- Community: stories with photos/videos per destination, likes, admin "Feature on Home", Home "Watch before you go" reels, /community page.
- Partners: admin adds hotels/homestays/houseboats/cabs/buses/guides; destination pages show WhatsApp/Call buttons; enquiries counted.
- Post-trip: 3 quick questions; destination pages show avg rating, median daily spend, % easy transport, tips.
- Travel Passport: stats + badges.

### How to become admin / make someone admin
1. Sign up normally on the site.
2. Server: `npm run make-admin your@email.com` (Docker: `docker compose exec backend npm run make-admin your@email.com`).
3. Log in again. After that, use Dashboard > Users > Make admin / Remove admin for others.

## 7. What makes us unique (features to build, in priority order)
1. **Plans from verified facts** – AI only arranges places from our DB; travel times from maps; show freshness ("verified 12 days ago by 8 travelers").
2. **Reality-check warnings** – season, road closures, permits, local rules (e.g. prepaid SIM doesn't work in J&K, local union taxis in Pahalgam/Gulmarg), common scams.
3. **Fair-price guide** – "you should pay ₹X–Y" for shikara, pony, cab, stay (from recent traveler reports).
4. **Posts linked to places** – every photo/video tied to a place; "Add to my trip", "Copy this trip".
5. **Plans fitted to traveler type** – family with elders / couple / solo / friends changes pace and places.
6. **Group planning** – one shared plan, family can vote; replaces the WhatsApp mess.
7. **AI auto-diary** – upload trip photos -> AI makes day-by-day diary, route map, short reel.
8. **Companion mode** (later) – live re-planning when it rains or you're late.

## 8. How AI should be used
- Use AI for: ordering places, understanding loose requests, writing friendly text, photo -> diary, summarizing recent posts, re-planning.
- Don't use AI for: inventing places/trains/prices/timings, travel times, facts without a source.
- Rule: **AI reasons and writes; facts come from our DB + maps + recent posts.** If no data -> say "not verified yet".

## 9. Simple onboarding
- Plan without signup; ask login only to save/post/share.
- One-tap Google + phone OTP.
- One input: "where, how many days, who's going".
- Mobile-first, trip viewable offline (poor signal in mountains).
- Hindi + English first.

## 10. Why people will post (motivation)
- Only ~1% of users create content -> don't depend on long posts.
- Posting should be a by-product of something they want for themselves:
  - AI auto-diary / reel from their photos.
  - "Travel passport" map of places visited.
  - Nice shareable trip link for friends/family.
- Ask 10-second questions after the trip, not "write a review" (road open? price paid? good for parents?).
- Recognition: "your tip helped 340 travelers", badges, district leaderboards.
- Locals (homestays, guides, drivers): free listing + leads in return for verifying data.
- Don't pay travelers per post (attracts fake content).

## 11. How we collect data (especially small/unknown places)
Layer 1 – Free open data (skeleton)
- OpenStreetMap (POIs, roads, villages).
- District websites (`<district>.nic.in` "Places of Interest") – best for small towns.
- State tourism sites, ASI monuments list, Wikidata/Wikipedia/Wikivoyage, Census/Railways.
- Follow licenses (OSM/Wikivoyage need attribution + share-alike). Never scrape Google Maps/Instagram.

Layer 2 – AI fills gaps
- AI drafts description, visit duration, best time, suitability from Layer 1 sources.
- Always labeled **"Not verified yet"**. AI never invents a place.

Layer 3 – Locals verify
- WhatsApp contribution: photo + voice note in local language -> AI transcribes -> review queue.
- Small paid bounties for missing places (e.g. ₹30 per verified place).
- College campus ambassadors per district.

Layer 4 – Travelers (passive)
- Photo GPS clusters at unknown spots -> "Is this a place worth adding?" (hidden gems).
- Post-trip answers keep prices/roads fresh.
- "Report a change" button on every place.

Layer 5 – Partnerships (later)
- State tourism boards, trekking clubs, college travel groups, small-town vloggers.

Trust fields on every place/fact
- `source`, `confidence_score`, `last_verified_at`, `confirmations_count`.
- Old facts lose trust over time; reliable contributors count more.

## 12. Launch plan
- Go deep in **Kashmir** first, then **Himachal**. Don't try all of India.
- Step 1: Import Kashmir places from OSM + district sites; AI drafts details (unverified).
- Step 2: Sign ~10 locals (houseboats, homestays, guides, drivers) to verify top 100 places + fair prices.
- Step 3: Launch planner on that data; turn on post-trip questions + auto-diary.
- Step 4: WhatsApp contributions + bounties for lesser-known valleys (Gurez, Bangus, Warwan...).
- Step 5: Repeat playbook in Himachal.

## 13. Roadmap (phases)
- **P0 – Security fixes**: done and tested.
- **P1 – Production basics**: cloud media, hosting + domain, Redis, monitoring, CI, remove fake data.
- **P2 – Core data model**: `Place`, `Trip`/`TripDay`/`TripStop`, `Contribution`; user posts linked to places; post likes; planner = DB + maps + LLM (structured JSON); plan without login.
- **P3 – Data pipeline (Kashmir)**: OSM/district import, AI drafts, moderation queue, local verifiers, confidence scoring.
- **P4 – Differentiators**: reality-check warnings, fair-price guide, post-trip questions, auto-diary, group planning, then companion mode.
- **P5 – Polish**: OTP login, SEO (pre-rendered place pages), PWA/offline, Hindi + regional languages.

## 14. Open points to discuss
- Hosting choice and monthly budget (VPS vs Render/Railway; Atlas tier).
- Media storage choice (R2 vs Cloudinary).
- Maps/routing provider (OSRM self-hosted vs Google/Mapbox – cost).
- Which AI provider is primary + monthly AI budget.
- OTP provider (Firebase phone vs MSG91).
- Who are the first 10 local partners in Kashmir.
- Domain name (set `PUBLIC_URL` to it for WhatsApp previews).
