const SAVE_KEY = "hsb-career-v2";
const POSITIONS = ["QB", "RB", "WR", "LB", "CB"];
const DIFFICULTIES = ["VARSITY", "ALL-STATE", "LEGEND"];
const WEEKS = 10;
const SIGN_AFTER = 10;

const COLORS = [
  ["#1b2a6b", "#f2f2f2"],
  ["#b8860b", "#ffffff"],
  ["#7a1f2b", "#f0c75e"],
  ["#0f5132", "#ffffff"],
  ["#4b2a7b", "#f2f2f2"],
  ["#a4161a", "#ffffff"],
  ["#0b6e6e", "#ffffff"],
  ["#5a3a1a", "#f0c75e"],
  ["#2f3e46", "#f2f2f2"],
  ["#6b1f4a", "#f2f2f2"],
];

const app = document.getElementById("app");
const data = { states: [], byState: {}, colleges: [] };

const ui = {
  screen: "home",
  tab: "home",
  mode: "dynasty",
  stateCode: "AL",
  classification: null,
  region: null,
  statePage: 0,
  selectedOffer: null,
  week: null,
  quickGame: null,
  lastQuick: null,
  message: "",
};

let career = loadCareer() ?? blankCareer();

function blankCareer() {
  return {
    firstName: "Dayo",
    lastName: "Howland",
    position: "QB",
    stars: 3,
    difficulty: "VARSITY",
    school: null,
    week: 1,
    wins: 0,
    losses: 0,
    ties: 0,
    schedule: [],
    stock: 3.0,
    visitsLeft: 3,
    offers: [],
    committed: null,
    finished: false,
    stats: { pass: 0, rush: 0, rec: 0, td: 0 },
    games: [],
  };
}

function loadCareer() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveCareer() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(career));
  } catch {
    /* storage can be full or blocked */
  }
}

/* ---------- data ---------- */

async function loadData() {
  const [states, alabama, colleges] = await Promise.all([
    fetch("high-school/data/states.json").then((r) => r.json()),
    fetch("high-school/data/alabama-2026-2028.json").then((r) => r.json()),
    fetch("rb/html5game/Colleges.txt")
      .then((r) => r.text())
      .catch(() => ""),
  ]);

  data.states = states.states;
  data.byState.AL = alabama;
  data.colleges = colleges
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

// CLAY for Clay-Chalkville, PC for Pell City, SCC for St. Clair County.
function schoolCode(name) {
  const base = name
    .replace(/\b(high school|senior high|school|academy)\b/gi, "")
    .replace(/[.,]/g, "")
    .trim();
  const head = base.split("-")[0].trim();
  const words = head.split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words.map((word) => word[0]).join("").slice(0, 4).toUpperCase();
}

function schoolColor(id) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 100000;
  return COLORS[hash % COLORS.length];
}

function stateData(code = ui.stateCode) {
  return data.byState[code] ?? null;
}

function stateStatus(code) {
  return data.states.find((state) => state.abbreviation === code)?.status ?? "planned";
}

function classes() {
  const state = stateData();
  if (!state) return [];
  return [...(state.classificationSystem.public ?? []), ...(state.classificationSystem.private ?? [])];
}

function regionOptions() {
  const state = stateData();
  if (!state) return [];
  if (ui.classification === "ALL CONFERENCES") {
    return state.regions.map((region) => ({
      label: `${region.classification} R${region.region}`,
      classification: region.classification,
      region: region.region,
    }));
  }
  return state.regions
    .filter((region) => region.classification === ui.classification)
    .map((region) => ({
      label: `REGION ${region.region}`,
      classification: region.classification,
      region: region.region,
    }));
}

function schoolsFor(classification, region) {
  const state = stateData();
  const block = state?.regions.find(
    (entry) => entry.classification === classification && entry.region === region,
  );
  return block?.schools ?? [];
}

/* ---------- season ---------- */

function makeSchedule(school) {
  const pool = schoolsFor(school.classification, school.region).filter(
    (entry) => entry.id !== school.id,
  );
  const schedule = [];
  for (let week = 1; week <= WEEKS; week += 1) {
    const opponent = pool[(week - 1) % Math.max(pool.length, 1)];
    if (!opponent) break;
    schedule.push({ week, opponent, home: week % 2 === 1, score: null, oppScore: null });
  }
  return schedule;
}

function stars(stock) {
  const full = Math.max(1, Math.min(5, Math.round(stock)));
  return "★".repeat(full) + "·".repeat(5 - full);
}

// A week is eight plays, so the opponent has to score in the same range.
function opponentStrength(difficulty) {
  const base = { VARSITY: 7, "ALL-STATE": 14, "LEGEND": 21 }[difficulty] ?? 7;
  const spread = { VARSITY: 14, "ALL-STATE": 18, "LEGEND": 21 }[difficulty] ?? 14;
  return base + Math.floor(Math.random() * (spread / 7 + 1)) * 7;
}

