# Specification

How a match is scored, point by point. `home` is index 0 and `away` index 1 in every pair.

## 1. The state

The state of a match, as an engine keeps it and as programs exchange it.

| Field | Type | Meaning |
|---|---|---|
| `ruleSet` | `'tennis' \| 'padel' \| 'table_tennis' \| 'badminton' \| 'squash' \| 'volleyball' \| 'beach_volleyball'` | Selects the state machine.  |
| `rules` | object | Rule configuration, see below. Absent means the preset defaults of the `ruleSet`. |
| `sets` | `[[int, int], ...]` | Games per set (tennis, padel) or rally points per game (all others). The last pair is the live set. |
| `points` | `[int, int]` | Raw point counts in the live game (tennis, padel) or the live rally game (the rally sports, where it always equals the last `sets` pair). |
| `server` | `'home' \| 'away' \| null` | Who serves the next point. `null` means serve is not tracked. |
| `tiebreak` | boolean | The live set is in a tiebreak or super tiebreak. Default `false`. |
| `matchWinner` | `'home' \| 'away' \| null` | Set once the match is decided. Default `null`. |
| `firstServer` | `'home' \| 'away' \| null` | Volleyball only: who served first in the live set. |

Derived, never stored: `setsWon` and the display strings (section 3.4). `home` is index 0 and `away` is
index 1 in every pair.

### 1.1 `rules`

Tennis and padel:

| Key | Values | Tennis default | Padel default |
|---|---|---|---|
| `bestOf` | `1`, `3`, `5` | `3` | `3` |
| `deuce` | `'advantage'`, `'golden_point'` | `'advantage'` | `'golden_point'` |
| `finalSet` | `'tiebreak'`, `'advantage'`, `'super_tiebreak'` | `'tiebreak'` | `'tiebreak'` |

Rally sports:

| Key | Values | Table tennis | Badminton | Squash | Volleyball | Beach volleyball |
|---|---|---|---|---|---|---|
| `bestOf` | `1`, `3`, `5` | `5` | `3` | `5` | `5` | `3` |
| `pointsToWin` | int 5..30 | `11` | `21` | `11` | `25` | `21` |
| `winBy` | `1`, `2` | `2` | `2` | `2` | `2` | `2` |
| `cap` | `null` or int > `pointsToWin`, <= 99 | `null` | `30` | `null` | `null` | `null` |
| `finalSetPoints` | absent, `null` or int 5..30 | absent | absent | absent | `15` | `15` |

`finalSetPoints` replaces `pointsToWin` in the deciding set.

Fixed constants, not configurable: 6 games per set, tiebreak at 6-6 to 7 win by 2, super tiebreak to 10
win by 2. Keys of the other family are rejected (a tennis `rules` object carries no `pointsToWin`).
Missing keys come from the preset.

`finalSet` applies to the deciding set only (1-1 in a best of 3, 2-2 in a best of 5, the only set of a
best of 1):

- `tiebreak`: same as every other set.
- `advantage`: no tiebreak, play on until a two-game lead (`6-6` -> `8-6` ... `12-10`).
- `super_tiebreak`: the deciding set is replaced by a match tiebreak to 10 win by 2.

## 2. The set array and the "last pair is live" convention

- `sets` always has at least one pair. While the match runs, the last pair is the live set.
- When a set finishes and the match is not decided, a new `[0, 0]` is appended and `points` resets to
  `[0, 0]`.
- When the match is decided, no new pair is appended: the last pair is the final finished set,
  `matchWinner` is set, and `points` is `[0, 0]` for tennis/padel and the final pair for rally sports.
- `setsWon` = for each finished pair, the side with the larger entry (finished = every pair except the
  last, plus the last once `matchWinner` is set). Finished pairs never tie.
- Tennis/padel set entries are games: `6-4`, `7-5`, and `7-6` for a tiebreak set (the tiebreak points are
  not part of the entry). A super tiebreak set holds the match tiebreak points itself (`10-7`, `10-12`),
  and it mirrors `points` while it is live. A deciding `advantage` set can reach any score with a
  two-game lead (`9-7`).
