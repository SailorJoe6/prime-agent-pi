# Model prompt additions (PAPI-19)

## Prompt composition

Matching additions enter the default system prompt before project resources
and ordinary append text. Rebuilding the prompt or changing the resolved model
recomputes additions from the base; unmatched models do not retain previous
additions. Routed image requests and backup retries use the serving model’s
additions while retaining existing model-selection behavior. Selecting a model
during a pending tool remains available; requests in the active loop keep the
serving model’s additions, and the next loop uses the newly selected model.
Custom system prompts replace the default and do not receive model additions.
Extension hooks still see the composed prompt and can extend or replace it.

Offline `prime-agent prompt` uses local model metadata to resolve an explicit
`--model`, or uses the exact saved provider/model pair. It does not contact
providers. When no identity resolves, no model additions are included. The
preview output schema and ordinary append behavior are unchanged.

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
text and does not print them or send them to a provider. Sessions and offline
preview report them on stderr, never in model context or machine-readable
stdout. Custom replacement prompts bypass model additions and their diagnostics.

## Validation

From `packages/coding-agent`:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/model-prompts.test.ts test/suite/agent-session-prompt.test.ts test/public-command.test.ts
```

Tests use temporary maps/files, faux-provider request captures, and offline CLI
processes. Shipped/user precedence uses a shipped fixture because the bundled
defaults are empty. No live provider calls or credentials are needed.