function startWeek() {
  const game = ui.mode === "quick" ? ui.quickGame : career.schedule[career.week - 1];
  if (!game) return;
  const oppTarget = opponentStrength(career.difficulty);
  ui.week = {
    game,
    plays: 0,
    maxPlays: 8,
    ourScore: 0,
    theirScore: oppTarget,
    oppTarget,
    down: 1,
    toGo: 10,
    ballOn: 25,
  };
  ui.screen = "week";
  render();
}

function resolvePlay(kind) {
  const week = ui.week;
  if (!week) return;

  const rating = career.stock / 5;
  const roll = Math.random();
  let yards = 0;
  let note = "";

  const receiver = career.position === "WR";
  const trackStats = ui.mode !== "quick";
  if (kind === "run") {
    yards = Math.max(-2, Math.round(2 + roll * 9 * (0.7 + rating * 0.6)));
    if (trackStats && career.position === "RB") career.stats.rush += Math.max(0, yards);
    note = yards >= 0 ? `${career.lastName.toUpperCase()} RUNS FOR ${yards}` : `${career.lastName.toUpperCase()} STOPPED FOR A LOSS`;
  } else if (kind === "short") {
    yards = Math.max(0, Math.round(3 + roll * 10 * (0.8 + rating * 0.7)));
    if (trackStats) {
      if (receiver) career.stats.rec += yards;
      else career.stats.pass += yards;
    }
    note = `COMPLETE FOR ${yards}`;
  } else {
    const complete = roll + rating * 0.35 > 0.55;
    yards = complete ? Math.round(18 + roll * 26) : 0;
    if (complete) {
      if (trackStats) {
        if (receiver) career.stats.rec += yards;
        else career.stats.pass += yards;
      }
      note = `DEEP BALL: ${yards} YARDS`;
    } else {
      note = "INCOMPLETE";
    }
  }

  week.ballOn += yards;
  week.toGo -= yards;
  week.plays += 1;

  if (week.ballOn >= 100) {
    week.ourScore += 7;
    if (trackStats) career.stats.td += 1;
    week.ballOn = 25;
    week.toGo = 10;
    week.down = 1;
    note += " — TOUCHDOWN!";
  } else if (week.toGo <= 0) {
    week.down = 1;
    week.toGo = 10;
  } else {
    week.down += 1;
    if (week.down > 4) {
      week.down = 1;
      week.toGo = 10;
      week.ballOn = Math.min(week.ballOn, 40);
      note += " — TURNOVER ON DOWNS";
    }
  }

  week.note = note;

  if (week.plays >= week.maxPlays) {
    finishWeek();
    return;
  }
  render();
}

function finishWeek() {
  const week = ui.week;
  if (!week) return;

  if (ui.mode === "quick") {
    ui.lastQuick = {
      school: ui.quickGame.school,
      opponent: ui.quickGame.opponent,
      us: week.ourScore,
      them: week.oppTarget,
    };
    ui.quickGame.score = week.ourScore;
    ui.quickGame.oppScore = week.oppTarget;
    ui.week = null;
    ui.screen = "quick-result";
    render();
    return;
  }

  const margin = week.ourScore - week.oppTarget;
  if (margin > 0) career.wins += 1;
  else if (margin < 0) career.losses += 1;
  else career.ties += 1;

  const game = week.game;
  game.score = week.ourScore;
  game.oppScore = week.oppTarget;
  career.games.push({ week: game.week, opponent: game.opponent.name, us: game.score, them: game.oppScore });

  const performance = Math.min(1, week.ourScore / 28);
  const bump = margin >= 0 ? 0.2 + performance * 0.35 : -0.12 + performance * 0.3;
  career.stock = Math.max(1, Math.min(5, Number((career.stock + bump).toFixed(1))));

  refreshOffers();
  maybeOffer();

  if (career.week >= WEEKS) career.finished = true;
  else career.week += 1;
  ui.week = null;
  ui.screen = "hub";
  saveCareer();
  render();
}

function tierFor(stock) {
  if (stock >= 4.2) return "SCHOLARSHIP";
  if (stock >= 3.3) return "PREFERRED WALK-ON";
  return "WALK-ON";
}

function refreshOffers() {
  for (const offer of career.offers) {
    if (career.stock >= 4.2) offer.tier = "SCHOLARSHIP";
    else if (offer.tier !== "SCHOLARSHIP") offer.tier = tierFor(career.stock);
  }
}

function maybeOffer() {
  if (!career.offers.length && career.stock < 3) return;
  const cap = 2 + Math.floor(career.stock);
  if (career.offers.length >= cap) return;
  if (career.stock < 3) return;
  if (!data.colleges.length) return;

  const seed = career.firstName.length + career.lastName.length + career.offers.length * 7 + career.week * 3;
  const college = data.colleges[seed % data.colleges.length];
  if (career.offers.some((offer) => offer.college === college)) return;

  career.offers.push({
    college,
    tier: tierFor(career.stock),
    interest: Math.min(99, Math.round(28 + career.stock * 11)),
    visits: 0,
  });
}

