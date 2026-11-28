# Tela

**A private, living map of your relationships, and the warmest route to anyone.**

Built for **#BuildHybridAI 2026** with **Firebase AI Logic hybrid inference**: private notes about people are processed by the on-device model (Gemini Nano in Chrome). The cloud only ever sees public data or pseudonymized prompts.

> Work in progress. Gate 0 (foundation) is in place. See [docs/05-dev-plan.md](docs/05-dev-plan.md).

## Repo layout

```
apps/web          React + Vite + TypeScript app
functions         Cloud Functions (esbuild bundle; @tela/core is bundled in)
packages/core     Pure domain logic and shared zod contracts (no Firebase imports)
tests/rules       Firestore security rules tests (emulator)
rules/            Rules template → firestore.rules + firestore.demo.rules
docs/             Scope, architecture, algorithm, plan, demo world, setup
```

## Quick start

See [docs/setup.md](docs/setup.md).

```powershell
npm install
```
```powershell
npm run emulators
```
```powershell
npm run dev
```

## Docs

1. [Hackathon scope](docs/01-hackathon-scope.md)
2. [Product scope](docs/02-product-scope.md)
3. [Architecture](docs/03-architecture.md)
4. [Connection algorithm ("Reach")](docs/04-connection-algorithm.md)
5. [Dev plan](docs/05-dev-plan.md)
6. [Design direction](docs/06-design-direction.md)
7. [Demo world](docs/07-demo-world.md)

## License

[MIT](LICENSE)
