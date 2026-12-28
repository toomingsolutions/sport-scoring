# Contributing

- **A rule is wrong:** open an issue with the score, what you expected, and a link to the sport's official rules.
- **A new sport:** open an issue first, with its official rules. Then the specification, the vectors and the engine change together in one pull request.
- **Vectors are worked out by hand** from the sport's rules, never copied from an engine's output. They are what every engine is held to.
- An existing vector changes only when the rules changed or the vector was wrong: programs in use depend on it.
- Keep the engine pure: no clock, network, storage or dependencies. Run `npm test`.

By contributing you agree that your work is published under the [MIT licence](LICENSE).