function simRest() {
  if (!career.school) return;
  while (career.week <= WEEKS) {
    const game = career.schedule[career.week - 1];
    if (!game) break;
    const target = opponentStrength(career.difficulty);
    const ours = Math.max(0, Math.round(target + (Math.random() - 0.45) * 18 + career.stock * 2));
    game.score = ours;
    game.oppScore = target;
    if (ours >= target) career.wins += 1;
    else career.losses += 1;
    career.games.push({ week: game.week, opponent: game.opponent.name, us: ours, them: target });
    career.stats.td += Math.floor(Math.random() * 2) + 1;
    career.stats.pass += 90 + Math.round(Math.random() * 120);
    career.stock = Math.min(5, Number((career.stock + (ours >= target ? 0.12 : -0.06)).toFixed(1)));
    maybeOffer();
    if (career.week >= WEEKS) {
      career.finished = true;
      break;
    }
    career.week += 1;
  }
  saveCareer();
  render();
}

function commit(offer) {
  if (!offer) return;
  if (!career.finished) return;
  career.committed = offer.college;
  career.offers = career.offers.map((entry) => ({ ...entry }));
  saveCareer();
  ui.screen = "recap";
  render();
}

/* ---------- render ---------- */

function render() {
  const openScreens = [
    "home",
    "career",
    "state",
    "class",
    "region",
    "school",
    "saves",
    "credits",
    "howto",
  ];
  if (!career.school && !openScreens.includes(ui.screen)) ui.screen = "home";
  app.dataset.theme =
    ui.screen === "hub" || ui.screen === "week" || ui.screen === "recap" || ui.screen === "quick-result"
      ? "recruit"
      : "navy";

  const screens = {
    home: renderHome,
    saves: renderSaves,
    credits: renderCredits,
    howto: renderHowTo,
    "quick-result": renderQuickResult,
    career: renderCareer,
    state: renderState,
    class: renderClass,
    region: renderRegion,
    school: renderSchool,
    hub: renderHub,
    week: renderWeek,
    recap: renderRecap,
  };

  app.innerHTML = (screens[ui.screen] ?? renderCareer)();
  bind();
}

function renderMenuCard(title, sub, action, value, style = "") {
  return `<button class="card ${style}" data-action="${action}"${value ? ` data-value="${value}"` : ""}>
    <span class="card-title">${title}</span>
    <span class="card-sub">${sub}</span>
  </button>`;
}

function renderHome() {
  const hasCareer = Boolean(career.school);
  const record = `${career.wins}-${career.losses}${career.ties ? `-${career.ties}` : ""}`;

  const dynasty = renderMenuCard(
    hasCareer ? "Continue" : "Dynasty",
    hasCareer
      ? `${escapeHtml(career.school.name.replace(/\s+High School$/i, ""))} · ${record} · WK ${Math.min(career.week, SIGN_AFTER)}`
      : "Build a program · play your senior season",
    "go-dynasty",
    null,
    "primary",
  );
  const quick = renderMenuCard("Quick Play", "Exhibition · any two schools, one game", "go-quick");
  const retro = renderMenuCard("Retro Bowl", "The full game · run, pass and play defense", "open-retro");
  const saves = renderMenuCard("Saves &amp; Backups", "Export or load your career", "screen", "saves");
  const credits = renderMenuCard("Credits", "The people and data behind this game", "screen", "credits");
  const howto = renderMenuCard("How to Play", "Controls and tips", "screen", "howto");

  const panels = {
    home: dynasty + retro + quick + saves,
    play: dynasty + retro + quick + howto,
    extras: saves + howto + credits,
  };

  const tab = (id, label) =>
    `<button data-action="tab" data-value="${id}" class="${ui.tab === id ? "active" : ""}">${label}</button>`;

  return `
    <h1>High School Bowl</h1>
    <p class="eyebrow">Senior season · college offers</p>

    <div class="tabs">
      ${tab("home", "Home")}
      ${tab("play", "Play")}
      ${tab("extras", "Extras")}
    </div>

    <div class="menu-grid">${panels[ui.tab] ?? panels.home}</div>

    <p class="foot">Retro Bowl opens in the same tab · use the Menu button to come back</p>
  `;
}

