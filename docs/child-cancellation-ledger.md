# Child cancellation records

The parent semantic ledger can contain a `child_cancelled` JSONL event:

```json
{"type":"child_cancelled","session_id":"parent-session","child_session_id":"child-session","request_id":"parent-request","reason":"parent_delete"}
```

`session_id` and `child_session_id` are durable session IDs. `request_id`
is the parent request associated with the child at spawn, not a later unrelated
parent turn. A child without that attribution produces no cancellation record.
`reason` identifies the parent action; readers retain unknown future values.

The current implementation records explicit deletion of a live in-process
`AgentSession` child after its runtime cleanup succeeds. The nonblocking delete
receipt and the invocation of abort do not prove that cleanup succeeded. Removing
an already finished child does not create a cancellation record. A cancelled
child does not claim a clean `child_returned` event. Cancellation claims are
at most once per child, including recorder resume.

Existing request-to-request edge folding and legacy `child_returned` records
remain unchanged. Serving-model stream adapters preserve provenance unwrapping,
so inherited child streams do not write requests into the parent ledger and side
questions remain outside session provenance. Cancellation is a separate parent-to-child ledger event, not
a fabricated return or a new request-to-request edge type. Old readers that
ignore unknown event types can continue reading the ledger without migration.

## Coverage limits

Explicit cancel, refused-abort recovery, supervisor-owned children, and parent
session kill are not yet wired to this event. Generic disposal, daemon restart,
and update are not evidence of a parent cancellation and do not emit it. This
slice does not establish full upstream cancellation parity or change the daemon
protocol or Python APIs.
