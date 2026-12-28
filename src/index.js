/**
 * Point-by-point scoring of sports, as pure functions: tennis, padel, table tennis, badminton, squash, volleyball, beach volleyball.
 * The rules are written down in docs/SPEC.md; vectors/scoring-vectors.json pins them, for this engine and for
 * any other one in any language.
 *
 * State: { ruleSet, rules, sets, points, server, tiebreak, matchWinner }, and firstServer in volleyball
 */

const RULE_SETS = ['tennis', 'padel', 'table_tennis', 'badminton', 'squash', 'volleyball', 'beach_volleyball'];
const VOLLEYBALL = ['volleyball', 'beach_volleyball'];
const GAMES = ['tennis', 'padel'];
const GAMES_PER_SET = 6;
const TIEBREAK_TO = 7;
const SUPER_TIEBREAK_TO = 10;

const PRESETS = {
  tennis: { bestOf: 3, deuce: 'advantage', finalSet: 'tiebreak' },
  padel: { bestOf: 3, deuce: 'golden_point', finalSet: 'tiebreak' },
  table_tennis: { bestOf: 5, pointsToWin: 11, winBy: 2, cap: null },
  badminton: { bestOf: 3, pointsToWin: 21, winBy: 2, cap: 30 },
  squash: { bestOf: 5, pointsToWin: 11, winBy: 2, cap: null },
  volleyball: { bestOf: 5, pointsToWin: 25, winBy: 2, cap: null, finalSetPoints: 15 },
  beach_volleyball: { bestOf: 3, pointsToWin: 21, winBy: 2, cap: null, finalSetPoints: 15 },
};

const other = (s) => (s === 'home' ? 'away' : 'home');
const idx = (s) => (s === 'home' ? 0 : 1);
const clone = (x) => JSON.parse(JSON.stringify(x));
const isGames = (st) => GAMES.includes(st.ruleSet);
const setsNeeded = (rules) => Math.ceil(rules.bestOf / 2);

function resolveRules(ruleSet, overrides) {
  return Object.assign({}, PRESETS[ruleSet], overrides || {});
}

/** setsWon derived from the sets array: all finished sets, the last one only once the match is over. */
function setsWon(st) {
  const done = st.matchWinner ? st.sets : st.sets.slice(0, -1);
  const won = [0, 0];
  for (const [h, a] of done) {
    if (h > a) won[0] += 1;
    else if (a > h) won[1] += 1;
  }
  return won;
}

function isDecider(st) {
  const [h, a] = setsWon(st);
  const k = setsNeeded(st.rules);
  return h === k - 1 && a === k - 1;
}

function isSuper(st) {
  return isGames(st) && st.rules.finalSet === 'super_tiebreak' && isDecider(st);
}

function init(ruleSet, overrides, initialServer) {
  const st = {
    ruleSet,
    rules: resolveRules(ruleSet, overrides),
    sets: [[0, 0]],
    points: [0, 0],
    server: initialServer || null,
    tiebreak: false,
    matchWinner: null,
  };
  if (isSuper(st)) st.tiebreak = true;
  if (VOLLEYBALL.includes(ruleSet)) st.firstServer = st.server;
  return st;
}

/** Points that win a rally set: the deciding one may be shorter (volleyball). */
const rallyTarget = (rules, decider) => (decider && rules.finalSetPoints != null ? rules.finalSetPoints : rules.pointsToWin);

// ---- display ---------------------------------------------------------------------------------

function display(st) {
  const [h, a] = st.points;
  if (!isGames(st) || st.tiebreak) return [String(h), String(a)];
  const names = ['0', '15', '30', '40'];
  if (h >= 3 && a >= 3) {
    if (h === a) return ['40', '40'];
    return h > a ? ['Ad', '40'] : ['40', 'Ad'];
  }
  return [names[h], names[a]];
}

// ---- serve helpers ---------------------------------------------------------------------------

// Tiebreak serve: first server serves point 1, then the sides swap every two points.
const tbFlips = (n) => Math.floor((n + 1) / 2);
// Table tennis serve: swap every two points, every point once both sides are at pointsToWin-1.
function ttFlips(n, pointsToWin) {
  const t = pointsToWin - 1;
  return n < 2 * t ? Math.floor(n / 2) : t + (n - 2 * t);
}
const firstFrom = (server, flips) => (flips % 2 === 1 ? other(server) : server);
const serverFrom = (first, flips) => (flips % 2 === 1 ? other(first) : first);

// ---- apply -----------------------------------------------------------------------------------