function renderSaves() {
  const hasCareer = Boolean(career.school);
  return `
    <h2>Saves &amp; Backups</h2>
    <p class="eyebrow">One career in this browser</p>

    <section class="panel">
      <div class="panel-title"><span>Current career</span></div>
      ${
        hasCareer
          ? `<ul class="list-clean">
              <li>${escapeHtml(career.firstName)} ${escapeHtml(career.lastName)} · ${career.position}</li>
              <li>${escapeHtml(career.school.name)} · ${escapeHtml(career.school.classification)} region ${career.school.region}</li>
              <li>Record ${career.wins}-${career.losses}${career.ties ? `-${career.ties}` : ""} · week ${Math.min(career.week, SIGN_AFTER)} of ${SIGN_AFTER}</li>
              <li>Stock ${stars(career.stock)} ${career.stock.toFixed(1)} · ${career.offers.length} offer(s)</li>
            </ul>`
          : `<p class="empty" style="padding:24px 8px">No career yet. Start one from the menu.</p>`
      }
    </section>

    <div class="grid cols-3" style="margin-top:14px">
      <button data-action="export-save" ${hasCareer ? "" : "disabled"}>Export</button>
      <button data-action="import-save">Import</button>
      <button data-action="reset-career" ${hasCareer ? "" : "disabled"}>Delete</button>
    </div>
    <input id="import-file" type="file" accept="application/json,.json" hidden />

    <div class="row">
      <button class="icon-btn" data-action="screen" data-value="home">&lt;</button>
      <span class="badge">Export writes a small JSON file</span>
    </div>
  `;
}

function renderCredits() {
  return `
    <h2>Credits</h2>
    <p class="eyebrow">High School Bowl</p>

    <section class="panel">
      <div class="panel-title"><span>This game</span></div>
      <ul class="list-clean">
        <li>Code, design and text: this repository</li>
        <li>School data: AHSAA 2026-2028 football publication</li>
        <li>Pixel font: Press Start 2P, SIL Open Font License</li>
        <li>College names: the Retro Bowl build in <span class="gold">rb/</span></li>
        <li class="muted">Fan game. Not affiliated with New Star Games.</li>
      </ul>
    </section>

    <div class="row">
      <button class="icon-btn" data-action="screen" data-value="home">&lt;</button>
      <span class="badge">Public build</span>
    </div>
  `;
}

function renderHowTo() {
  return `
    <h2>How to Play</h2>
    <p class="eyebrow">Seniors season</p>

    <section class="panel">
      <div class="panel-title"><span>Steps</span></div>
      <ul class="list-clean">
        <li>1. Pick a state, class, region and school</li>
        <li>2. Play ten weeks, eight plays a week</li>
        <li>3. Run keeps the clock. Short pass is safe. Deep pass is a big gain or nothing</li>
        <li>4. Wins and yards raise your stock (1 to 5 stars)</li>
        <li>5. Offers come at 3 stars. Visit a school to raise its interest</li>
        <li>6. Sign after week 10</li>
      </ul>
    </section>

    <div class="row">
      <button class="icon-btn" data-action="screen" data-value="home">&lt;</button>
      <span class="badge">Eight plays a week</span>
    </div>
  `;
}

function renderQuickResult() {
  const last = ui.lastQuick;
  if (!last) return renderHome();
  const won = last.us > last.them;
  const tied = last.us === last.them;
  return `
    <h1>Final</h1>
    <p class="eyebrow">Exhibition</p>

    <section class="panel result-panel">
      <div class="panel-title"><span>Score</span></div>
      <ul class="list-clean">
        <li>${escapeHtml(last.school.name.replace(/\s+High School$/i, ""))} — ${last.us}</li>
        <li>${escapeHtml(last.opponent.name.replace(/\s+High School$/i, ""))} — ${last.them}</li>
        <li class="${won ? "green" : tied ? "gold" : "red"}">${won ? "Win" : tied ? "Tie" : "Loss"}</li>
      </ul>
    </section>

    <div class="grid cols-2" style="margin-top:14px">
      <button class="primary" data-action="quick-again">Play Again</button>
      <button data-action="screen" data-value="home">Menu</button>
    </div>
  `;
}

function renderCareer() {
  return `
    <h1><span class="shield"></span> New Career <span class="shield"></span></h1>
    <p class="eyebrow">High school football · senior season</p>

    <div class="grid cols-2" style="align-items:start">
      <section class="panel">
        <div class="panel-title"><span>Your Name</span></div>
        <div class="field">
          <label for="first">First Name</label>
          <input id="first" data-field="firstName" value="${escapeHtml(career.firstName)}" maxlength="14" />
        </div>
        <div class="field">
          <label for="last">Last Name</label>
          <input id="last" data-field="lastName" value="${escapeHtml(career.lastName)}" maxlength="14" />
        </div>
      </section>

      <section class="panel">
        <div class="panel-title"><span>Face</span></div>
        <div style="display:flex;justify-content:center;padding:10px 0">
          <div style="width:150px;height:100px;background:#5fbf6a;border:2px solid #fff;border-radius:6px;display:grid;place-items:center;font-size:44px">🧑🏽</div>
        </div>
      </section>
    </div>

    <section class="panel" style="margin-top:16px">
      <div class="panel-title"><span>Setup</span></div>
      <div class="grid cols-3">
        <div>
          <button class="value-btn" data-action="cycle-position">${career.position}</button>
          <button class="value-btn" data-action="cycle-stars">${career.stars} STAR</button>
        </div>
        <div>
          <button class="value-btn" data-action="start-school">${career.school ? career.school.name.toUpperCase() : "…SELECT SCHOOL"}</button>
          <button class="value-btn" data-action="start-school">CHANGE</button>
        </div>
        <div>
          <button class="value-btn" data-action="cycle-difficulty">${career.difficulty}</button>
          <button class="value-btn" data-action="cycle-difficulty">CHANGE</button>
        </div>
      </div>
    </section>

    <div class="row career-actions">
      <button class="icon-btn" data-action="reset-career">NEW</button>
      <button class="primary" data-action="random-character">Random Character</button>
      <button class="primary" data-action="continue" ${career.school ? "" : "disabled"}>Continue</button>
    </div>

    ${
      career.school
        ? `<p class="foot">Starting at ${escapeHtml(career.school.name)} · ${escapeHtml(career.school.classification)} region ${career.school.region}</p>`
        : `<p class="foot">Pick a school to start your senior season</p>`
    }
  `;
}

