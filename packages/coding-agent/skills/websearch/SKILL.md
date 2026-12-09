---
name: websearch
description: Search the web via Serper or You.com Eco. Configure access via /login, then MCP Connections. Takes one query and returns titles, URLs, snippets, and (with Serper) knowledge-graph data.
---

# Web Search

Select a provider in `/settings` → **Web search provider**:
**Serper** (Google results, the default) or **You.com Eco**.

## Setup

Get an API key for the selected provider ([Serper](https://serper.dev) or
[You.com Eco](https://you.com/platform)). Run `/login` in Prime Agent, switch to
**MCP Connections**, then choose **Serper (web search)** or **You.com Eco (web search)**
and paste the corresponding key. Prime Agent stores the key and makes it available
to this skill. The Eco web search key is separate from any Eco model key.
The skill does not fall back to the other provider.

If web search reports a missing key, walk the user through those two steps;
don't ask them to set environment variables.

Optional overrides (environment variables):

- `PRIME_AGENT_WEBSEARCH_TIMEOUT` - HTTP timeout in seconds (default 45).
- `PRIME_AGENT_WEBSEARCH_NUM_RESULTS` - number of organic results to return (default 5; Eco returns at most 10).

## Usage

Call the prepared `websearch` import directly in the Python kernel:

```python
print(await websearch("latest Prime Agent release"))
```