function finishSet(st, side) {
  const [h, a] = setsWon(Object.assign({}, st, { matchWinner: side })); // include the set just finished
  const k = setsNeeded(st.rules);
  if (h >= k || a >= k) {
    st.matchWinner = side;
    return;
  }
  st.sets.push([0, 0]);
  st.points = [0, 0];
  st.tiebreak = false;
  if (isSuper(st)) st.tiebreak = true;
}

function applyGames(st, side) {
  const i = idx(side);
  const set = st.sets[st.sets.length - 1];
  const tracked = st.server !== null;
  const nBefore = st.points[0] + st.points[1];
  const sup = isSuper(st);
  st.points[i] += 1;
  const p = st.points[i];
  const q = st.points[1 - i];

  if (st.tiebreak) {
    const to = sup ? SUPER_TIEBREAK_TO : TIEBREAK_TO;
    if (sup) set[i] += 1; // the set entry mirrors the super tiebreak points
    const won = p >= to && p - q >= 2;
    let first = null;
    if (tracked) first = firstFrom(st.server, tbFlips(nBefore));
    if (won) {
      if (!sup) set[i] += 1; // 6 -> 7
      st.tiebreak = false;
      st.points = [0, 0];
      if (tracked) st.server = other(first);
      finishSet(st, side);
      return;
    }
    if (tracked) st.server = serverFrom(first, tbFlips(nBefore + 1));
    return;
  }

  const gameWon = st.rules.deuce === 'golden_point' ? p >= 4 : p >= 4 && p - q >= 2;
  if (!gameWon) return;
  set[i] += 1;
  st.points = [0, 0];
  if (tracked) st.server = other(st.server);
  const g = set[i];
  const o = set[1 - i];
  const finalAdvantage = st.rules.finalSet === 'advantage' && isDecider(st);
  let setWon;
  if (finalAdvantage) setWon = g >= GAMES_PER_SET && g - o >= 2;
  else setWon = (g === GAMES_PER_SET && o <= 4) || (g === GAMES_PER_SET + 1 && o >= 5);
  if (setWon) {
    finishSet(st, side);
    return;
  }
  if (!finalAdvantage && g === GAMES_PER_SET && o === GAMES_PER_SET) st.tiebreak = true;
}

function applyRally(st, side) {
  const i = idx(side);
  const set = st.sets[st.sets.length - 1];
  const { winBy, cap } = st.rules;
  const T = rallyTarget(st.rules, isDecider(st));
  const tracked = st.server !== null;
  const nBefore = set[0] + set[1];
  set[i] += 1;
  st.points = [set[0], set[1]];
  const p = set[i];
  const q = set[1 - i];
  const won = (p >= T && p - q >= winBy) || (cap !== null && p >= cap);

  if (st.ruleSet === 'table_tennis') {
    if (tracked) {
      const first = firstFrom(st.server, ttFlips(nBefore, T));
      st.server = won ? other(first) : serverFrom(first, ttFlips(nBefore + 1, T));
    }
  } else if (tracked) {
    st.server = side; // the rally winner serves; in badminton and squash also first in the next game
  }
  if (won) finishSet(st, side);
  if (won && !st.matchWinner && st.firstServer) {
    // Volleyball: the side that did not serve first in the last set does so in the next one.
    st.firstServer = other(st.firstServer);
    st.server = st.firstServer;
  }
}

/** Returns { state, rejected } — state is a new object, the input is never mutated. */
function apply(state, side) {
  if (side !== 'home' && side !== 'away') return { state, rejected: 'bad_side' };
  if (state.matchWinner) return { state, rejected: 'match_over' };
  const st = clone(state);
  if (isGames(st)) applyGames(st, side);
  else applyRally(st, side);
  return { state: st, rejected: null };
}

/**
 * Ends the live set at the score it has, for people who stop a set before its points are reached. The side ahead wins it.
 * Points of an unfinished tennis game are dropped. From then on the state carries `endedEarly: true`.
 */
function endSet(state) {
  if (state.matchWinner) return { state, rejected: 'match_over' };
  const [h, a] = state.sets[state.sets.length - 1];
  if (h === a) return { state, rejected: 'set_tied' };
  const st = clone(state);
  st.endedEarly = true;
  st.tiebreak = false;
  if (isGames(st)) st.points = [0, 0];
  const side = h > a ? 'home' : 'away';
  finishSet(st, side);
  if (!st.matchWinner && st.firstServer) {
    st.firstServer = other(st.firstServer);
    st.server = st.firstServer;
  }
  return { state: st, rejected: null };
}

/** Session = state + undo stack. Undo restores the snapshot taken before the last accepted point. */
class Session {
  constructor(state, maxHistory = 500) {
    this.state = state;
    this.history = [];
    this.maxHistory = maxHistory;
  }

