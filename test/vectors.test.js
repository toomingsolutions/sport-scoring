import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as engine from "../src/index.js";

const { version, vectors, validation } = JSON.parse(readFileSync(new URL("../vectors/scoring-vectors.json", import.meta.url), "utf8"));
const side = (c) => (c === "h" ? "home" : "away");
const view = (state, rejected = null) => ({ ...state, display: engine.display(state), setsWon: engine.setsWon(state), rejected });
function check(actual, expected, where) {
  for (const [key, want] of Object.entries({ rejected: null, ...expected })) assert.deepEqual(actual[key], want, `${where}: ${key}`);
}

test("the vectors are well formed and cover every rule set", () => {
  assert.equal(version, 1);
  assert.equal(new Set(vectors.map((v) => v.name)).size, vectors.length);
  for (const r of engine.RULE_SETS) assert.ok(vectors.some((v) => v.ruleSet === r), r);
});

for (const v of vectors) {
  test(v.name, () => {
    const s = new engine.Session(engine.init(v.ruleSet, v.rules, v.initialServer));
    if (v.initial) check(view(s.state), v.initial, "initial");
    v.steps.forEach((step, n) => {
      let rejected = null;
      if (step.op === "point") rejected = s.point(step.for).rejected;
      else if (step.op === "seq") for (const c of step.seq) assert.equal(s.point(side(c)).rejected, null);
      else if (step.op === "end_set") rejected = s.endSet().rejected;
      else if (step.op === "undo") for (let i = 0; i < (step.times ?? 1); i++) rejected = s.undo().rejected;
      else assert.fail(`unknown op ${step.op}`);
      check(view(s.state, rejected), step.expect, `step ${n}`);
    });
  });
}

for (const c of validation) test(`legal score: ${c.name}`, () => assert.equal(engine.validate(c.match), c.valid ? null : c.reason));

test("whatever is played, the score stays legal, the input is not changed and undo equals replay", () => {
  let seed = 7;
  const coin = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648 < 0.5;
  for (const ruleSet of engine.RULE_SETS) for (let m = 0; m < 60; m++) {
    const s = new engine.Session(engine.init(ruleSet, undefined, coin() ? "home" : null)), start = s.state, seen = [];
    while (!s.state.matchWinner) {
      const before = JSON.stringify(s.state), old = s.state, x = coin() ? "home" : "away";
      s.point(x); seen.push(x);
      assert.equal(JSON.stringify(old), before);
      assert.equal(engine.validate({ ...s.state, sportType: "sets" }), null, `${ruleSet} ${JSON.stringify(s.state)}`);
    }
    for (let i = 0; i < 5; i++) s.undo();
    assert.deepEqual(s.state, seen.slice(0, -5).reduce((st, x) => engine.apply(st, x).state, start));
  }
});