function renderState() {
  const perPage = 16;
  const pages = Math.ceil(data.states.length / perPage);
  const page = Math.min(ui.statePage, pages - 1);
  const slice = data.states.slice(page * perPage, page * perPage + perPage);

  return `
    <h2>Starting High School</h2>
    <p class="eyebrow">Select State</p>
    <div class="grid cols-4 grid-fill">
      ${slice
        .map((state) => {
          const loaded = state.status === "loaded";
          return `<button class="school-btn" data-action="pick-state" data-value="${state.abbreviation}" ${
            loaded ? "" : "disabled"
          }>${escapeHtml(state.name)}${loaded ? "" : " · NO DATA"}</button>`;
        })
        .join("")}
    </div>
    <div class="row" style="margin-top:16px">
      <button class="icon-btn" data-action="screen" data-value="career">&lt;</button>
      <div class="row" style="gap:8px">
        <button class="icon-btn" data-action="state-page" data-value="${page - 1}" ${page === 0 ? "disabled" : ""}>&lt;</button>
        <span class="badge">${page + 1} / ${pages}</span>
        <button class="icon-btn" data-action="state-page" data-value="${page + 1}" ${
          page >= pages - 1 ? "disabled" : ""
        }>&gt;</button>
      </div>
      <span class="badge">${data.states.filter((state) => state.status === "loaded").length} state(s) with data</span>
    </div>
  `;
}

function renderClass() {
  const options = [...classes(), "ALL CONFERENCES"];
  return `
    <h2>Starting High School</h2>
    <p class="eyebrow">Select Classification / League</p>
    <div class="grid cols-4 grid-fill">
      ${options
        .map(
          (option) =>
            `<button class="school-btn" data-action="pick-class" data-value="${escapeHtml(option)}">${escapeHtml(option)}</button>`,
        )
        .join("")}
    </div>
    <div class="row" style="margin-top:16px">
      <button class="icon-btn" data-action="screen" data-value="state">&lt;</button>
      <span class="badge">${escapeHtml(data.states.find((s) => s.abbreviation === ui.stateCode)?.name ?? "")}</span>
      <span></span>
    </div>
  `;
}

function renderRegion() {
  const options = regionOptions();
  return `
    <h2>Starting High School</h2>
    <p class="eyebrow">Select Conference / Region</p>
    <div class="grid cols-4 grid-fill">
      ${options
        .map(
          (option) => `<button class="school-btn" data-action="pick-region" data-value="${escapeHtml(
            option.classification,
          )}|${option.region}" ${option.classification === "SINGLE-A" ? 'style="opacity:.9"' : ""}>${escapeHtml(
            option.label,
          )}</button>`,
        )
        .join("")}
    </div>
    <div class="row" style="margin-top:16px">
      <button class="icon-btn" data-action="screen" data-value="class">&lt;</button>
      <span class="badge">${escapeHtml(ui.classification ?? "")}</span>
      <span></span>
    </div>
  `;
}

function renderSchool() {
  const schools = schoolsFor(ui.classification, ui.region);
  return `
    <h2>Starting High School</h2>
    <p class="eyebrow">Select School</p>
    <div class="grid cols-4 grid-fill">
      ${schools
        .map((school) => {
          const [primary, alt] = schoolColor(school.id);
          return `<button class="school-btn" data-action="pick-school" data-value="${school.id}" style="background:${primary};color:${alt}">${escapeHtml(
            school.name.replace(/\s+High School$/i, ""),
          )}</button>`;
        })
        .join("")}
    </div>
    <div class="row" style="margin-top:16px">
      <button class="icon-btn" data-action="screen" data-value="region">&lt;</button>
      <span class="badge">${escapeHtml(ui.classification ?? "")} · region ${ui.region ?? ""}</span>
      <span></span>
    </div>
  `;
}

