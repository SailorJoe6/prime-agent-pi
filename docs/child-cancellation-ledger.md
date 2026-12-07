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
`AgentSession` child after its runtime cleanup succeeds. Explicit cancellation
through `cancelRlmChildRun` records `user_cancel` after the child's asynchronous
abort succeeds. Its boolean result reports admission, not confirmation. While
abort is pending, terminal outcomes wait; a refused abort restores the prior
live status without a cancellation claim, so callers can retry. Cancellation
admitted during runtime startup waits for the actual child to be published and
uses its first abort result. Cancellation between the running notification and
original task dispatch also waits for confirmation before choosing an outcome.
A refused abort allows the original task to start and remains retryable through
the same child handle. A later parent abort or update restart takes precedence
over that pending explicit request.
Explicit cancellation also follows live descendants, including descendants
retained under a completed child. Each confirmed descendant abort records
`user_cancel` in that descendant's direct parent's ledger with its own original
spawn request. A refused descendant abort does not create a cancellation record.
The nonblocking delete receipt and invocation of abort do not prove that cleanup
succeeded. Removing an idle retained child does not create a cancellation
record. If a naturally returned child receives an active follow-up through
`agent_message.send`, successful live deletion or daemon parent-kill closure
records cancellation using its original spawn attribution. Activity is sampled
at the child's first actual abort or synchronous disposal, not at the earlier
delete preflight or parent-kill reservation. A follow-up that finishes naturally
before that interruption produces no cancellation record. Its legitimate prior
return remains intact. A cancelled run does not claim a clean `child_returned` event.
Cancellation claims are at most once per child, including recorder resume.

A daemon parent kill reserves its live, resident child runs before teardown can
release them. After each child's close succeeds, its direct parent's recorder
writes `close:killed` using the durable child ID and original spawn-associated
request. A failed close does not confirm a cancellation record. This also
prevents child work that already committed a request from claiming a clean
return while the parent is being killed.

Existing request-to-request edge folding and legacy `child_returned` records
remain unchanged. Serving-model stream adapters preserve provenance unwrapping,
so inherited child streams do not write requests into the parent ledger and side
questions remain outside session provenance. Cancellation is a separate
parent-to-child ledger event, not a fabricated return or a new request-to-request
edge type. Old readers that ignore unknown event types can continue reading the
ledger without migration.

## Coverage limits

Parent-kill recording covers the daemon's successful worker-local child-close
path. A supervisor forwarding receipt or forced worker stop is not cancellation
confirmation. Cancellation admitted before a child runtime exists has neither
a durable child identity nor a confirmed abort at admission, so it writes no
cancellation record then. Successful late publication records cancellation only
after the first actual abort fulfills, using the original spawn request and
durable child identity. Failed startup without publication records none. Generic
disposal, daemon restart, and update are not evidence of a parent cancellation
and do not emit it. This does not establish full
upstream cancellation parity or change the daemon protocol or Python APIs.
