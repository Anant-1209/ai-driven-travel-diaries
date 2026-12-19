# AI Driven Travel Diaries 🌍✨

Travel Diaries is a professional, AI-powered travel platform inspired by modern editorial standards (like Lonely Planet). It helps explorers discover destinations, generate intelligent itineraries, and share authentic travel stories.

## 🚀 Features
- **🎬 Plan this reel**: paste a travel reel/vlog link or caption. We find the places it names (never invented ones), match them to our verified guides, warn when they're far apart, suggest a realistic number of days and build the trip in one tap.
- **✨ Smart AI Trip Planner**: tell it who's going (family with elders, kids, couple, friends, solo), your pace, interests, date and starting city. Plans are built on our verified destination data, and a **"Verified before you go"** panel shows the season check, live alerts and fair prices, sourced from travelers and not the AI.
- **🚧 Live travel alerts**: travelers post road closures, permit rules, scams and mobile-signal issues; others confirm or dispute them, and alerts expire automatically unless re-confirmed.
- **💰 Fair-price guide**: what travelers actually paid (stay, cab, pony, shikara, guide, meals), shown only after 3+ reports, with outliers removed. **"Am I being overcharged?"** checks any quote against it.
- **💸 Group expense splitter**: log who paid what during the trip; it shows who owes whom in the fewest payments and sends the summary on WhatsApp. Your logged costs then help you answer the post-trip price questions.
- **🤖 WanderBot**: A specialized travel assistant chatbot.
- **🗺️ Destinations Mega-Menu**: Regional categorization for Indian destinations.
- **🧭 Community tour packages**: Search diaries first, then reusable public routes that include the destination; select map-listed stops to generate and publish another route.
- **📰 Editorial Experience**: Premium horizontal scrolls, bento grids, and typography.
- **🛡️ Secure Community**: JWT-based authentication with Zod validation and toxicity filtering for comments.

## 🛠️ Tech Stack
- **Frontend**: React, Tailwind CSS, Flowbite, Redux Toolkit.
- **Backend**: Node.js, Express, MongoDB, Socket.io.
- **AI Integration**: Google Gemini, xAI (Grok), Groq.
- **Deployment**: one Node service serves the web app, API and live updates. Free start: Render (`render.yaml`) + MongoDB Atlas + Cloudinary. Scale-up: Google Cloud Run (`cloudbuild.yaml`, [docs/DEPLOY_GCP.md](docs/DEPLOY_GCP.md)).

## ▶️ Run locally
Requires **Node 20 or 22** (Node 25+ breaks the Google/JWT libraries) and a MongoDB connection string.
```bash
cp .env.example .env            # set MONGO_URI, JWT_SECRET, FIREBASE_PROJECT_ID, an AI key
npm install && npm run seed     # sample destinations (optional)
npm run dev                     # API on http://localhost:3000
cd client && npm install && npm run dev   # web app on http://localhost:5173
```
Email/password sign-up also requires a Resend API key and a sender address verified in Resend (`RESEND_API_KEY` and `RESEND_FROM`). New accounts must verify the 6-digit code emailed to them before they can sign in. Google sign-in continues to use Google's verified email claim.

Destination search shows matching community diaries first and saved public tour packages second. Place discovery combines Geoapify results within 50 km with a small Travel Diaries curated must-see baseline for Mumbai, Pune, and Dwarka, then groups places by straight-line distance: destination (up to 25 km), nearby (25–100 km), and wider region (over 100 km). Curated entries provide coverage when map listings are missing; they are recommendations, not verified visitor-count rankings. Geoapify popularity is a ranking signal only. Nearby rail stations are shown separately. Selected stops are enriched with matching Wikipedia summaries and Wikimedia Commons thumbnails when available; image pages link to their creator and license details, and missing source data is not invented. A signed-in traveler can select 2–8 stops and generate a route-backed public package. Geoapify calculates an approximate driving route through those stops where possible; routes with disconnected places are labeled without fabricated driving estimates, and the AI itinerary is constrained to the selected places. Public tour pages use descriptive canonical URLs and are included in the sitemap. Personal trips remain separate from searchable tour packages.

Public blog pages include a sanitized article body in the initial HTML response, so search engines and link readers that do not execute JavaScript can read the post. Interactive rendering continues in the client.

External place discovery uses Geoapify Geocoding, Places, and Routing APIs. Create a Geoapify account and API key, then set `GEOAPIFY_API_KEY` in the API environment; a Google Cloud project is not needed. The feature returns a clear setup message when this key is absent. Never expose this key through a `VITE_` variable. Distances shown on discovery cards are straight-line approximations; the selected package route uses a separate approximate driving estimate. Keep Geoapify and OpenStreetMap attribution visible in the interface.
Or with Docker: `docker compose up --build`.

## ✅ Tests
```bash
npm test                         # backend: in-memory MongoDB, AI simulated, no network calls
cd client && npm run build       # client compiles
```

## 📚 Docs
- [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md): security & production audit, what was fixed, what's open
- [docs/DEPLOY_GCP.md](docs/DEPLOY_GCP.md): step-by-step Google Cloud deployment, costs, traffic control, release checklist
- [docs/ROADMAP.md](docs/ROADMAP.md): phased roadmap with gate tests for every step
- [docs/PITCH.md](docs/PITCH.md): positioning, differentiation, growth loops, pitch deck outline
- [docs/PROJECT_NOTES.md](docs/PROJECT_NOTES.md): product vision and data strategy

## 📜 License
This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---
© 2026 Travel Diaries™ — Beyond Horizons.
