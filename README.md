---
title: Train of Thought
emoji: 🚆
colorFrom: red
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
short_description: Learn any subject as a train ride over a knowledge graph
---

# 🚆 Train of Thought

*by Brain University*

Learn a subject the way you'd ride a metro. Train of Thought draws an
LLM-curated knowledge graph as a transit map: every topic is a line, every
concept a stop, and a lesson is a ride from one stop to the next.

- **Map:** pick a line and how long you have (5, 15 or 30 minutes) and the map
  plans a ride. Search, or start at any stop. Stops you've ridden get a tick.
- **Learn:** a 3D train ride. Each stop is taught in short parts (why it
  matters, the idea, an animated **See it** diagram, how it works, common
  mistakes, a recall check), each on its own board along the platform.
  Rating a stop schedules its review (SM-2 spaced repetition).
- **Changing lines:** where two topics share an idea the map draws an
  interchange, and a ride can switch onto the other topic there.
- **Research:** arXiv papers scored for novelty and rigour, open problems, and
  an "Ask" box, all linked back to the stops they build on.
- **Progress:** rides, minutes, streaks and how well you know each line, synced
  with the backend so it survives a cleared browser.
- **More:** the whole graph in 3D, full courses (including the
  [PoRA Atlas](courses/pora/README.md) for *Principles of Robot Autonomy*) and
  podcasts.

> **Status:** working prototype. Frontend: zero-build React in `design/`,
> served as static files. Backend: FastAPI in `api/`.

---

## Run it locally

```bash
pip install -r requirements.txt

# Optional: richer lessons and research answers
export ANTHROPIC_API_KEY=sk-ant-...

# Backend on :8090 and the app on :8091 (auth off for local use)
scripts/demo_start.sh
```

Then open <http://localhost:8091/Brain%20University.html>. Without an API key
or the optional graph database everything still works, on the wiki-only graph
and heuristic answers.

## Deploy

| Part | Where | Config |
|------|-------|--------|
| App (static `design/`) | Netlify | [`netlify.toml`](netlify.toml) |
| API, free tier (default) | Hugging Face Space `train-of-thought-api` | [`scripts/deploy_hf_space.py`](scripts/deploy_hf_space.py), [`Dockerfile`](Dockerfile) |
| API, always on | Render service `train-of-thought-api` | [`render.yaml`](render.yaml) (staging: [`render.staging.yaml`](render.staging.yaml)) |

1. Deploy the API: `python3 scripts/deploy_hf_space.py` creates the Space and
   prints its URL (or use the Render blueprint).
2. Deploy the app on Netlify with `BU_API_BASE` set to that URL; the build bakes
   it into `design/config.js`. Without it the deployed app runs offline: maps,
   rides and lessons work, but nothing syncs and Research can't ask the API.
3. Set the API's `CORS_ORIGINS` to the Netlify URL.

Step-by-step guides: [HF_SPACES_DEPLOY.md](HF_SPACES_DEPLOY.md) (free path)
and [DEPLOY.md](DEPLOY.md) (Render, backups, staging, monitoring).

---

## What's in here

```
design/                    The app: zero-build React (window globals + in-browser Babel)
  Brain University.html    → app shell: top bar, routing, deep links
  screens/metro-*.jsx      → Map, Learn (the 3D ride), lesson page, Research, Progress
  lesson-kit.jsx           → how a stop is taught (parts, Markdown, TeX)
  lesson-visuals.jsx       → the animated "See it" diagram for each stop
  lesson_cards.js          → lessons built from the wiki (scripts/build_lesson_cards.py)
  progress.js              → rides, ratings and reviews; local + synced with the API
  tutorial.jsx             → the welcome tour (? in the top bar)
  screens/*.jsx            → older screens still reachable from More

api/                       FastAPI backend
  server.py                → learning routes: graph, lessons, walks, /progress,
                             spaced repetition, research, podcasts
  auth.py                  → bearer-token auth over mutating endpoints

agents/                    Lessons, retrieval, research scoring, media
  persistence.py           → walks, events and SR cards (SQLite or Postgres)
  spaced_repetition.py     → SM-2 scheduling
  curriculum.py            → lesson-card generator (fast / LLM-rich)
  proposal_responder.py    → "Ask": text → matched concepts → grounded answer
  arxivis_rigor.py         → the 10-point rigour score for papers
  video_generator.py       → narrated mp4 explainers

graph/                     Knowledge-graph plumbing
  obsidian_loader.py       → any folder of .md notes → networkx graph
  clusters.py              → Louvain communities = the map's lines

atp/                       Database layer (SQLAlchemy; SQLite or Postgres) plus the
                           ATP agent-certification API from Brain University. The
                           app has no agent screens; see docs/ATP.md.

wiki/concepts/             The concept notes lessons are built from
courses/pora/              The Principles of Robot Autonomy atlas
scripts/                   Build, deploy and CI scripts (ci_smoke.py, build_frontend.mjs, …)
```

## How it works

- **Graph as curriculum.** Louvain clusters of the concept graph become lines;
  concepts become stops; real cross-cluster links become interchanges.
- **Lessons from the wiki.** `scripts/build_lesson_cards.py` lifts each concept
  page's sections (definition, key equations, intuition, applications, common
  mistakes, examples) into a lesson card. Rerun it after editing the wiki.
- **See it.** `design/lesson-visuals.jsx` draws each stop as a step-through
  diagram computed by running the real method on a small example: Kruskal
  picking edges, a particle filter finding a robot, A* against Dijkstra, PID and
  LQR responses, Q-learning values spreading back from a goal, and so on.
- **Remembering.** Rating a stop feeds SM-2; due stops come back as a review
  ride. Rides and ratings go to the API through an outbox that survives being
  offline, and `GET /progress` restores them.
- **Research.** Papers are projected onto the concept graph and scored for
  novelty (concept rarity and new links) and rigour (evidence level, sample
  size, replication, conflicts of interest and six more checks).

## Checks

```bash
ruff check atp api scripts/check_integrity.py scripts/ci_smoke.py
python3 scripts/ci_smoke.py        # API end to end + the app in Chromium (needs playwright)
```

CI runs these on every push (`.github/workflows/ci.yml`), plus a Postgres
migration and row-level-security job.

## License

Proprietary.
