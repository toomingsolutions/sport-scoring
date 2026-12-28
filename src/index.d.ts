export type Side = "home" | "away";
export type RuleSet = "tennis" | "padel" | "table_tennis" | "badminton" | "squash" | "volleyball" | "beach_volleyball";
export type Pair = [number, number];
export interface Rules {
  bestOf?: 1 | 3 | 5;
  deuce?: "advantage" | "golden_point";
  finalSet?: "tiebreak" | "advantage" | "super_tiebreak";
  pointsToWin?: number;
  winBy?: 1 | 2;
  cap?: number | null;
  /** Points of the deciding set, when it is shorter. */
  finalSetPoints?: number | null;
}
export interface State {
  ruleSet: RuleSet;
  rules: Rules;
  sets: Pair[];
  points: Pair;
  server: Side | null;
  tiebreak: boolean;
  matchWinner: Side | null;
  /** Volleyball only: who served first in the live set. */
  firstServer?: Side | null;
  /** Some set was ended by hand before its points were reached. */
  endedEarly?: true;
}
export interface Result {
  state: State;
  rejected: null | "match_over" | "bad_side" | "nothing_to_undo" | "set_tied";
}
export const RULE_SETS: RuleSet[];
export const PRESETS: Record<RuleSet, Rules>;
export function resolveRules(ruleSet: RuleSet, overrides?: Rules): Rules;
export function init(ruleSet: RuleSet, overrides?: Rules, initialServer?: Side | null): State;
export function apply(state: State, side: Side): Result;
/** Ends the live set at its present score; the side ahead wins it. */
export function endSet(state: State): Result;
export function display(state: State): [string, string];
export function setsWon(state: State): Pair;
export function validate(match: object): string | null;
export class Session {
  constructor(state: State, maxHistory?: number);
  state: State;
  point(side: Side): Result;
  endSet(): Result;
  undo(): Result;
}