  point(side) {
    const r = apply(this.state, side);
    if (r.rejected) return r;
    this.history.push(this.state);
    if (this.history.length > this.maxHistory) this.history.shift();
    this.state = r.state;
    return r;
  }

  endSet() {
    const r = endSet(this.state);
    if (r.rejected) return r;
    this.history.push(this.state);
    if (this.history.length > this.maxHistory) this.history.shift();
    this.state = r.state;
    return r;
  }

  undo() {
    if (!this.history.length) return { state: this.state, rejected: 'nothing_to_undo' };
    this.state = this.history.pop();
    return { state: this.state, rejected: null };
  }
}

// ---- validation: is this a legal score? --------------------------------------------------------------

const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const isPair = (p, hi) => Array.isArray(p) && p.length === 2 && isInt(p[0], 0, hi) && isInt(p[1], 0, hi);

/** 'live' | 'complete' | 'illegal' for a games-based set entry. kind: 'normal' | 'advantage' | 'super'. */
function classifyGamesSet([x, y], kind) {
  const w = Math.max(x, y);
  const l = Math.min(x, y);
  if (kind === 'super') {
    if (w < SUPER_TIEBREAK_TO) return 'live';
    if (w - l < 2) return 'live';
    return (w === SUPER_TIEBREAK_TO && l <= 8) || (w > SUPER_TIEBREAK_TO && w - l === 2) ? 'complete' : 'illegal';
  }
  if (kind === 'advantage') {
    if (w < GAMES_PER_SET) return 'live';
    if (w === GAMES_PER_SET && l <= 4) return 'complete';
    if (w - l < 2) return 'live';
    return w - l === 2 ? 'complete' : 'illegal';
  }
  if (w <= 5) return 'live';
  if (w === 6) return l <= 4 ? 'complete' : 'live';
  if (w === 7) return l === 5 || l === 6 ? 'complete' : 'illegal';
  return 'illegal';
}

function classifyRallySet([x, y], rules, decider) {
  const { winBy, cap } = rules;
  const T = rallyTarget(rules, decider);
  const w = Math.max(x, y);
  const l = Math.min(x, y);
  if (cap !== null && w > cap) return 'illegal';
  if (cap !== null && w === cap) return l >= cap - winBy ? 'complete' : 'illegal';
  if (w < T) return 'live';
  if (w - l < winBy) return 'live';
  return w === T || w - l === winBy ? 'complete' : 'illegal';
}

function validateRules(ruleSet, rules) {
  if (rules === undefined) return null;
  if (!rules || typeof rules !== 'object' || Array.isArray(rules)) return 'rules_not_object';
  const allowed = GAMES.includes(ruleSet) ? ['bestOf', 'deuce', 'finalSet'] : ['bestOf', 'pointsToWin', 'winBy', 'cap', 'finalSetPoints'];
  for (const key of Object.keys(rules)) if (!allowed.includes(key)) return 'rules_unknown_key';
  if (rules.bestOf !== undefined && ![1, 3, 5].includes(rules.bestOf)) return 'rules_bad_bestOf';
  if (GAMES.includes(ruleSet)) {
    if (rules.deuce !== undefined && !['advantage', 'golden_point'].includes(rules.deuce)) return 'rules_bad_deuce';
    if (rules.finalSet !== undefined && !['advantage', 'tiebreak', 'super_tiebreak'].includes(rules.finalSet)) return 'rules_bad_finalSet';
  } else {
    if (rules.pointsToWin !== undefined && !isInt(rules.pointsToWin, 5, 30)) return 'rules_bad_pointsToWin';
    if (rules.finalSetPoints !== undefined && rules.finalSetPoints !== null && !isInt(rules.finalSetPoints, 5, 30)) return 'rules_bad_finalSetPoints';
    if (rules.winBy !== undefined && ![1, 2].includes(rules.winBy)) return 'rules_bad_winBy';
    const full = resolveRules(ruleSet, rules);
    if (full.cap !== null && !isInt(full.cap, full.pointsToWin + 1, 99)) return 'rules_bad_cap';
  }
  return null;
}

/**
 * Validates the scoring fields of a match body (create, or the merged result of an update).
 * Returns null when valid, else a short reason code. Legacy matches (no ruleSet) get only the
 * structural checks.
 */
