# sport-scoring

Who is winning, point by point. The scoring rules of sports as pure functions, a written specification, and **test vectors that an
engine in any language can be checked against**.

| Sport | Default rules (all can be changed) |
|---|---|
| Tennis | best of 3, advantage, tiebreak at 6-6 |
| Padel | best of 3, golden point, tiebreak at 6-6 |
| Table tennis | best of 5, to 11, win by 2 |
| Badminton | best of 3, to 21, win by 2, cap 30 |
| Squash | best of 5, to 11, win by 2 |
| Volleyball | best of 5, to 25, win by 2, fifth set to 15 |
| Beach volleyball | best of 3, to 21, win by 2, third set to 15 |
| Basketball | 4 x 10 min, baskets of 1, 2 and 3, overtime of 5 min while level |
| Ice hockey | 3 x 20 min, overtime of 5 min when level |
| Floorball | 3 x 20 min |
| Football | 2 x 45 min |
| Handball | 2 x 30 min |
| Futsal | 2 x 20 min |

**The aim is every sport people play for points.** Which one is missing? [Tell us](https://github.com/toomingsolutions/sport-scoring/issues).

Also: ending a set early (`endSet`), super tiebreak or advantage in the deciding set, who serves, undo, and a check whether a typed-in score is a legal one.

```js
import { init, Session, display, setsWon } from "sport-scoring";

const match = new Session(init("tennis", { finalSet: "super_tiebreak" }, "home"));
match.point("home");
match.point("away");
display(match.state);   // ["15", "15"]
match.undo();
match.state.sets;       // [[0, 0]]
```

```js
import { endPeriod, initPeriods, score, total } from "sport-scoring";

let game = initPeriods("basketball");
game = score(game, "home", 3).state;
game = endPeriod(game).state;   // the second quarter
total(game);                    // [3, 0]
```

There is no clock in here: `minutes` only says how long a period is meant to last, and you say when it is over.

No dependencies. It is not on npm yet: `npm install github:toomingsolutions/sport-scoring`.

## Another language

Write the engine from [docs/SPEC.md](docs/SPEC.md) and run it against the files in [`vectors/`](vectors/). The Swift and Kotlin
engines of the EasySportScore and EasySportStream apps are tested against the vectors these came from.

## Contributing

Another sport, a rule we got wrong, an engine in another language: see [CONTRIBUTING.md](CONTRIBUTING.md). 

[MIT](LICENSE).
