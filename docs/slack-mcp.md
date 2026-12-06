# Slack MCP connector

Open `/plugins` (or `/mcp`), search for **Slack**, and choose Connect. You can
also run `/mcp login slack`. Complete Slack’s consent screen in your browser.
After connection verification, use the generic MCP API:

```python
tools = await mcp.list_tools("slack")
# Read the returned inputSchema before calling a tool.
```

The default connector uses Slack’s hosted Streamable HTTP endpoint,
`https://mcp.slack.com/mcp`. Like upstream stable v0.10.1 (#3660), it uses the
public desktop client published in [Slack’s harness guide](https://docs.slack.dev/ai/slack-mcp-server/connect-to-harnesses/):
client ID `1601185624273.8899143856786` and exact callback
`http://localhost:3118/callback`. This is the client used by Slack’s Claude
plugin, so the consent screen may identify the app as Claude. No Claude install
or credentials are needed. Login uses PKCE and state validation without a client
secret. Grants stay in Prime Agent’s own auth store.

Slack does not support dynamic client registration. Workspace administrators
still control app approval and granted scopes. The public client registration
is controlled by Slack and its partner; changes may require a connector update.
Default discovery and offline OAuth tests do not prove live sign-in, workspace
approval, or access to any particular Slack data.

If port `3118` is busy, finish or close the other login attempt before retrying.
Prime Agent reports the conflict rather than using an unregistered port. For
SSH, forward local port `3118` to the same port on the host running Prime Agent,
or paste the final redirect URL into the auth panel.

Existing user-declared servers and explicit OAuth client settings keep their
behavior. Explicit client identity settings replace the default desktop identity;
use the callback registered for that client. See [fixed OAuth callbacks](mcp-fixed-oauth-callback.md).
Disconnect with `/mcp logout slack`.
