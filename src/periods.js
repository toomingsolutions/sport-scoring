/**
 * Sports played in periods: basketball, football, futsal, floorball, handball, ice hockey. Pure functions, like the set sports in
 * index.js, and no clock: how long a period lasts is only told (`minutes`), and the caller says when it is over.
 * The rules are written down in docs/SPEC.md, section 6; vectors/period-vectors.json pins them.
 *
 * State: { sport, rules, periods: [[home, away], ...], over }. Each pair holds the points of that period alone; the last one is live.
 */
export const PERIOD_PRESETS = {
  basketball: { periods: 4, minutes: 10, values: [1, 2, 3], overtime: true, overtimeMinutes: 5 },
  football: { periods: 2, minutes: 45, values: [1], overtime: false, overtimeMinutes: 15 },
  futsal: { periods: 2, minutes: 20, values: [1], overtime: false, overtimeMinutes: 5 },
  floorball: { periods: 3, minutes: 20, values: [1], overtime: false, overtimeMinutes: 10 },
  handball: { periods: 2, minutes: 30, values: [1], overtime: false, overtimeMinutes: 5 },
  ice_hockey: { periods: 3, minutes: 20, values: [1], overtime: true, overtimeMinutes: 5 },
};
export const PERIOD_SPORTS = Object.keys(PERIOD_PRESETS);
const MAX_OVERTIMES = 10;

const same = (state, more) => ({ ...state, periods: state.periods.map((p) => [...p]), ...more });

export function initPeriods(sport, overrides) {
  return { sport, rules: { ...PERIOD_PRESETS[sport], ...overrides }, periods: [[0, 0]], over: false };
}

export function total(state) {
  return state.periods.reduce(([h, a], [x, y]) => [h + x, a + y], [0, 0]);
}

/** Which period is live: { n: 1.., overtime }; `n` starts again at 1 in overtime. */
export function period(state) {
  const n = state.periods.length, regular = state.rules.periods;
  return n <= regular ? { n, overtime: false } : { n: n - regular, overtime: true };
}

export function score(state, side, value = 1) {
  if (side !== "home" && side !== "away") return { state, rejected: "bad_side" };
  if (state.over) return { state, rejected: "match_over" };
  if (!state.rules.values.includes(value)) return { state, rejected: "bad_value" };
  const st = same(state);
  st.periods.at(-1)[side === "home" ? 0 : 1] += value;
  return { state: st, rejected: null };
}

/** The live period is over. After the last one the match is too, unless it is level and the rules want overtime. */
export function endPeriod(state) {
  if (state.over) return { state, rejected: "match_over" };
  const [h, a] = total(state), played = state.periods.length;
  const more = played < state.rules.periods || (h === a && state.rules.overtime && played < state.rules.periods + MAX_OVERTIMES);
  const st = same(state);
  if (more) st.periods.push([0, 0]);
  else st.over = true;
  return { state: st, rejected: null };
}

/** null when it is a state these rules can reach, else a short reason. */
export function validatePeriods(state) {
  const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
  if (!state || !PERIOD_SPORTS.includes(state.sport)) return "sport_unknown";
  const { rules: r, periods, over } = state;
  if (!r || typeof r !== "object") return "rules_not_object";
  if (Object.keys(r).some((k) => !(k in PERIOD_PRESETS.basketball))) return "rules_unknown_key";
  if (!int(r.periods, 1, 10) || !int(r.minutes, 1, 90) || !int(r.overtimeMinutes, 1, 90) || typeof r.overtime !== "boolean") return "rules_bad";
  if (!Array.isArray(r.values) || !r.values.length || !r.values.every((v) => int(v, 1, 10))) return "rules_bad";
  if (typeof over !== "boolean") return "over_bad";
  if (!Array.isArray(periods) || periods.length < 1 || periods.length > r.periods + (r.overtime ? MAX_OVERTIMES : 0)) return "periods_bad_length";
  const reachable = (n) => int(n, 0, 999) && (r.values.includes(1) || n === 0 || r.values.some((v) => n >= v));
  if (!periods.every((p) => Array.isArray(p) && p.length === 2 && p.every(reachable))) return "periods_bad_entry";
  // Overtime begins, and goes on, only while the match is level.
  for (let n = r.periods; n < periods.length; n++) {
    const [h, a] = total({ periods: periods.slice(0, n) });
    if (h !== a) return "overtime_not_level";
  }
  if (over && periods.length < r.periods) return "over_too_early";
  if (over && r.overtime && periods.length < r.periods + MAX_OVERTIMES) {
    const [h, a] = total(state);
    if (h === a) return "over_but_level";
  }
  return null;
}