function renderHub() {
  const school = career.school;
  if (!school) return renderCareer();

  const games = career.schedule;
  const game = games[career.week - 1];
  const selected = career.offers[ui.selectedOffer ?? 0];
  const canCommit = career.finished && Boolean(selected);
  const playable = !career.finished && Boolean(game);

  return `
    <div class="topbar">
      <div class="chip-record">${career.wins}-${career.losses}${career.ties ? `-${career.ties}` : ""}</div>
      <div class="school-title"><span class="shield"></span> ${escapeHtml(school.name.replace(/\s+High School$/i, ""))} <span class="shield"></span></div>
      <div class="chip-record">WK ${Math.min(career.week, SIGN_AFTER)}</div>
    </div>
    <p class="eyebrow">Senior Season</p>

    <div class="strip" style="grid-template-columns:repeat(${Math.max(games.length, 1)}, minmax(0, 1fr))">
      ${games
        .map((entry) => {
          const done = entry.score !== null;
          const current = entry.week === career.week;
          return `<div class="col ${current ? "current" : ""}">
            <div class="code">${done ? `${entry.score}-${entry.oppScore}` : `WK ${entry.week}`}</div>
            <div class="name">${escapeHtml(schoolCode(entry.opponent.name))}</div>
            <div class="code">${entry.home ? "H" : "A"}</div>
          </div>`;
        })
        .join("")}
    </div>

    <div class="hub">
      <div class="left">
        <section class="panel">
          <div class="panel-title"><span>School · Offer · Interest</span></div>
          ${
            career.offers.length
              ? `<table class="offers">
                  <tbody>
                    ${career.offers
                      .map(
                        (offer, index) => `<tr data-action="select-offer" data-value="${index}" class="${
                          index === (ui.selectedOffer ?? 0) ? "selected" : ""
                        }">
                          <td>${escapeHtml(offer.college)}</td>
                          <td class="gold">${escapeHtml(offer.tier)}</td>
                          <td>${offer.interest}%</td>
                        </tr>`,
                      )
                      .join("")}
                  </tbody>
                </table>`
              : `<div class="empty">No schools yet. Play to get noticed.</div>`
          }
        </section>
      </div>

      <div class="right">
        <section class="panel">
          <div class="panel-title"><span>This Week</span></div>
          <ul class="list-clean">
            <li class="muted">${
              career.finished || !game
                ? "Season complete"
                : `vs ${escapeHtml(game.opponent.name.replace(/\s+High School$/i, ""))}`
            }</li>
            <li>${career.offers.length ? `${career.offers.length} offer(s) on the table` : "No offers yet"}</li>
          </ul>
        </section>

        <section class="panel">
          <div class="panel-title"><span>Your Stock</span></div>
          <ul class="list-clean">
            <li class="gold">${stars(career.stock)} ${career.position} ${career.stock.toFixed(1)}</li>
            <li>Visits left ${career.visitsLeft} / 3</li>
            <li>Sign after wk ${SIGN_AFTER}</li>
            <li class="muted">Wants: stable coach</li>
          </ul>
        </section>
      </div>
    </div>

    <div class="hub-actions">
      <button class="icon-btn" data-action="reset-career" title="New career">NEW</button>
      <button class="icon-btn" data-action="screen" data-value="home" title="Menu">MENU</button>
      <button data-action="visit" ${career.visitsLeft > 0 && selected ? "" : "disabled"}>Visit</button>
      <button data-action="commit" ${canCommit ? "" : "disabled"}>Commit</button>
      <button data-action="sim" ${career.finished ? "disabled" : ""}>Sim</button>
      ${
        career.finished
          ? `<button class="primary" data-action="recap">Recap &gt;</button>`
          : `<button class="primary" data-action="play" ${playable ? "" : "disabled"}>Play wk ${Math.min(
              career.week,
              SIGN_AFTER,
            )} &gt;</button>`
      }
    </div>

    ${
      career.committed
        ? `<p class="foot green">Committed to ${escapeHtml(career.committed)}</p>`
        : `<p class="foot">${escapeHtml(ui.message || "Play well to raise your stock and earn offers")}</p>`
    }
  `;
}

function renderWeek() {
  const week = ui.week;
  if (!week) return renderHub();
  const game = week.game;
  return `
    <div class="topbar">
      <div class="chip-record">${week.ourScore}-${week.theirScore}</div>
      <div class="school-title">vs ${escapeHtml(schoolCode(game.opponent.name))}</div>
      <div class="chip-record">Q${Math.min(4, Math.floor(week.plays / 2) + 1)}</div>
    </div>
    <p class="eyebrow">${escapeHtml(game.opponent.name.replace(/\s+High School$/i, ""))}</p>

    <section class="panel week-panel">
      <div class="panel-title"><span>Drive</span></div>
      <ul class="list-clean">
        <li>Ball on ${Math.max(0, Math.min(99, week.ballOn))} · down ${week.down} · ${week.toGo} to go</li>
        <li class="muted">Play ${Math.min(week.plays + 1, week.maxPlays)} of ${week.maxPlays}</li>
        <li class="gold play-note">${week.note ? escapeHtml(week.note) : "Pick a play"}</li>
      </ul>
      <div class="field-strip" aria-hidden="true">
        <div class="ball" style="left:${Math.max(3, Math.min(97, week.ballOn))}%"></div>
      </div>
    </section>

    <div class="grid cols-3" style="margin-top:16px">
      <button data-action="play-run">Run</button>
      <button data-action="play-short">Short Pass</button>
      <button data-action="play-deep">Deep Pass</button>
    </div>

    <div class="row" style="margin-top:8px">
      <button class="ghost" data-action="quit-game">Quit</button>
      <span class="badge">${ui.mode === "quick" ? "Exhibition" : "Week " + game.week}</span>
    </div>

    <p class="foot">Your stock: ${stars(career.stock)} ${career.stock.toFixed(1)} · stats: ${career.stats.pass} pass yds, ${career.stats.rush} rush yds, ${career.stats.td} TD</p>
  `;
}

