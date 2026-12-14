# Stash repository instructions

This repository ships configuration and scripts for [Stash](https://stash.ws). Work from the repository root. Keep the change focused on the requested behavior and follow the conventions of nearby resources.

## Choose the relevant guide

| Change | Start here | Check together |
| --- | --- | --- |
| Proxy configuration or routing | `config/default.yaml`, `ruleset/` | Rule order, domains or IPs, policy names and provider references |
| Override or a script it loads | [Override guide](docs/guides/overrides.md) | The affected `override/<category>/*.stoverride`, referenced scripts and other providers |
| X web features | [Override guide](docs/guides/overrides.md) and [X maintenance and tests](tests/README.md) | `override/ad/x.stoverride`, `script/ad/x.js`, relevant browser helpers and regression tests |
| Standalone or scheduled scripts | `script/`, including `script/cron/` and `script/base.js` | Invocation, injected globals, completion and stored state |
| Repository workflow | [Contributing](CONTRIBUTING.md) and [checks](.github/workflows/pre-commit.yaml) | [Documentation index](docs/README.md) and the affected commands |

Read the guides for the paths you touch. A proposal in `docs/decisions/` describes a possible change until it is accepted. Keep site-specific behavior and test cases in the relevant guide.

## Boundaries to preserve

- Trace the path from the client setting to the rule, Stash script or web page that consumes it. Preserve existing parameter names, types and defaults on development branches too. Test switch combinations with explicit inputs.
- Scope MITM, HTTP rules, and browser selectors to their intended targets. Preserve unrelated content, navigation, routing and independent controls.
- Stash runs scripts as async function bodies. Top-level `return` and `await` are valid. Never redeclare injected globals such as `$script`, `$request`, `$response`, `$argument`, `$httpClient`, `$persistentStore`, `$notification` or `$done`. A hoisted `var` can shadow the supplied value. Check optional globals with `typeof`.
- Complete each request or response script exactly once. Preserve the original exchange on an unsupported or failed transformation. Check how helpers are loaded before relying on `script/base.js`.
- Keep raw HARs, cookies, credentials, private URLs and user content out of commits, logs and diagnostics. Use minimal sanitized fixtures. Follow [SECURITY.md](SECURITY.md) for sensitive reports.

## Validate and deliver

1. Exercise the changed behavior and a case that should remain unaffected. For X changes run `npm run test:x`. The [test guide](tests/README.md) lists prerequisites, focused checks and device-only checks.
2. Run `uv run pre-commit run --files <changed paths>` for a focused check and `uv run pre-commit run -a` before pushing or opening a PR. Inspect the resulting diff. The override formatter can rewrite files in place. Install local hooks with `uv run pre-commit install` when needed.
3. For client testing or promotion to `main`, follow the [branch checklist](docs/guides/overrides.md#branch-checklist). Identify what passed locally, what was verified at the actual delivery URL, and what still needs the client.
4. Follow the [contribution workflow](CONTRIBUTING.md) for commits and PRs. [Release commands](README.md#release) use the `ghi` wrapper. Keep release and rollback notes in `docs/release/` or the release PR.

## Maintain these instructions

Edit shared rules here. [CLAUDE.md](CLAUDE.md) imports this file. Keep detailed procedures in the linked guides and check relative links when moving them.
