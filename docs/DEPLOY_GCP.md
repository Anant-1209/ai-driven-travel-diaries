# Deploying Travel Diaries on Google Cloud (production)

Target architecture. Everything is in **Mumbai (`asia-south1`)**, close to Indian users.

```mermaid
flowchart LR
  U[Users - mobile / web] -->|HTTPS + WebSocket| LB[Global HTTPS Load Balancer<br/>+ Cloud Armor WAF / rate limit<br/>+ managed SSL for your domain]
  LB --> CR[Cloud Run: travel-diaries<br/>Node 22 container<br/>web app + API + Socket.io]
  CR --> DB[(MongoDB Atlas<br/>GCP Mumbai)]
  CR --> GCS[(Cloud Storage bucket<br/>photos & videos)]
  CR --> R[(Redis<br/>Upstash or Memorystore)]
  CR --> AI[Gemini / Groq / xAI]
  CR --> FB[Firebase Auth<br/>Google sign-in]
  SM[Secret Manager] -.-> CR
  CB[Cloud Build] -->|image| AR[Artifact Registry] --> CR
  MON[Cloud Monitoring<br/>uptime + alerts] -.-> LB
```

One container serves the React app, the REST API, link-preview pages and Socket.io. There's no separate frontend server to run.

> Run the commands below in **Google Cloud Shell** (browser terminal, bash) from your personal account. Don't run them on the office laptop. Replace `PROJECT_ID`, `traveldiaries.in` and the other placeholders.

---

## 0. Free tier vs paid: what you actually need

| Piece | Free option | Why it's not enough for real users | Production choice | Rough monthly cost* |
|---|---|---|---|---|
| App hosting | Cloud Run free tier (2M requests, 180k vCPU-s) | Cold starts drop WebSockets; no always-on instance | Cloud Run, `min-instances=1`, max 10 | ₹1,000–4,000 at launch; scales with traffic |
| Database | Atlas M0 (512 MB, shared) | No backups, throttled, 500 connections, no SLA | Atlas **Flex** at launch → **M10** once you have daily users (backups, metrics) | Flex ≈ ₹700–2,500; M10 ≈ ₹5,000 |
| Media | — | Container disk is wiped on every deploy | Cloud Storage bucket | ₹2 per GB stored + internet egress |
| Domain + HTTPS + DDoS | `*.run.app` URL | No custom domain in Mumbai, no WAF | HTTPS Load Balancer + Cloud Armor | ₹1,800–2,500 |
| Shared state | — | Needed as soon as there's more than one instance | Upstash Redis (pay per request) → Memorystore later | ₹0–800 / ₹3,000+ |
| Secrets | `.env` file | Leaks, no rotation | Secret Manager | < ₹50 |
| Monitoring | Cloud Logging/Monitoring free tier | Enough to start | Same + uptime checks + alerts | ₹0 |
| AI | Gemini/Groq free tiers | Free quotas run out after a few hundred users a day | Paid Gemini key, capped by `AI_DAILY_LIMIT` and caching | Usage-based; set a billing cap |

