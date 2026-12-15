# Contributing to nostr-agentic-identity

Thank you for considering a contribution.

## A note on scope

This package is **deliberately light**: types, the act-outward gate predicate, and a pure structural
conformance checker, with **zero runtime dependencies**. Please keep it that way. Key minting, relay/DB
I/O, vhaiku generation, and auth belong in the reference implementations *under* the standard, not here.
Changes that alter the meaning of `canActOutward` or a conformance rule are **standard changes**, they
must be reflected in SPEC.md first, and are effectively breaking.


## Code of Conduct

Everyone taking part in this project is expected to follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

## Reporting security issues

Never report a vulnerability in a public issue. Use a private advisory:
https://github.com/HumanjavaEnterprises/nostr-agentic-identity/security/advisories/new

## Reporting bugs and suggesting features

Use the issue templates at
https://github.com/HumanjavaEnterprises/nostr-agentic-identity/issues/new/choose and search the
existing issues first. A good report includes a clear title, exact steps to
reproduce, a minimal code example, what you expected and what happened, and your
runtime and package version.

## Development setup

Requirements: Node.js 24.24 or newer (`.nvmrc` pins 24).

```bash
git clone https://github.com/<your-username>/nostr-agentic-identity.git
cd nostr-agentic-identity
nvm use
npm install
```

## Before opening a pull request

Run these and make sure they pass:

```bash
npm run lint
npm test
npm run build
npm run smoke
```

## Pull requests

1. Fork the repo and branch from `main`.
2. Keep each change focused, and add or update tests.
3. Update README.md and CHANGELOG.md when behavior changes.
4. Fill in the pull request template.

## Style

- TypeScript, following the existing code style.
- JSDoc on public APIs.
- Prefer zero new runtime dependencies. This family uses its own Nostr libraries,
  not `nostr-tools`.

## License

By contributing, you agree that your contributions are licensed under the MIT License.
