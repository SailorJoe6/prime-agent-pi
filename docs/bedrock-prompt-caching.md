# Bedrock prompt cache points

The Bedrock adapter recognizes Claude Fable, Mythos, Opus, Sonnet and Haiku
model IDs with a numeric major generation of 5 or later, including two-digit
generations. It also checks normalized display names for application inference
profiles whose ARNs do not identify the model. Existing Claude 4, Claude 3.7
Sonnet, Claude 3.5 Haiku and force-override matching is unchanged.

With short retention, the adapter appends a default cache point after non-empty
system text and after the final message only when that message has the user
role. Long retention adds `ttl: "1h"` to those points. Retention `none` emits
neither point. An assistant-ending conversation keeps eligible system caching
but receives no message cache point.

These are local request-conversion rules, not a guarantee of service-side
caching, model availability, minimum token thresholds or billing savings.
`packages/ai/test/bedrock-thinking-payload.test.ts` checks the request before
transport with a mocked SDK; it does not send AWS requests or use credentials.

Reference: [upstream v0.10.2 converter](https://github.com/PrimeIntellect-ai/prime-agent/blob/100e7053374b2bac188387652397820564cf92df/crates/pa-ai/src/providers/bedrock/convert.rs#L75-L105).
