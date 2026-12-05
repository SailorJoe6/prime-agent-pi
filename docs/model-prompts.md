# Model prompt additions (PAPI-19)

## Current implementation checkpoint

The standalone resolver is implemented in
`packages/coding-agent/src/core/model-prompts.ts`. It is not yet connected to
session prompt composition or `prime-agent prompt`. Creating the configuration
below does not yet change requests. Custom prompts, append behavior, model
selection, and extension hooks are unchanged by this checkpoint.

## Configuration format

The resolver reads `model-prompts.toml` from the existing agent directory:

```toml
[[rule]]
match = ["provider/model-*", "internal/model-?"]
files = ["prompts/model-guidance.md"]

[[rule]]
match = ["model-*"]
files = ["prompts/common.md"]
```

Rules use string arrays for both `match` and `files`. Unknown keys are errors.
Matching is case-insensitive against the resolved `provider/id` and each
slash-delimited suffix. `*` does not cross `/`; `?` matches one character.
Brace alternatives such as `model-{one,two}` are supported.

Shipped rules run before user rules, preserving rule and file order. A file
name is included once at its first match, after removing `./` components.
User files override shipped content of the same name. Content is trimmed,
empty content is omitted, and additions are joined by two newlines. The
current shipped defaults contain no rules or files.

File names are relative to the agent directory. Absolute paths, `..`
components, and symlinks escaping that directory are rejected. Internal
symlinks to regular files are allowed. Files must be regular UTF-8 text files.
Only missing user files can fall back to shipped content.

An absent optional user map is normal. All referenced files are validated,
even for unmatched rules or when no model is supplied. An invalid map or file
disables all model additions. The resolver returns diagnostics separately from
text and does not print them or send them to a provider. Wiring those
diagnostics to session UI and CLI stderr remains part of the integration work.

## Validation

From `packages/coding-agent`:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/model-prompts.test.ts
```

The suite uses temporary maps and files. Request capture, offline preview, and
custom-prompt/append/extension integration coverage remain for the next slice.
