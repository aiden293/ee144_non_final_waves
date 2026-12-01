(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const SEA = 120; // y of still-water level in the journey scene
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* =========================================================
     Seafloor profile (scene coordinates, 1000 x 400)
     Deep ocean on the left, rising to a beach on the right.
     ========================================================= */
  const FLOOR = [
    [0, 360], [180, 362], [540, 366], [610, 330], [700, 270],
    [760, 240], [900, 130], [935, 120], [1000, 88],
  ];

  function floorY(x) {
    for (let i = 0; i < FLOOR.length - 1; i++) {
      const [x0, y0] = FLOOR[i];
      const [x1, y1] = FLOOR[i + 1];
      if (x >= x0 && x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
    return FLOOR[FLOOR.length - 1][1];
  }

  const D_MAX = floorY(540) - SEA;
  const depthAt = (x) => Math.max(floorY(x) - SEA, 3);

  // Cause-specific seafloor feature near the source (x ≈ 150).
  const CAUSES = {
    earthquake: {
      name: "an earthquake",
      floor: [[0, 360], [120, 361], [120, 346], [200, 346], [200, 362]],
      source: [160, 340],
      text: "Movement on a fault suddenly lifts part of the seafloor, and the whole column of water above it is lifted too.",
    },
    landslide: {
      name: "a submarine landslide",
      floor: [[0, 360], [90, 361], [125, 336], [160, 344], [215, 362]],
      source: [150, 334],
      text: "Sediment and rock suddenly slide down an underwater slope, and the moving mass pushes the water in front of it aside.",
    },
    volcano: {
      name: "a volcanic eruption",
      floor: [[0, 360], [80, 361], [138, 296], [162, 296], [220, 362]],
      source: [150, 290],
      text: "An eruption suddenly changes the shape of the volcano and seafloor, forcing the water above and around it to move.",
    },
  };
  let cause = "earthquake";

  function floorPath() {
    const feat = CAUSES[cause].floor;
    const lastFeatX = feat[feat.length - 1][0];
    const pts = feat.concat(FLOOR.filter(([x]) => x > lastFeatX));
    return "M" + pts.map(([x, y]) => `${x} ${y}`).join(" L") + " L1000 400 L0 400Z";
  }

  /* =========================================================
     Conceptual wave shape.
     These mappings are qualitative only: shallower water ->
     slower, shorter, taller, steeper. They are NOT a physical
     model and produce no real-world numbers.
     ========================================================= */
  function waveAt(xc) {
    const r = Math.min(depthAt(xc) / D_MAX, 1);   // 1 = deep, -> 0 = shallow
    const back = 25 + 165 * r;                       // half-width behind crest
    const front = back * (0.45 + 0.55 * r);          // front face narrows near shore
    const height = 6 + 68 * Math.pow(1 - r, 2.2);    // height builds near shore
    const speed = 25 + 120 * r;                      // px per second (visual only)
    return { r, back, front, height, speed };
  }

  function surfaceY(x, xc, w) {
    const s = x > xc ? w.front : w.back;
    return SEA - w.height * Math.exp(-(((x - xc) / s) ** 2));
  }

  /* =========================================================
     Journey scene
     ========================================================= */
  const $ = (id) => document.getElementById(id);
  const waterEl = $("water");
  const surfaceEl = $("surface");
  const floorEl = $("floor");
  const sourceEl = $("source");
  const pulseEl = $("pulse");

  const STAGES = [
    {
      x: 150,
      title: "1. Generation",
      body: () =>
        `A large volume of seawater is suddenly displaced, here by ${CAUSES[cause].name}. ` +
        CAUSES[cause].text + " The disturbance reaches from the seafloor to the surface, and a tsunami " +
        "starts to travel outward from the source.",
    },
    {
      x: 420,
      title: "2. Open ocean",
      body: () =>
        "In the open ocean the tsunami has a very long wavelength (more than 200 km), a small amplitude, " +
        "and it travels fast, about as fast as a jet plane. Ships at sea barely notice it. The ocean is deep, " +
        "but the wavelength is so long that the depth is still less than L/20, so a tsunami is classified as " +
        "a shallow-water wave.",
    },
    {
      x: 730,
      title: "3. Approaching shore",
      body: () =>
        "As the seafloor rises and the water gets shallower, the tsunami slows down and its wavelength gets " +
        "shorter. The wave's energy is now packed into less water, so its amplitude starts to build up.",
    },
    {
      x: 885,
      title: "4. At the coast",
      body: () =>
        "Near the coast the wave is slower and shorter than in the open ocean, but much taller and steeper " +
        "(its steepness H/L has increased). Water can surge onto land and then withdraw, so the coast is at " +
        "risk of flooding. This drawing shows the idea only; it does not predict how far a real tsunami would reach.",
    },
  ];
  const START_X = STAGES[0].x;
  const END_X = STAGES[STAGES.length - 1].x;

  let xc = START_X;
  let target = START_X;
  let playing = false;
  let step = 0;
  let lastT = null;
  let rafId = null;

  const stageFor = (x) => (x < 260 ? 0 : x < 600 ? 1 : x < 820 ? 2 : 3);

  function drawScene() {
    const w = waveAt(xc);

    let d = `M0 400 L0 ${surfaceY(0, xc, w).toFixed(1)}`;
    let line = `M0 ${surfaceY(0, xc, w).toFixed(1)}`;
    for (let x = 4; x <= 1000; x += 4) {
      const seg = ` L${x} ${surfaceY(x, xc, w).toFixed(1)}`;
      d += seg;
      if (x <= 940) line += seg;
    }
    waterEl.setAttribute("d", d + " L1000 400Z");
    surfaceEl.setAttribute("d", line);

    // Amplitude marker: still water level up to the crest.
    // (Wave height H is crest-to-trough; this single-crest drawing has
    // no trough, so the marker is labelled A, not H.)
    // No wavelength bracket: L is crest-to-next-crest, and there is
    // only one crest here, so a bracket over the hump would mislead.
    const crest = SEA - w.height;
    setLine("mk-A", xc, SEA, xc, crest);
    const aText = $("mk-Atext");
    aText.setAttribute("x", xc + 8);
    aText.setAttribute("y", Math.min(SEA - w.height / 2 + 5, SEA - 4));

    // Source pulse only during generation
    sourceEl.style.display = xc < 260 ? "" : "none";

    updateMeters(w);

    const s = stageFor(xc);
    if (s !== step) {
      step = s;
      updateText();
    }
  }

  function setLine(id, x1, y1, x2, y2) {
    const el = $(id);
    el.setAttribute("x1", x1);
    el.setAttribute("y1", y1);
    el.setAttribute("x2", x2);
    el.setAttribute("y2", y2);
  }

  function updateMeters(w) {
    const speedPct = 15 + 85 * w.r;
    const lenPct = ((w.back + w.front) / 380) * 100;
    const hPct = 6 + 94 * ((w.height - 6) / 68);
    $("m-speed").style.width = speedPct + "%";
    $("m-len").style.width = lenPct + "%";
    $("m-height").style.width = hPct + "%";
    $("l-speed").textContent = w.r > 0.7 ? "Fast" : w.r > 0.3 ? "Slowing down" : "Slow";
    $("l-len").textContent = w.r > 0.7 ? "Very long" : w.r > 0.3 ? "Getting shorter" : "Short";
    $("l-height").textContent = w.height < 12 ? "Small" : w.height < 40 ? "Building up" : "Tall and steep";
  }

  function updateText() {
    $("step-title").textContent = STAGES[step].title;
    $("step-body").textContent = STAGES[step].body();
    document.querySelectorAll("#stepper button").forEach((b) => {
      if (+b.dataset.step === step) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });
    $("back").disabled = xc <= START_X && target <= START_X;
    // During Play the target is the coast, but Next can still stop the
    // run and go to the next stage, so only disable it when idle at the end.
    $("next").disabled = !playing && target >= END_X;
  }

  function tick(t) {
    if (lastT === null) lastT = t;
    const dt = Math.min((t - lastT) / 1000, 0.05);
    lastT = t;

    if (xc < target) {
      xc = Math.min(target, xc + waveAt(xc).speed * dt);
      drawScene();
    }

    if (xc >= target) {
      rafId = null;
      lastT = null;
      if (playing) setPlaying(false);
      updateText();
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  function moveTo(x) {
    if (x <= xc || reduceMotion) {
      // Going back (or reduced motion): jump directly.
      cancelAnimationFrame(rafId);
      rafId = null;
      lastT = null;
      xc = x;
      target = x;
      step = -1;
      drawScene();
      updateText();
      return;
    }
    target = x;
    updateText();
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  // True only after the user pauses a Play run part-way; the Play
  // button then reads "Resume" and continues from the same spot.
  let paused = false;

  function setPlaying(on) {
    playing = on;
    if (on) paused = false;
    const btn = $("play");
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "Pause" : xc >= END_X ? "Replay" : paused ? "Resume" : "Play";
  }

  // Stop any Play run before a manual move, so the moving target of a
  // Play run (END_X) never decides where Back or Next goes.
  function stopPlay() {
    if (playing) target = xc;
    paused = false;
    setPlaying(false);
  }

  // Navigation rules (same no matter what the wave is doing):
  //  - Next: the first stage beyond where the wave is now heading.
  //  - Back: the nearest stage strictly behind the wave's current position.
  // Back always moves backward and Next always moves forward, even mid-animation.
  $("next").addEventListener("click", () => {
    stopPlay();
    const nextStage = STAGES.find((s) => s.x > Math.max(xc, target) + 1);
    if (nextStage) moveTo(nextStage.x);
  });

  $("back").addEventListener("click", () => {
    stopPlay();
    const prev = [...STAGES].reverse().find((s) => s.x < xc - 1);
    moveTo(prev ? prev.x : START_X);
  });

  $("play").addEventListener("click", () => {
    if (playing) {
      // Pause where the wave is; the button becomes "Resume".
      target = xc;
      paused = true;
      setPlaying(false);
      updateText();
      return;
    }
    // Replay: from the coast, jump back to Generation first.
    if (xc >= END_X) moveTo(START_X);
    // Play / Resume: continue from the current position to the coast.
    setPlaying(true);
    moveTo(END_X);
    if (reduceMotion) setPlaying(false);
  });

  document.querySelectorAll("#stepper button").forEach((b) =>
    b.addEventListener("click", () => {
      stopPlay();
      moveTo(STAGES[+b.dataset.step].x);
    })
  );

  /* =========================================================
     Cause selector (radio group with arrow-key support)
     ========================================================= */
  const causeBtns = [...document.querySelectorAll(".cause")];

  function selectCause(btn, focus) {
    causeBtns.forEach((b) => {
      const on = b === btn;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    if (focus) btn.focus();
    cause = btn.dataset.cause;
    floorEl.setAttribute("d", floorPath());
    const [sx, sy] = CAUSES[cause].source;
    pulseEl.setAttribute("cx", sx);
    pulseEl.setAttribute("cy", sy);
    if (step === 0) updateText();
  }

  causeBtns.forEach((btn, i) => {
    btn.addEventListener("click", () => selectCause(btn, false));
    btn.addEventListener("keydown", (e) => {
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      selectCause(causeBtns[(i + dir + causeBtns.length) % causeBtns.length], true);
    });
  });

  /* =========================================================
     Compare figures
     ========================================================= */
  const CMP = {
    deep: { H: 7, back: 110, front: 110, sea: 92, floor: 150, color: "#1f4e79", dash: "" },
    shore: { H: 62, back: 46, front: 20, sea: 92, floor: 124, color: "#b3261e", dash: "7 4" },
  };

  function cmpPath(c, cx) {
    let d = "";
    for (let x = 0; x <= 400; x += 3) {
      const s = x > cx ? c.front : c.back;
      const y = c.sea - c.H * Math.exp(-(((x - cx) / s) ** 2));
      d += (x ? " L" : "M") + x + " " + y.toFixed(1);
    }
    return d;
  }

  function el(tag, attrs) {
    const e = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  function drawCmp(svgId, key) {
    const svg = $(svgId);
    const c = CMP[key];
    const line = cmpPath(c, 200);
    svg.append(
      el("path", { d: line + ` L400 160 L0 160Z`, fill: "#d9e6ef" }),
      el("line", { x1: 0, y1: c.sea, x2: 400, y2: c.sea, stroke: "#5b564d", "stroke-dasharray": "2 4" }),
      el("rect", { x: -2, y: c.floor, width: 404, height: 170 - c.floor, fill: "url(#hatch)", stroke: "#1f1d1a", "stroke-width": 1.2 }),
      el("path", { d: line, fill: "none", stroke: c.color, "stroke-width": 2, "stroke-dasharray": c.dash })
    );
    const t = el("text", { x: 10, y: c.floor - 8, fill: "#1f1d1a", "font-size": 13, "font-style": "italic", "font-family": "Georgia, serif" });
    t.textContent = key === "deep" ? "deep water" : "shallow water";
    svg.append(t);
  }

  function drawOverlay() {
    const svg = $("cmp-overlay");
    svg.append(el("line", { x1: 0, y1: 92, x2: 400, y2: 92, stroke: "#5b564d", "stroke-dasharray": "2 4" }));
    for (const key of ["deep", "shore"]) {
      svg.append(el("path", {
        d: cmpPath(CMP[key], 200), fill: "none", stroke: CMP[key].color,
        "stroke-width": 2.5, "stroke-dasharray": CMP[key].dash,
      }));
    }
    const t = el("text", { x: 8, y: 110, fill: "#5b564d", "font-size": 12, "font-style": "italic", "font-family": "Georgia, serif" });
    t.textContent = "still water level";
    svg.append(t);
  }

  drawCmp("cmp-deep", "deep");
  drawCmp("cmp-shore", "shore");
  drawOverlay();

  const figs = $("compare-figs");
  const overlayFig = figs.querySelector(".cfig-wide");
  const viewBtns = document.querySelectorAll(".view-toggle button");
  viewBtns.forEach((b) =>
    b.addEventListener("click", () => {
      viewBtns.forEach((o) => o.setAttribute("aria-selected", String(o === b)));
      const overlay = b.dataset.view === "overlay";
      figs.classList.toggle("overlay", overlay);
      overlayFig.hidden = !overlay;
    })
  );

  /* =========================================================
     Knowledge check
     ========================================================= */
  const QUIZ = [
    {
      q: "A tsunami passes under a ship in the open ocean, where the water is about 4,000 m deep. What does the crew most likely notice?",
      options: ["Almost nothing", "A wall of water rising over the deck", "The ship is pulled down toward the seafloor"],
      answer: 0,
      why: "In the deep ocean a tsunami has a very long wavelength and a small amplitude, so it does not affect ships. Its energy is spread through the whole water column, from the surface to the seafloor.",
    },
    {
      q: "A tsunami has a wavelength of 213 km and travels over water 4,000 m deep. What kind of wave is it there?",
      options: ["Deep-water wave", "Transitional wave", "Shallow-water wave"],
      answer: 2,
      why: "A wave is a shallow-water wave when d ≤ L/20. Here L/20 = 213 km / 20 ≈ 10.7 km, and 4 km is much less than that. Even the deep ocean is “shallow” for a tsunami.",
    },
    {
      q: "In deep water a tsunami has L ≈ 213 km and S ≈ 713 km/h. Near shore it has L ≈ 10.6 km and S ≈ 36 km/h. Using S = L / T, what happens to the period T?",
      options: ["T gets much shorter near shore", "T stays about the same, roughly 18 minutes", "T gets much longer near shore"],
      answer: 1,
      why: "T = L / S. Deep water: 213 / 713 ≈ 0.30 h ≈ 18 min. Near shore: 10.6 / 36 ≈ 0.29 h ≈ 18 min. Speed and wavelength both drop, but the period stays the same.",
    },
    {
      q: "A friend says: “A tsunami gets taller near the coast because the shallow seafloor gives it extra energy.” Is that right?",
      options: [
        "Yes, the seafloor pushes energy into the wave",
        "No, the tsunami loses all of its energy in the deep ocean",
        "No, energy is conserved; the same energy is packed into less water, so the height builds up",
      ],
      answer: 2,
      why: "As the tsunami slows in shallow water, its energy is conserved but squeezed into a shorter, shallower wave. The water has nowhere to go but up, so the amplitude builds up.",
    },
    {
      q: "An earthquake, a submarine landslide, and a volcanic eruption can all start a tsunami. What do they have in common?",
      options: [
        "They all suddenly displace a large volume of seawater",
        "They all heat the water",
        "They all happen only near the coast",
      ],
      answer: 0,
      why: "Each one causes a sudden change in the seafloor or pushes into the water, which moves the whole water column above it. That displaced water is what starts the wave.",
    },
  ];

  const LETTERS = ["A", "B", "C", "D"];
  const quizList = $("quiz-list");
  const quizScore = $("quiz-score");
  const quizReset = $("quiz-reset");
  let quizAnswered = 0;
  let quizCorrect = 0;

  function buildQuiz() {
    quizList.textContent = "";
    quizAnswered = 0;
    quizCorrect = 0;
    quizScore.textContent = "";
    quizReset.hidden = true;
    QUIZ.forEach((item, qi) => {
      const li = document.createElement("li");
      li.className = "quiz-item";
      const p = document.createElement("p");
      p.className = "quiz-q";
      p.id = `quiz-q${qi}`;
      p.textContent = item.q;
      const opts = document.createElement("div");
      opts.className = "quiz-opts";
      opts.setAttribute("role", "group");
      opts.setAttribute("aria-labelledby", p.id);
      const fb = document.createElement("p");
      fb.className = "quiz-fb";
      fb.setAttribute("aria-live", "polite");
      item.options.forEach((text, oi) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "quiz-opt";
        const letter = document.createElement("span");
        letter.className = "quiz-letter";
        letter.textContent = `${LETTERS[oi]}.`;
        b.append(letter, ` ${text}`);
        b.addEventListener("click", () => {
          const right = oi === item.answer;
          opts.querySelectorAll("button").forEach((o, k) => {
            o.disabled = true;
            if (k === item.answer) o.classList.add("is-right");
          });
          if (!right) b.classList.add("is-wrong");
          fb.innerHTML = `<b>${right ? "Correct." : `Not quite. The answer is ${LETTERS[item.answer]}.`}</b> `;
          fb.append(item.why);
          quizAnswered++;
          if (right) quizCorrect++;
          if (quizAnswered === QUIZ.length) {
            quizScore.textContent = `You got ${quizCorrect} of ${QUIZ.length}.`;
            quizReset.hidden = false;
          }
        });
        opts.append(b);
      });
      li.append(p, opts, fb);
      quizList.append(li);
    });
  }
  quizReset.addEventListener("click", buildQuiz);
  buildQuiz();

  /* =========================================================
     Init
     ========================================================= */
  selectCause(causeBtns[0], false);
  step = -1;
  drawScene();
  updateText();
  setPlaying(false);
})();
