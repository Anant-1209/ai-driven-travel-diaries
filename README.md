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