\* These are estimates. Prices change and depend on traffic, so check the [Google Cloud pricing calculator](https://cloud.google.com/products/calculator) and the Atlas pricing page before you commit. **Expect ₹6,000–12,000/month for a solid launch.**

**Always set a billing budget alert first (step 1.2).**

---

## 1. One-time project setup

### 1.1 Project and APIs
```bash
gcloud projects create PROJECT_ID --name="Travel Diaries"
gcloud config set project PROJECT_ID
gcloud billing projects link PROJECT_ID --billing-account=BILLING_ACCOUNT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com storage.googleapis.com compute.googleapis.com monitoring.googleapis.com
```
Add Firebase to **this same project** (Firebase console > Add project > pick `PROJECT_ID`). Enable Google sign-in. Register a Web app and copy its config into the `_FIREBASE_*` substitutions in `cloudbuild.yaml` (`_FIREBASE_PROJECT_ID` = `PROJECT_ID`). Use `PROJECT_ID` as the `FIREBASE_PROJECT_ID` secret too. Firebase Storage is **not** used (uploads go to the Cloud Storage bucket), so the Firebase Spark (free) plan is enough.

### 1.2 Budget alert (do this before anything costs money)
```bash
gcloud billing budgets create --billing-account=BILLING_ACCOUNT_ID \
  --display-name="Travel Diaries monthly" --budget-amount=8000INR \
  --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0
```
(The currency must match your billing account.)

### 1.3 Image registry and runtime identity
```bash
gcloud artifacts repositories create travel-diaries --repository-format=docker --location=asia-south1
gcloud iam service-accounts create travel-diaries-run --display-name="Travel Diaries runtime"
SA=travel-diaries-run@PROJECT_ID.iam.gserviceaccount.com
gcloud projects add-iam-policy-binding PROJECT_ID --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor
```
Give the **Cloud Build service account** (listed under Cloud Build > Settings) `roles/run.admin` and `roles/iam.serviceAccountUser`. That lets it deploy as `$SA`.

### 1.4 Media bucket
```bash
gcloud storage buckets create gs://PROJECT_ID-travel-diaries-media --location=asia-south1 --uniform-bucket-level-access
gcloud storage buckets add-iam-policy-binding gs://PROJECT_ID-travel-diaries-media --member=allUsers --role=roles/storage.objectViewer
gcloud storage buckets add-iam-policy-binding gs://PROJECT_ID-travel-diaries-media --member=serviceAccount:$SA --role=roles/storage.objectCreator
```
The app stores `/uploads/<name>` in the database and redirects that path to the bucket, so you can add Cloud CDN or a `media.` subdomain later (set `MEDIA_BASE_URL`) without changing any data.

### 1.5 MongoDB Atlas
1. Create a cluster on **Google Cloud / Mumbai (asia-south1)**. Start with Flex, move to M10 at launch.
2. Database Access: create user `travel_app` with *readWrite* on the app database only. Use a long random password.
3. Network Access: Cloud Run has no fixed IP by default. At launch, allow `0.0.0.0/0` and rely on the strong password plus TLS. **Later** (Roadmap 4.2), use Direct VPC egress + Cloud NAT with a static IP, or Private Service Connect (M10+), and remove `0.0.0.0/0`.
4. Turn on backups (M10: continuous cloud backup). **Practise one restore** (Roadmap gate 1.2).
5. Connection limit: `max-instances × MONGO_POOL_SIZE` must stay below the tier's connection limit (10 × 10 = 100 is safe).

### 1.6 Secrets
```bash
printf '%s' 'mongodb+srv://travel_app:...@cluster/traveldiaries?retryWrites=true&w=majority' | gcloud secrets create MONGO_URI --data-file=-
openssl rand -hex 48 | tr -d '\n' | gcloud secrets create JWT_SECRET --data-file=-
printf '%s' 'PROJECT_ID'                    | gcloud secrets create FIREBASE_PROJECT_ID --data-file=-
printf '%s' 'https://traveldiaries.in'      | gcloud secrets create CLIENT_URL --data-file=-
printf '%s' 'https://traveldiaries.in'      | gcloud secrets create PUBLIC_URL --data-file=-
printf '%s' 'GEMINI_KEY'                    | gcloud secrets create GEMINI_API_KEY --data-file=-
printf '%s' 'GROQ_KEY'                      | gcloud secrets create GROQ_API_KEY --data-file=-
printf '%s' 'rediss://default:...@....upstash.io:6379' | gcloud secrets create REDIS_URL --data-file=-
# optional: XAI_API_KEY (add it to --set-secrets in cloudbuild.yaml)
```
Use `printf` (no trailing newline). A newline inside `JWT_SECRET` or `MONGO_URI` breaks the app.

---

## 2. Build and deploy

### 2.1 Staging first (always)
```bash
git clone https://github.com/<you>/<repo>.git && cd <repo>/ai-driven-travel-diaries
gcloud builds submit --config cloudbuild.yaml \
  --substitutions=SHORT_SHA=$(git rev-parse --short HEAD),_SERVICE=travel-diaries-staging,_MIN_INSTANCES=0,_MAX_INSTANCES=2
```
Staging should use its **own database, bucket, Redis and JWT secret**. Create secrets `MONGO_URI_STAGING`, `JWT_SECRET_STAGING`, `CLIENT_URL_STAGING`, `PUBLIC_URL_STAGING`, `REDIS_URL_STAGING` and bucket `gs://PROJECT_ID-travel-diaries-media-staging`, then add `,_SECRET_SUFFIX=_STAGING,_BUCKET_SUFFIX=-staging` to the substitutions above.

### 2.2 Production
```bash
gcloud builds submit --config cloudbuild.yaml --substitutions=SHORT_SHA=$(git rev-parse --short HEAD)
```
Or connect a **Cloud Build trigger** to GitHub, so every push to `main` is tested, built and deployed. `cloudbuild.yaml` runs `npm test` before building; a failing test stops the deploy.

### 2.3 What each Cloud Run flag does
| Flag | Value | Why |
|---|---|---|
| `--min-instances` | 1 | Always one warm instance: no cold start and stable WebSockets |
| `--max-instances` | 10 | **Cost and abuse ceiling.** Traffic above this gets queued or 429s instead of an unbounded bill |
| `--concurrency` | 250 | Each open WebSocket counts as one request; Node handles hundreds of idle sockets |
| `--timeout` | 3600 | WebSockets can stay open up to 1 h (Socket.io reconnects automatically) |
| `--session-affinity` | on | Socket.io's polling fallback must return to the same instance |
| `--cpu-boost` | on | Faster cold starts |
| `--memory` | 1Gi | Room for 30 MB uploads held in memory |
| `TRUST_PROXY_HOPS` | 1 (run.app) / **2 behind the load balancer** | Correct client IP for rate limits |
| `LOG_REQUESTS` | false | Cloud Run already logs every request |

### 2.4 Redis (required before `max-instances` > 1 under real traffic)
Without Redis, each instance has its own rate-limit counters and its own Socket.io rooms. Live comments and notifications only reach users connected to the same instance.
- **Start:** Upstash Redis (serverless, `rediss://` URL, no VPC needed). Store it as secret `REDIS_URL` (step 1.6); `cloudbuild.yaml` already passes it to Cloud Run.
- **Later:** Memorystore for Redis + Direct VPC egress.
- Test (gate 1.7): open two browsers, force them onto different instances, comment in one and see it appear live in the other.

---

## 3. Custom domain, HTTPS and traffic control

Cloud Run domain mappings aren't available in every region, and Firebase Hosting rewrites don't support WebSockets. So for production use the **Global external Application Load Balancer**:

```bash
gcloud compute network-endpoint-groups create td-neg --region=asia-south1 \
  --network-endpoint-type=serverless --cloud-run-service=travel-diaries
gcloud compute backend-services create td-backend --global --load-balancing-scheme=EXTERNAL_MANAGED
gcloud compute backend-services add-backend td-backend --global \
  --network-endpoint-group=td-neg --network-endpoint-group-region=asia-south1
gcloud compute url-maps create td-urlmap --default-service=td-backend
gcloud compute ssl-certificates create td-cert --domains=traveldiaries.in,www.traveldiaries.in --global
gcloud compute target-https-proxies create td-https-proxy --url-map=td-urlmap --ssl-certificates=td-cert
gcloud compute addresses create td-ip --global
gcloud compute forwarding-rules create td-https --global --load-balancing-scheme=EXTERNAL_MANAGED \
  --address=td-ip --target-https-proxy=td-https-proxy --ports=443
gcloud compute addresses describe td-ip --global --format='value(address)'   # point DNS A records here
```
Also create an HTTP→HTTPS redirect (Console > Load balancing > add frontend on port 80 with redirect).

Then lock the service so nobody can bypass the load balancer:
```bash
gcloud run services update travel-diaries --region=asia-south1 \
  --ingress=internal-and-cloud-load-balancing --update-env-vars=TRUST_PROXY_HOPS=2
```
Also change `_TRUST_PROXY_HOPS` to `'2'` in `cloudbuild.yaml` (or in the trigger), otherwise the next deploy resets it to 1.
Add `traveldiaries.in` to **Firebase Auth > Settings > Authorized domains**.

### 3.1 Cloud Armor (edge protection)
```bash
gcloud compute security-policies create td-armor
# Per-IP throttle at the edge (generous: Indian mobile carriers share IPs)
gcloud compute security-policies rules create 1000 --security-policy=td-armor --expression="true" \
  --action=throttle --rate-limit-threshold-count=600 --rate-limit-threshold-interval-sec=60 \
  --conform-action=allow --exceed-action=deny-429 --enforce-on-key=IP
# OWASP rules, in PREVIEW mode first (logs only) - destination HTML editing can trigger XSS rules
gcloud compute security-policies rules create 2000 --security-policy=td-armor \
  --expression="evaluatePreconfiguredWaf('sqli-v33-stable')" --action=deny-403 --preview
gcloud compute backend-services update td-backend --global --security-policy=td-armor
```

### 3.2 The traffic-control layers
| Layer | Protects against | Where |
|---|---|---|
| Cloud Armor | Floods, bots, OWASP attacks, per-IP bursts | Load balancer |
| Cloud Run `max-instances` / `concurrency` | Runaway cost, overload | Cloud Run |
| App rate limits (per account, per IP for guests) | Spam, brute force, scraping | `middlewares/rateLimiter.js` (`RATE_LIMIT_*_MAX`) |
| AI daily cap + response cache + in-flight de-dup | AI bill spikes | `AI_DAILY_LIMIT`, `services/ai.service.js` |
| Listing cache (60 s) | DB load from viral traffic | `POST_CACHE_TTL_SECONDS` |
| Mongo pool size | DB connection exhaustion | `MONGO_POOL_SIZE` |
| Upload cap + magic-byte check | Storage abuse, malicious files | `UPLOAD_MAX_MB` |

---

## 4. Monitoring and alerts (Console > Monitoring)
1. **Uptime checks:** `https://traveldiaries.in/healthz` and `/readyz` every minute from 3 regions. Alert after 2 failures.
2. **Alert policies:** Cloud Run 5xx ratio > 2% for 5 min; p95 latency > 2 s; instance count = max-instances (you're at the ceiling); Atlas CPU > 80% (Atlas alerts).
3. **Log-based alert:** message contains `AI daily limit` (users are getting "AI busy").
4. **Error Reporting** picks up `severity=ERROR` JSON logs automatically.
5. Send alerts to email and your phone (Google Cloud mobile app).

---

## 5. Release checklist (every production deploy)
Run on **staging** first, then on production right after the deploy:
- [ ] `npm test` passed in Cloud Build (it gates the deploy)
- [ ] `/healthz` 200 and `/readyz` 200
- [ ] Home page loads, images show, no CSP errors in the browser console
- [ ] Sign up with email, sign out, sign in; **Continue with Google** works on the real domain
- [ ] Open a destination: map tiles, route, comments, live reader count
- [ ] Post a comment from browser A and see it appear live in browser B
- [ ] Upload a photo and a short video to a story; refresh; media loads from the bucket
- [ ] Plan a trip with AI, save it, share on WhatsApp: the preview card shows title and image
- [ ] Subscribe to the newsletter; a duplicate subscribe still says "subscribed"
- [ ] Admin dashboard loads users, posts, comments, partners
- [ ] Error rate and latency normal in Cloud Run metrics for 15 minutes

### Rollback (takes seconds)
```bash
gcloud run revisions list --service=travel-diaries --region=asia-south1
gcloud run services update-traffic travel-diaries --region=asia-south1 --to-revisions=PREVIOUS_REVISION=100
```
Database changes must stay backward compatible for one release, so a rollback never needs a DB restore.

---

## 6. Load test before launch (gate 1.9)
```bash
# On staging, temporarily: RATE_LIMIT_API_MAX=100000 (a single load-test machine is one IP)
k6 run -e BASE_URL=https://staging.traveldiaries.in -e PLACE=pahalgam loadtest/k6-browse.js
```
Pass criteria: error rate < 1%, API p95 < 800 ms, page p95 < 1.2 s at 300 virtual users, and no Atlas CPU alarms. Afterwards, restore the normal limits.

---

## 7. Running elsewhere
- **Single VPS (Docker):** `docker compose -f docker-compose.prod.yml up -d --build`. nginx serves on port 80. Put Cloudflare in front for HTTPS/DDoS and keep `GCS_BUCKET` empty to use the `uploads` volume.
- **Local dev:** see the project README.