function validate(match) {
  const { sportType, ruleSet, sets } = match;
  if (sets !== undefined) {
    if (!Array.isArray(sets) || sets.length < 1 || sets.length > 20) return 'sets_bad_length';
    if (!sets.every((p) => isPair(p, 999))) return 'sets_bad_entry';
  }
  if (ruleSet === undefined || ruleSet === null) {
    for (const f of ['rules', 'points', 'matchWinner']) {
      if (match[f] !== undefined && match[f] !== null) return 'extension_without_ruleSet';
    }
    if (match.tiebreak === true) return 'extension_without_ruleSet';
    return null;
  }
  if (!RULE_SETS.includes(ruleSet)) return 'ruleSet_unknown';
  if (sportType !== 'sets') return 'ruleSet_needs_sets_sportType';
  const rulesErr = validateRules(ruleSet, match.rules);
  if (rulesErr) return rulesErr;
  const rules = resolveRules(ruleSet, match.rules);
  if (!Array.isArray(sets)) return 'sets_missing';
  if (sets.length > rules.bestOf) return 'sets_exceed_bestOf';
  const server = match.server === undefined ? null : match.server;
  if (![null, 'home', 'away'].includes(server)) return 'server_bad';
  const matchWinner = match.matchWinner === undefined ? null : match.matchWinner;
  if (![null, 'home', 'away'].includes(matchWinner)) return 'matchWinner_bad';
  const tiebreak = match.tiebreak === undefined ? false : match.tiebreak;
  if (typeof tiebreak !== 'boolean') return 'tiebreak_bad';
  const points = match.points === undefined ? [0, 0] : match.points;
  if (!isPair(points, 99)) return 'points_bad';

  // Walk the sets in order: classify each against the rules in force for that position.
  const k = setsNeeded(rules);
  const won = [0, 0];
  for (let i = 0; i < sets.length; i += 1) {
    const last = i === sets.length - 1;
    const pair = sets[i];
    let cls;
    let kind = 'normal';
    if (GAMES.includes(ruleSet)) {
      if (won[0] === k - 1 && won[1] === k - 1) {
        if (rules.finalSet === 'super_tiebreak') kind = 'super';
        else if (rules.finalSet === 'advantage') kind = 'advantage';
      }
      cls = classifyGamesSet(pair, kind);
    } else {
      cls = classifyRallySet(pair, rules, won[0] === k - 1 && won[1] === k - 1);
    }
    if (cls === 'illegal') return 'set_illegal';
    const finished = !last || matchWinner !== null;
    if (finished && cls !== 'complete' && !(match.endedEarly === true && pair[0] !== pair[1])) return 'set_not_finished';
    if (!finished && cls === 'complete') return 'set_finished_not_rolled';
    if (finished) won[pair[0] > pair[1] ? 0 : 1] += 1;
    if (last) {
      const expectTiebreak = GAMES.includes(ruleSet) && !finished && (kind === 'super' || (kind === 'normal' && pair[0] === 6 && pair[1] === 6));
      if (tiebreak !== expectTiebreak) return 'tiebreak_inconsistent';
      if (!finished) {
        if (!GAMES.includes(ruleSet)) {
          if (points[0] !== pair[0] || points[1] !== pair[1]) return 'points_mismatch';
        } else if (kind === 'super') {
          if (points[0] !== pair[0] || points[1] !== pair[1]) return 'points_mismatch';
        } else if (expectTiebreak) {
          if (pointsFinished(points, TIEBREAK_TO, true)) return 'points_finished_not_rolled';
        } else if (gamePointsIllegal(points, rules)) {
          return 'points_illegal';
        }
      }
    }
  }
  if (matchWinner !== null) {
    const wi = matchWinner === 'home' ? 0 : 1;
    if (won[wi] !== k || won[1 - wi] >= k) return 'matchWinner_inconsistent';
    const last = sets[sets.length - 1];
    if (!GAMES.includes(ruleSet)) {
      if (points[0] !== last[0] || points[1] !== last[1]) return 'points_mismatch';
    } else if (points[0] !== 0 || points[1] !== 0 || tiebreak) {
      return 'points_after_match';
    }
  } else if (won[0] >= k || won[1] >= k) {
    return 'matchWinner_missing';
  }
  return null;
}

function pointsFinished(points, to, winBy2) {
  const w = Math.max(points[0], points[1]);
  const l = Math.min(points[0], points[1]);
  return w >= to && (!winBy2 || w - l >= 2);
}

function gamePointsIllegal(points, rules) {
  const w = Math.max(points[0], points[1]);
  const l = Math.min(points[0], points[1]);
  if (rules.deuce === 'golden_point') return w > 3;
  return w >= 4 && w - l >= 2;
}

export * from "./periods.js";
export { RULE_SETS, PRESETS, init, apply, endSet, display, setsWon, Session, validate, resolveRules };
