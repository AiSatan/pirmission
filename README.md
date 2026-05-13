# Pirmission extension

Pi extension that replaces the bash tool with permission-gated execution and exact-match allowlist persistence.

- It prompts before running each command:
  1. `allow once`
  2. `allow always`
  3. `deny`
- It executes approved commands in a real shell.
- It supports optional timeout (seconds).
- It persists only `allow always` entries in
  `.agents/pirmissions.jsonl` with exact-command matching.

## Pirmissions

- `allow once`: runs only this call.
- `allow always`: appends the exact command string to
  `.agents/pirmissions.jsonl` and auto-approves exact matches on later runs.
- `deny`: blocks execution.
- Timeout:
  - if `timeout` is passed: used as command timeout in seconds
  - if omitted: default `30` seconds

## Install

Persistent global install:

```bash
pi install git:git@github.com:AiSatan/pirmission.git
```

Persistent project-local install:

```bash
pi install -l git:git@github.com:AiSatan/pirmission.git
```

Temporary one-run test:

```bash
pi -e git:git@github.com:AiSatan/pirmission.git
```

To publish through npm, remove any uncommitted secrets or local files, then publish:

```bash
npm publish
```

Install from npm after publishing:

```bash
pi install npm:pirmission-bash-guard
```

## Notes

- This extension writes only `.agents/pirmissions.jsonl` (same workspace root as this repo).
- Matching is exact; no wildcard/substring logic.
