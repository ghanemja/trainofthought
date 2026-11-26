/* global React */

const { useState: useTutState, useEffect: useTutEffect, useRef: useTutRef } = React;

// ─────────────────────────────────────────────────────────────────
// TUTORIAL — the welcome tour
//
// Auto-opens on a first visit (localStorage flag) and reopens from the "?"
// button in the top bar. A short walk through the app as it is now: the
// Map, a ride, changing lines, Research, Progress and More. Each step opens
// the screen it describes behind the card and rings its tab in the top bar;
// the live screen stays usable while the card is up.
// ─────────────────────────────────────────────────────────────────

const TUT_FLAG = "bu.tutorial.seen.v1";

function _paperCount() {
  try {
    const ids = new Set((window.ARXIVIS?.papers || []).map(p => p.id || p.arxiv_id || p.title));
    return ids.size;
  } catch { return 0; }
}

// show: the screen to open behind the card (or a function returning one) ·
// highlight: the top-bar tab to ring · tryIt: a screen to close the tour on.
const SLIDES = [
  {
    tag: "Welcome",
    title: "Train of Thought in a minute",
    body: "Learn a subject the way you'd ride a metro: pick a line, say how long you have, and ride it stop by stop. Each stop is one idea, taught in a few short parts. Here's where everything is.",
    show: "map",
    cta: "Show me",
  },
  {
    tag: "Map",
    title: "Every topic is a line",
    body: "The Map is home. Each coloured line is a topic and each stop one idea, about 5 minutes. Choose 5, 15 or 30 minutes and the stretch you can reach lights up; search, or click any stop to start there. Stops you've ridden get a tick, and your next ride starts after them.",
    show: "map", highlight: "map", tryIt: "map",
  },
  {
    tag: "Learn",
    title: "Ride stop to stop",
    body: "Learn plays your route as a train ride. Each stop is taught in parts: why it matters, the idea, See it (an animated diagram), how it works, common mistakes and a recall check, each on its own board along the platform. Listen reads it aloud, Full lesson puts it all on one page, and rating a stop schedules its review.",
    // a ride in progress if there is one; otherwise stay on the Map
    show: () => (window.BU_PROGRESS && window.BU_PROGRESS.current() ? "ride" : "map"), highlight: "ride",
  },
  {
    tag: "Changing lines",
    title: "Change lines where topics meet",
    body: "White pills on the map are interchanges: two topics that share an idea. When a ride reaches one, Change lines carries you onto the other topic. This page, under More, lists every interchange as a place to start.",
    show: "branch", highlight: "branch",
  },
  {
    tag: "Research",
    title: "From lessons to papers",
    body: () => `Research has three tabs. Papers: ${_paperCount() || "hundreds of"} papers, each with its key finding and a short video, linked to the stops it builds on. Open problems: gaps in the field and where to start on them. Ask: describe an idea and get an answer grounded in the map. Any concept chip starts a ride from there.`,
    show: "research", highlight: "research", tryIt: "research",
  },
  {
    tag: "Progress",
    title: "See what you've ridden",
    body: "Progress shows your stops, minutes and streak, your map with ridden stretches in full colour, how well you know each line, and your rides to resume. When stops are due for review, a review ride brings them back.",
    show: "dashboard", highlight: "dashboard", tryIt: "dashboard",
  },
  {
    tag: "More",
    title: "And a few more places",
    body: "Under More: the whole knowledge graph in 3D, full courses such as Principles of Robot Autonomy, podcasts, and the list of interchanges. Press ? in the top bar to see this tour again.",
    show: "map", highlight: "more",
    cta: "Start riding",
  },
];

function Tutorial({ open, onClose, onJumpTo, onPreview }) {
  const [idx, setIdx] = useTutState(0);
  const [ring, setRing] = useTutState(null);
  const primaryRef = useTutRef(null);
  const n = SLIDES.length, slide = SLIDES[idx], last = idx === n - 1;

  useTutEffect(() => { if (open) setIdx(0); }, [open]);

  // Open the screen this step describes, behind the card.
  useTutEffect(() => {
    const show = typeof slide.show === "function" ? slide.show() : slide.show;
    if (open && onPreview && show) onPreview(show);
  }, [open, idx]);

  // Ring the top-bar tab for this step (a screen inside More rings More).
  useTutEffect(() => {
    if (!open || !slide.highlight) { setRing(null); return undefined; }
    const measure = () => {
      const el = document.querySelector('.topbar [data-nav="' + slide.highlight + '"]')
        || document.querySelector('.topbar [data-nav-also~="' + slide.highlight + '"]');
      const r = el && el.getBoundingClientRect();
      setRing(r && r.width ? { left: r.left, top: r.top, width: r.width, height: r.height } : null);
    };
    const t = setTimeout(measure, 120);
    window.addEventListener("resize", measure);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); };
  }, [open, idx]);

  const close = () => { try { localStorage.setItem(TUT_FLAG, "1"); } catch (_) { /* private mode */ } onClose(); };
  const finish = () => { close(); if (onJumpTo) onJumpTo("map"); };
  const next = () => (last ? finish() : setIdx(i => i + 1));

  useTutEffect(() => {
    if (!open) return undefined;
    const onKey = e => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") setIdx(i => Math.min(n - 1, i + 1));
      else if (e.key === "ArrowLeft") setIdx(i => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Keyboard users start on the card's main button.
  useTutEffect(() => {
    if (open && primaryRef.current) primaryRef.current.focus({ preventScroll: true });
  }, [open]);

  if (!open) return null;
  const title = typeof slide.title === "function" ? slide.title() : slide.title;
  const body = typeof slide.body === "function" ? slide.body() : slide.body;

  return (
    <div className="metro tot-tour">
      {ring && <div className="tot-tour-ring" aria-hidden="true"
                    style={{ left: ring.left - 5, top: ring.top - 4, width: ring.width + 10, height: ring.height + 8 }} />}
      <section className="metro-card tot-tour-card" role="dialog" aria-modal="false" aria-labelledby="tot-tour-title">
        <ol className="tot-tour-steps">
          {SLIDES.map((s, i) => (
            <li key={i} className={i === idx ? "on" : i < idx ? "done" : ""}>
              <button type="button" onClick={() => setIdx(i)} aria-label={`Step ${i + 1}: ${s.tag}`}
                      aria-current={i === idx ? "step" : undefined} />
            </li>
          ))}
        </ol>
        <div aria-live="polite">
          <span className="metro-ride-tag">{idx + 1} of {n} · {slide.tag}</span>
          <h2 id="tot-tour-title" className="metro-h2">{title}</h2>
          <p>{body}</p>
        </div>
        <div className="tot-tour-foot">
          <button type="button" className="metro-linkbtn" onClick={close}>Skip the tour</button>
          <span className="tot-tour-spacer" />
          {slide.tryIt && (
            <button type="button" className="metro-btn ghost" onClick={() => { close(); if (onJumpTo) onJumpTo(slide.tryIt); }}>
              Try it now
            </button>
          )}
          {idx > 0 && <button type="button" className="metro-btn ghost" onClick={() => setIdx(i => i - 1)}>‹ Back</button>}
          <button type="button" className="metro-btn primary" ref={primaryRef} onClick={next}>
            {slide.cta || "Next ›"}
          </button>
        </div>
      </section>
    </div>
  );
}

function shouldAutoOpenTutorial() {
  try { return !localStorage.getItem(TUT_FLAG); } catch (_) { return true; }
}

window.Tutorial = Tutorial;
window.BUTutorial = { TUT_FLAG, shouldAutoOpenTutorial };