- Rally set entries are the game points (`21-19`, `30-29`, `32-30`). While live, `points` equals the
  last pair.

A client that knows nothing about `ruleSet` shows the `sets` grid and the live pair, which is a correct
picture of the score for every one of these sports.

## 3. The state machine

State: `{ ruleSet, rules, sets, points, server, tiebreak, matchWinner }`. `init` builds
`sets = [[0,0]]`, `points = [0,0]`, `tiebreak = false`, `matchWinner = null`, `server = initialServer`
(`null` when serve is not tracked). If the very first set is a super tiebreak (`bestOf: 1` or a decider
reached immediately) `tiebreak` starts `true`.

`apply(state, side)` (`side` is `'home'` or `'away'`) returns a new state or a rejection:

- `matchWinner != null`: reject with `match_over`, state unchanged.
- anything else: the point is accepted.

The input is never mutated. Rejections are `match_over` and `bad_side`; `undo` can reject with
`nothing_to_undo`.

### 3.1 Tennis and padel

Let `p` be the scoring side's points after the increment, `q` the other side's.

Game (not a tiebreak):

- `deuce: 'advantage'`: the game is won when `p >= 4` and `p - q >= 2`. Raw counts keep growing through
  deuce (`5-4`, `6-6`).
- `deuce: 'golden_point'`: the game is won when `p >= 4`, so the point at 3-3 decides it. Points never
  exceed `4-3`.
- On a won game: `sets[last][side] += 1`, `points = [0,0]`, the server swaps.

Set, checked after each won game with `g` the scorer's games and `o` the other's:

- Normal set: won at `g = 6, o <= 4` or `g = 7, o >= 5`. At `6-6` the set enters a tiebreak
  (`tiebreak = true`, `points = [0,0]`).
- Deciding set with `finalSet: 'advantage'`: won at `g >= 6` and `g - o >= 2`, and `6-6` does not
  start a tiebreak.
- Deciding set with `finalSet: 'super_tiebreak'`: there are no games. The set is a super tiebreak from
  the moment it starts.

Tiebreak (`tiebreak = true`, not super): points count raw, won at `p >= 7` and `p - q >= 2`. The scorer's
set entry goes from 6 to 7 (`7-6` or `6-7`), `tiebreak = false`, `points = [0,0]`.

Super tiebreak (deciding set, `finalSet: 'super_tiebreak'`): each point increments both `points` and the
set entry. Won at `p >= 10` and `p - q >= 2`, so `10-8`, `11-9`, `10-12`. The entry stays as the
tiebreak score.

Finishing a set: if the scorer now has `ceil(bestOf / 2)` sets, `matchWinner = side` and nothing is
appended. Otherwise append `[0,0]`, reset `points`, set `tiebreak = true` only if the new set is a
super-tiebreak decider.

### 3.2 Rally scoring: table tennis, badminton, squash, volleyball

Every point is a rally point: `sets[last][side] += 1` and `points = sets[last]`. The game is won when
`p >= pointsToWin` and `p - q >= winBy`, or when `cap != null` and `p >= cap`. Finishing a game follows
the same rule as finishing a tennis set.

- Badminton: 21, win by 2, cap 30, best of 3. `20-20` goes on; `29-29` is decided by the next rally
  (`30-29`). `30-28` is reachable through `29-28` and ends the game by the two-point rule.
- Table tennis: 11, win by 2, no cap, best of 5.
- Squash (point-a-rally, PAR): 11, win by 2, no cap, best of 5.
- Volleyball: 25, win by 2, no cap, best of 5; the fifth set to 15.
- Beach volleyball: 21, win by 2, no cap, best of 3; the third set to 15.

### 3.3 Serve rotation (optional)

Serve tracking is on only when `server` is non-null at `init`. When it is `null` the engine never sets
it. Display of serve is a client decision; the engine only keeps the value.