function renderRecap() {
  const committed = career.committed;
  return `
    <h1>Senior Season</h1>
    <p class="eyebrow">Complete</p>

    <section class="panel">
      <div class="panel-title"><span>Season</span></div>
      <ul class="list-clean">
        <li>${escapeHtml(career.school.name)}</li>
        <li>Record ${career.wins}-${career.losses}${career.ties ? `-${career.ties}` : ""}</li>
        <li>${career.stats.pass} passing yards · ${career.stats.rush} rushing yards · ${career.stats.rec} receiving yards</li>
        <li>${career.stats.td} touchdowns · final stock ${stars(career.stock)} ${career.stock.toFixed(1)}</li>
      </ul>
    </section>

    <section class="panel" style="margin-top:16px">
      <div class="panel-title"><span>College</span></div>
      ${
        committed
          ? `<p class="gold" style="font-size:20px;letter-spacing:.2em;text-transform:uppercase">Committed to ${escapeHtml(committed)}</p>`
          : `<p class="muted" style="letter-spacing:.12em;text-transform:uppercase">No commitment. Offers: ${career.offers.length}</p>`
      }
      <ul class="list-clean">
        ${career.offers
          .map((offer) => `<li>${escapeHtml(offer.college)} — ${escapeHtml(offer.tier)} · ${offer.interest}%</li>`)
          .join("")}
      </ul>
    </section>

    <div class="row" style="margin-top:18px">
      <button class="primary" data-action="reset-career">Start New Career</button>
    </div>
  `;
}

/* ---------- events ---------- */

function bind() {
  app.querySelectorAll("[data-action]").forEach((node) => {
    node.addEventListener("click", (event) => {
      const target = event.currentTarget;
      if (target.tagName === "TR") {
        const index = Number(target.dataset.value);
        ui.selectedOffer = index;
        render();
        return;
      }
      handle(target.dataset.action, target.dataset.value);
    });
  });

  app.querySelectorAll("input[data-field]").forEach((input) => {
    input.addEventListener("input", () => {
      career[input.dataset.field] = input.value.slice(0, 14);
      saveCareer();
    });
  });

  app.querySelector("#import-file")?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) importSave(file);
  });
}

