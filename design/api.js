// Brain University — frontend API client.
//
// Talks to api/server.py (FastAPI). When BU_API_BASE is unset OR an endpoint
// errors, read-only methods fall back to the local BU_DATA mock so the UI
// keeps working in design / static demo mode.
//
// Configure once at boot:
//   window.BU_API_BASE = "http://localhost:8090";
//   window.BU_USER_ID  = "anon-" + crypto.randomUUID();
//
// Auth: every request attaches Authorization: Bearer <token> from
// sessionStorage.bu_auth_token, minted by the page's silent demo sign-in
// (window.BU_AUTH in Brain University.html). Requests first wait (bounded)
// for that sign-in so they carry the token. A 401 asks BU_AUTH for a fresh
// token and retries once; if it still fails the helper throws an error
// tagged {unauthorized:true, status:401}: read methods fall back to the
// BU_DATA mock, writes report the failure. Nothing here reloads the page
// (there is no login screen to send anyone to; reloading only re-ran the
// same sign-in, in a loop when the server refused it). A 403
// (authenticated, insufficient role) NEVER clears the session — helpers
// throw an error tagged {forbidden:true} and write methods surface
// {ok:false, forbidden:true} to the caller.
//
// All methods are async + return plain JS objects.

(function () {
  const log = (...a) => console.log("[BU_API]", ...a);
  const base = () => (window.BU_API_BASE || "").replace(/\/+$/, "");
  const user = () => window.BU_USER_ID || "anon";
  const live = () => Boolean(base());

  function authHeader() {
    try {
      const tok = sessionStorage.getItem("bu_auth_token");
      return tok ? { "Authorization": `Bearer ${tok}` } : {};
    } catch (_) { return {}; }
  }

  const AUTH_WAIT_MS = 8000;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const auth = () => window.BU_AUTH || null;
  const currentToken = () => {
    try { return sessionStorage.getItem("bu_auth_token"); } catch (_) { return null; }
  };

  // fetch() with the bearer token. Waits (at most AUTH_WAIT_MS) for the
  // page's silent sign-in, so the first calls don't race it. On 401: ask
  // BU_AUTH for a fresh token (shared + rate-limited there) and retry once.
  // A 401 that survives is thrown tagged {unauthorized:true}; never reloads.
  async function authFetch(url, init = {}) {
    const a = auth();
    if (a && a.ready) {
      try { await Promise.race([a.ready, sleep(AUTH_WAIT_MS)]); } catch (_) {}
    }
    const send = tok => fetch(url, {
      ...init,
      headers: { ...(init.headers || {}), ...(tok ? { "Authorization": `Bearer ${tok}` } : {}) },
    });
    const tok = currentToken();
    let r = await send(tok);
    if (r.status === 401 && a && a.refresh) {
      const fresh = await a.refresh(tok);
      if (fresh && fresh !== tok) r = await send(fresh);
    }
    if (r.status === 401) {
      const e = new Error("401 — not signed in to the backend");
      e.status = 401;
      e.unauthorized = true;
      throw e;
    }
    return r;
  }

  // 403 = authenticated but lacking role (e.g. viewer submitting HITL).
  // Unlike 401 this must NOT nuke the session: throw a tagged error so
  // callers can render a role message instead of the offline fallback.
  function handleForbidden(r) {
    if (r.status !== 403) return r;
    const e = new Error("403 — forbidden (requires a higher role)");
    e.forbidden = true;
    e.status = 403;
    throw e;
  }

  async function jget(path, params) {
    if (!live()) throw new Error("BU_API_BASE not set");
    const url = new URL(base() + path);
    if (params) Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v);
    });
    const r = await authFetch(url.toString());
    handleForbidden(r);
    if (!r.ok) throw new Error(`GET ${path} → ${r.status}`);
    return r.json();
  }

  async function jpost(path, body) {
    if (!live()) throw new Error("BU_API_BASE not set");
    const r = await authFetch(base() + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    handleForbidden(r);
    if (!r.ok) throw new Error(`POST ${path} → ${r.status}`);
    return r.json();
  }

  async function jpostMultipart(path, formData) {
    if (!live()) throw new Error("BU_API_BASE not set");
    const r = await authFetch(base() + path, { method: "POST", body: formData });
    handleForbidden(r);
    if (!r.ok) throw new Error(`POST ${path} → ${r.status}`);
    return r.json();
  }

  function mediaUrl(p) {
    if (!p) return null;
    if (p.startsWith("http")) return p;
    return base() + "/media/" + p.replace(/^data\/sessions\/media\//, "");
  }

  const API = {
    live,
    mediaUrl,
    // Shared bearer-token fetch (see authFetch above) for screens that add
    // their own endpoints, e.g. the vault's knowledge methods.
    authFetch,

    // ─── Health / graph ─────────────────────────────────────────────
    health:    () => jget("/health"),
    graph:     () => jget("/graph"),

    // ─── Trailhead / lesson ─────────────────────────────────────────
    async trailhead({ interest = "", n = 5 } = {}) {
      try { return await jget("/trailhead", { user_id: user(), interest, n }); }
      catch (e) {
        log("trailhead fallback", e.message);
        if (!window.BU_DATA) throw e;
        return { cards: (window.BU_DATA.FOUNDATION_PICKS || []).slice(0, n) };
      }
    },

    async lesson({ node, mode = "auto", interest = "", level = "" }) {
      try { return await jget("/lesson", { node, mode, interest, level }); }
      catch (e) {
        log("lesson fallback", e.message);
        if (!window.BU_DATA) throw e;
        return window.BU_DATA.lessonFor(node);
      }
    },

    // ─── Walks ──────────────────────────────────────────────────────
    walkStart: (start_node, planned) =>
      jpost("/walks/start", { user_id: user(), start_node, planned }),

    walkEvent: (walk_id, body) =>
      jpost(`/walks/${walk_id}/event`, { user_id: user(), ...body }),

    walkComplete: (walk_id) => jpost(`/walks/${walk_id}/complete`),

    // ─── Podcast ────────────────────────────────────────────────────
    podcastScript: ({ topic, length = "medium",
                       source_kind = "wiki", source_id = null,
                       angle = "" }) =>
      jget("/podcast/script", { topic, length, source_kind, source_id, angle }),

    podcastRender: (script, voice_backend = null) =>
      jpost("/podcast/render", { script, voice_backend }),

    podcastInterject: ({ script, turn_index, question }) =>
      jpost("/podcast/interject", { script, turn_index, question }),

    briefing: (node, interest = "") =>
      jget("/briefing", { node, interest }),

    // ─── Socratic ───────────────────────────────────────────────────
    socraticStart: (node) =>
      jpost("/socratic/start", { user_id: user(), node }),

    socraticStep: (session_id, answer) =>
      jpost("/socratic/step", { session_id, answer }),

    // ─── Spaced repetition / heatmap ────────────────────────────────
    srReview: (node, quality) =>
      jpost("/sr/review", { user_id: user(), node, quality }),

    srDue: (limit = 10) =>
      jget("/sr/due", { user_id: user(), limit }),

    heatmap: () => jget("/heatmap", { user_id: user() }),

    // ─── Feedback / propose / voice / citation / ingest ────────────
    feedback: (target_kind, target_id, thumb, note = "") =>
      jpost("/feedback", { user_id: user(), target_kind, target_id, thumb, note }),

    propose: (text) => jpost("/propose", { user_id: user(), text }),

    async voice(blob, lang = "en") {
      const fd = new FormData();
      fd.append("audio", blob, "voice.webm");
      fd.append("lang", lang);
      return jpostMultipart("/voice", fd);
    },

    citation: (claim, paperIds, k = 3) =>
      jget("/citation", { claim, papers: (paperIds || []).join(","), k }),

    arxivIngest: (interests, lookback_days = 1, max_per_interest = 5) =>
      jpost("/ingest/arxiv", { interests, lookback_days, max_per_interest }),

    // ─── Animated explainer (3b1b style) ─────────────────────────────
    animationScript: ({ passage, voiceover_hint = "", try_manim = false }) =>
      jpost("/animation/script", { passage, voiceover_hint, try_manim }),

    // ─── Papers library ──────────────────────────────────────────────
    papers: ({ q = "", limit = 200 } = {}) => jget("/papers", { q, limit }),
    paper:  (paper_id) => jget("/papers/" + encodeURIComponent(paper_id)),

    // ─── Local podcast (offline / no-API NotebookLM clone) ──────────
    podcastLocal: ({ source, mode = "auto", length = "medium", tts = "edge" }) =>
      jpost("/podcast/local", { source, mode, length, tts }),
    podcastLocalStatus: () => jget("/podcast/local/status"),
    podcastLocalInterject: ({ mp3, question, recent_quote = "", voice_backend = "kokoro" }) =>
      jpost("/podcast/local/interject",
            { mp3, question, recent_quote, voice_backend }),

    // ─── Background jobs (async render so the request doesn't block) ─
    podcastRenderAsync: (script, voice_backend = null) =>
      jpost("/podcast/render/async", { script, voice_backend }),
    podcastLocalAsync: ({ source, mode = "auto", length = "medium", tts = "edge" }) =>
      jpost("/podcast/local/async", { source, mode, length, tts }),
    jobStatus: (id) => jget("/jobs/" + encodeURIComponent(id)),

    // Submit an async job, poll until done/error, return the result payload.
    // onTick(status) fires each poll for progress UI.
    async runJob(submitFn, { interval = 2000, timeoutMs = 600000, onTick } = {}) {
      const { job_id } = await submitFn();
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        await new Promise(r => setTimeout(r, interval));
        let s;
        try { s = await API.jobStatus(job_id); } catch { continue; }
        if (onTick) onTick(s);
        if (s.status === "done") return s.result;
        if (s.status === "error") throw new Error(s.error || "job failed");
      }
      throw new Error("job timed out");
    },
  };

  window.BU_API = API;
  log("ready, live=" + live());
})();