- Tennis/padel, regular games: the server swaps after every game, including the last game of a set.
- Tennis/padel, tiebreak and super tiebreak: the side that serves first serves point 1, then the sides
  swap after point 1 and then after every two points (server after `n` points played is the first server
  swapped `floor((n + 1) / 2)` times). After the tiebreak the other side serves the first game of the
  next set (the engine sets `server` to the opposite of the tiebreak's first server).
- Table tennis: the server swaps every two points; once both sides are at `pointsToWin - 1` it swaps
  after every point. With `T = pointsToWin - 1` and `n` points played in the game, swaps so far are
  `floor(n / 2)` while `n < 2T`, and `T + (n - 2T)` from then on. The next game's first server is the
  opposite of this game's first server.
- Badminton and squash: the rally winner serves the next rally, and also the first rally of the next
  game. `server = side` after every point.
- Volleyball and beach volleyball: the rally winner serves next. A new set is served first by the side that did not serve first in the
  one before (`firstServer`). Before the deciding set there is a toss: the engine goes on alternating, and a program that knows the
  toss sets `server` and `firstServer` before its first point. Which player serves is not kept.

### 3.4 Display mapping

`display(state)` returns two strings, home then away, for the live game:

- Tennis/padel, regular game: `0, 15, 30, 40` for 0..3 points. When both sides have at least 3 points:
  equal is `40`/`40` (shown as "deuce" by the client), the side ahead is `Ad` and the other `40`.
  Golden point never shows `Ad`.
- Tennis/padel in a tiebreak or super tiebreak: the raw numbers.
- Rally sports: the raw numbers (the live game score).

Clients localise "deuce" and "advantage"; the fixture pins only the strings above.

### 3.5 Undo

Each accepted point pushes the state before it on a stack; `undo` pops it and restores that state exactly, including
`server`, `tiebreak` and a reopened `matchWinner`. Rejected points push nothing. The stack is bounded (500 entries).
Replaying the first `n - k` points from `init` gives the same state as undoing `k` points (`apply` is deterministic).

### 3.6 Ending a set early

`endSet(state)` is for people who stop a set before its points are reached: 18-12 because the court is needed. The side ahead wins the
set and everything goes on as after a finished one. Points of an unfinished tennis or padel game are dropped. The state carries
`endedEarly: true` from then on. Rejected with `match_over`, or `set_tied` when nobody is ahead. `undo` takes it back.

## 4. A legal score

`validate(match)` returns `null`, or a short reason code. It cannot prove that a score was reached by legal play, only that it is
a legal score: a scorer must be able to correct a wrong one by jumping to any legal one. `match` is the state plus
`sportType: 'sets'`; a match without a `ruleSet` gets only rules 1 and 2.

1. `sets` is an array of 1..20 pairs; each pair is two non-negative integers <= 999.
2. `points`, `rules`, `matchWinner` or `tiebreak: true` without `ruleSet` are rejected
   (`extension_without_ruleSet`). `server` alone is tolerated and stored.

Rules when `ruleSet` is set:

3. `ruleSet` is one of the values of section 1 and `sportType` is `'sets'`.
4. `rules` passes the key and value checks of section 1.1; unknown keys are rejected.
5. `sets.length <= rules.bestOf`.
6. Walk `sets` in order tracking sets won. Each pair is classified `live`, `complete` or `illegal` for its
   position (normal, deciding-advantage or deciding-super-tiebreak set for tennis/padel; the
   win-by/cap rule for rally sports):
   - illegal anywhere -> `set_illegal` (`8-6`, `7-4`, `22-19`, `31-29`);
   - a pair before the last, or the last when `matchWinner` is set, must be `complete`;
   - with `endedEarly: true` a finished pair may also be `live`, as long as it is not a tie;
   - the last pair, with no `matchWinner`, must be `live` (a complete last pair means the client forgot
     to roll the set).
7. `matchWinner` agrees with the sets: it is `null` while both sides are below `ceil(bestOf / 2)`, and
   otherwise names the side that reached it, with the other side below it.
8. `tiebreak` is `true` exactly when the live set is a `6-6` tennis/padel set that allows a tiebreak, or a
   super-tiebreak decider; otherwise `false`.
9. `points` are two integers in 0..99. Rally sports: equal to the last `sets` pair. Tennis/padel: with
   `deuce: 'golden_point'` none above 3; with `advantage`, not a finished game (`4-0` must have rolled);
   in a tiebreak, not a finished tiebreak; in a super tiebreak equal to the last pair; after the match
   ends `[0,0]` and `tiebreak = false`.
10. `server` is `'home'`, `'away'` or `null`.

## 5. The vectors

[`vectors/scoring-vectors.json`](../vectors/scoring-vectors.json), `version: 1`.

```
{ "version": 1,
  "vectors": [ { "name", "ruleSet", "rules"?, "initialServer"?, "initial"?, "steps": [...] } ],
  "validation": [ { "name", "match", "valid", "reason"? } ] }
```

A vector starts from `init(ruleSet, rules, initialServer)` and a fresh `Session`. `initial`, when present,
is checked before the first step. Steps:

- `{ "op": "point", "for": "home"|"away", "expect": {...} }`
- `{ "op": "seq", "seq": "hhaah", "expect": {...} }`: points in order (`h` home, `a` away), each must be
  accepted; `expect` is checked after the last.
- `{ "op": "end_set", "expect": {...} }`: section 3.6.
- `{ "op": "undo", "times"?: n, "expect": {...} }`: `n` undos (default 1); a `rejected` in the expect
  refers to the last one.

`expect` is a partial state: only the keys present are compared (deep equality). Keys: `sets`, `points`,
`display`, `server`, `tiebreak`, `matchWinner`, `setsWon`, and `rejected` (`"match_over"`,
`"nothing_to_undo"`; when absent the step must not have been rejected).

`validation` cases are checked with the section 4 rules: `valid` must match. `reason` is the JS engine's
short code and informative for the other engines (they must agree on
valid or invalid; matching the code is optional).

The fixture covers: deuce and advantage swings, golden point (padel), game/set/match ends, 6-4 / 7-5 /
7-6 sets, tiebreaks including win by two and rotation of serve, all three `finalSet` modes, `bestOf` 1/3/5,
super tiebreak, undo across game, set, tiebreak and match boundaries, `match_over` and
`nothing_to_undo` rejections, rally win-by-2 for each rally sport, the shorter deciding set of volleyball, the badminton
cap (`30-29`, `29-30`, `30-28`), serve tracking for every sport, and rule overrides.

**Changing the vectors:** a new one needs expectations worked out by hand from the sport's own rules, not output copied from an
engine. When an engine disagrees with a vector, find out which of them is right before changing either.

## 6. Sports played in periods

Basketball, football, futsal, floorball, handball and ice hockey. State: `{ sport, rules, periods, over }`. `periods` holds one pair for
each period begun, with the points of that period alone; the last one is live. The score is their sum, `total(state)`.

| `rules` | Meaning | Basketball | Ice hockey | Floorball | Football | Handball | Futsal |
|---|---|---|---|---|---|---|---|
| `periods` | 1..10 | 4 | 3 | 3 | 2 | 2 | 2 |
| `minutes` | how long one lasts, 1..90; told, not kept | 10 | 20 | 20 | 45 | 30 | 20 |
| `values` | what one score may be worth | 1, 2, 3 | 1 | 1 | 1 | 1 | 1 |
| `overtime` | play on when level after the last period | yes | yes | no | no | no | no |
| `overtimeMinutes` | as `minutes`, for overtime | 5 | 5 | 10 | 15 | 5 | 5 |

- `score(state, side, value = 1)` adds to the live period. Rejected: `match_over`, `bad_side`, `bad_value`.
- `endPeriod(state)` begins the next period. After the last one the match is over, unless it is level and `overtime` is on: then another
  overtime begins, at most ten. Rejected: `match_over`.
- `period(state)` tells which one is live: `{ n, overtime }`, counted from 1 again in overtime.
- `validatePeriods(state)`: `null`, or why these rules cannot reach that state.

Not here: the clock, sudden death, penalty shoot-outs, fouls. Vectors: [`vectors/period-vectors.json`](../vectors/period-vectors.json), steps
`{ "op": "score", "for", "value", "expect" }` and `{ "op": "end_period", "expect" }`; `expect` may name `periods`, `total`, `period`, `over`, `rejected`.