function exportSave() {
  const blob = new Blob([JSON.stringify(career, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `high-school-bowl-${(career.lastName || "career").toLowerCase()}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  ui.message = "Save exported.";
  render();
}

async function importSave(file) {
  try {
    const incoming = JSON.parse(await file.text());
    if (!incoming || typeof incoming !== "object" || !incoming.school) throw new Error("bad file");
    career = { ...blankCareer(), ...incoming };
    saveCareer();
    ui.message = "Save imported.";
    ui.screen = career.school ? "hub" : "home";
  } catch {
    ui.message = "That file is not a save.";
    ui.screen = "saves";
  }
  render();
}

function handle(action, value) {
  switch (action) {
    case "screen":
      ui.screen = value;
      render();
      break;
    case "cycle-position": {
      const index = POSITIONS.indexOf(career.position);
      career.position = POSITIONS[(index + 1) % POSITIONS.length];
      saveCareer();
      render();
      break;
    }
    case "cycle-stars":
      career.stars = (career.stars % 5) + 1;
      career.stock = Math.max(1.5, Math.min(5, career.stars));
      saveCareer();
      render();
      break;
    case "cycle-difficulty": {
      const index = DIFFICULTIES.indexOf(career.difficulty);
      career.difficulty = DIFFICULTIES[(index + 1) % DIFFICULTIES.length];
      saveCareer();
      render();
      break;
    }
    case "random-character": {
      const first = ["Dayo", "Marcus", "Ty", "Jalen", "Cole", "Andre", "Eli", "Rashad"];
      const last = ["Howland", "Betts", "Carter", "Doyle", "Freeman", "Hale", "Ivy", "Lowe"];
      career.firstName = first[Math.floor(Math.random() * first.length)];
      career.lastName = last[Math.floor(Math.random() * last.length)];
      career.position = POSITIONS[Math.floor(Math.random() * POSITIONS.length)];
      career.stars = 2 + Math.floor(Math.random() * 4);
      career.stock = career.stars;
      saveCareer();
      render();
      break;
    }
    case "start-school":
      ui.screen = "state";
      render();
      break;
    case "pick-state":
      ui.stateCode = value;
      ui.statePage = data.states.findIndex((state) => state.abbreviation === value) >> 4;
      ui.screen = "class";
      render();
      break;
    case "state-page":
      ui.statePage = Math.max(0, Number(value));
      render();
      break;
    case "pick-class":
      ui.classification = value;
      ui.screen = "region";
      render();
      break;
    case "pick-region": {
      const [classification, region] = String(value).split("|");
      ui.classification = classification;
      ui.region = Number(region);
      ui.screen = "school";
      render();
      break;
    }
    case "pick-school": {
      const school = schoolsFor(ui.classification, ui.region).find((entry) => entry.id === value);
      if (!school) break;
      if (ui.mode === "quick") {
        const pool = schoolsFor(ui.classification, ui.region).filter((entry) => entry.id !== school.id);
        const opponent = pool[Math.floor(Math.random() * Math.max(pool.length, 1))] ?? school;
        ui.quickGame = { week: 1, opponent, home: true, school, score: null, oppScore: null };
        startWeek();
        break;
      }
      career.school = school;
      career.schedule = makeSchedule(school);
      career.week = 1;
      career.wins = 0;
      career.losses = 0;
      career.offers = [];
      career.committed = null;
      career.stats = { pass: 0, rush: 0, rec: 0, td: 0 };
      career.visitsLeft = 3;
      career.games = [];
      ui.selectedOffer = 0;
      saveCareer();
      ui.screen = "career";
      render();
      break;
    }
    case "continue":
      if (!career.school) break;
      if (!career.schedule.length) career.schedule = makeSchedule(career.school);
      ui.screen = "hub";
      render();
      break;
    case "select-offer":
      ui.selectedOffer = Number(value);
      render();
      break;
    case "visit":
      visitSelected();
      break;
    case "commit":
      commit(career.offers[ui.selectedOffer ?? 0]);
      break;
    case "sim":
      simRest();
      break;
    case "recap":
      ui.screen = "recap";
      render();
      break;
    case "play":
      startWeek();
      break;
    case "play-run":
      resolvePlay("run");
      break;
    case "play-short":
      resolvePlay("short");
      break;
    case "play-deep":
      resolvePlay("deep");
      break;
    case "back-to-setup":
      ui.screen = "career";
      render();
      break;
    case "tab":
      ui.tab = value;
      render();
      break;
    case "go-dynasty":
      ui.mode = "dynasty";
      ui.screen = career.school ? "hub" : "career";
      render();
      break;
    case "go-quick":
      ui.mode = "quick";
      ui.screen = "state";
      render();
      break;
    case "quick-again":
      startWeek();
      break;
    case "open-retro":
      window.location.assign("rb/");
      break;
    case "quit-game":
      ui.week = null;
      ui.screen = ui.mode === "quick" ? "home" : "hub";
      render();
      break;
    case "export-save":
      exportSave();
      break;
    case "import-save":
      app.querySelector("#import-file")?.click();
      break;
    case "reset-career":
      if (!confirm("Start a new career? This deletes the current one.")) break;
      career = blankCareer();
      ui.screen = "career";
      ui.selectedOffer = 0;
      saveCareer();
      render();
      break;
    default:
      break;
  }
}

function visitSelected() {
  const offer = career.offers[ui.selectedOffer ?? 0];
  if (!offer || career.visitsLeft <= 0) return;
  career.visitsLeft -= 1;
  offer.visits += 1;
  offer.interest = Math.min(99, offer.interest + 12);
  if (offer.tier === "WALK-ON" && offer.interest >= 60) offer.tier = "PREFERRED WALK-ON";
  if (offer.tier === "PREFERRED WALK-ON" && offer.interest >= 85) offer.tier = "SCHOLARSHIP";
  ui.message = `Visited ${offer.college}. Interest ${offer.interest}%.`;
  saveCareer();
  render();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/* ---------- stage ---------- */

/* Keep the design on screen at any size, like the game canvas does. */
function fitStage() {
  const stage = document.getElementById("stage");
  if (!stage) return;
  const viewport = window.visualViewport;
  const vw = Math.round(viewport?.width ?? window.innerWidth);
  const vh = Math.round(viewport?.height ?? window.innerHeight);
  const portrait = vh > vw;
  const baseW = portrait ? 430 : 800;
  const baseH = portrait ? 820 : 450;
  stage.style.width = `${baseW}px`;
  stage.style.height = `${baseH}px`;
  stage.style.setProperty("--scale", String(Math.min(vw / baseW, vh / baseH)));
  document.body.classList.toggle("portrait", portrait);
}

window.addEventListener("resize", fitStage);
window.addEventListener("orientationchange", () => window.setTimeout(fitStage, 120));
window.visualViewport?.addEventListener("resize", fitStage);
fitStage();

loadData()
  .then(() => {
    render();
  })
  .catch((error) => {
    app.innerHTML = `<h1>High School Bowl</h1><p class="eyebrow">Could not load the school data</p><p class="muted" style="text-align:center">${escapeHtml(
      error.message,
    )}</p>`;
  });
