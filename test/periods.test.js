import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as p from "../src/index.js";

const { vectors, validation } = JSON.parse(readFileSync(new URL("../vectors/period-vectors.json", import.meta.url), "utf8"));
test("every period sport has a vector", () => { for (const s of p.PERIOD_SPORTS) assert.ok(vectors.some((v) => v.sport === s), s); });
for (const v of vectors) {
  test(v.name, () => {
    let state = p.initPeriods(v.sport, v.rules);
    v.steps.forEach((step, n) => {
      const before = JSON.stringify(state);
      const r = step.op === "score" ? p.score(state, step.for, step.value) : p.endPeriod(state);
      assert.equal(JSON.stringify(state), before, "the input is not changed");
      state = r.state;
      const seen = { ...state, total: p.total(state), period: p.period(state), rejected: r.rejected };
      for (const [k, want] of Object.entries({ rejected: null, ...step.expect })) assert.deepEqual(seen[k], want, `step ${n}: ${k}`);
      assert.equal(p.validatePeriods(state), null, `step ${n} is a legal state`);
    });
  });
}
for (const c of validation) test(`legal state: ${c.name}`, () => assert.equal(p.validatePeriods(c.state), c.valid ? null : c.reason));
