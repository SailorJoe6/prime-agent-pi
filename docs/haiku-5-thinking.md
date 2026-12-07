# Haiku 5.x thinking controls

The existing Anthropic Messages and Amazon Bedrock Converse routes recognize
Haiku 5.x as adaptive-thinking models. Selected supported reasoning levels use
`thinking.type: "adaptive"` and `output_config.effort`, not a token budget.
The existing model effort mapping and thinking-display policy still apply.

Explicit `reasoning: "off"` disables thinking. Bedrock sends only
`thinking: { type: "disabled" }` in additional model request fields for Haiku 5.x;
it does not add effort, a budget, or the interleaved-thinking beta.
Omitted reasoning remains distinct from explicit off on Bedrock. Haiku 4.5
retains its existing budget and off behavior. Provider selection, catalog
entries, caching, and transcript formats are unchanged.

## Offline validation (PAPI-55)

From `packages/ai`:

```sh
npx tsx ../../node_modules/vitest/dist/cli.js --run test/anthropic-thinking-disable.test.ts test/bedrock-thinking-payload.test.ts
```

The suites capture SDK-bound requests without real provider credentials or
requests. Anthropic uses a local HTTP server on an ephemeral port. Bedrock
captures the Converse command at the SDK boundary. The cases cover distinct
effort levels, explicit off, ID spellings, Bedrock display-name fallback,
and legacy model controls.

The request contract follows upstream commit
`1cc6103a4caa8097a848a723433897fd6dbdf033` (#3756). The referenced Bedrock
event-parser change is not part of this request-only adaptation.

Validation on the PAPI-55 candidate: both modified suites passed all 90 tests
with shuffle seeds 55, 155, and 255. `npm run check` and
`npm run check:test-policy` passed. Temporary production mutations were
restored after proving failures: Anthropic recognition, fixed-medium effort,
and disabled-thinking suppression each failed the three Haiku 5 cases;
Bedrock fixed-medium effort failed 13 cases, combined recognition/off erasure
failed seven, and disabled-thinking removal failed five. No live-provider
validation is claimed.
