# Fixed OAuth callbacks for configured MCP connectors

If a pre-registered remote MCP client requires one specific loopback redirect URI,
set `oauthRedirectUri` on its HTTP entry in your global `settings.json`:

```json
{
  "mcpServers": {
    "example": {
      "type": "http",
      "url": "https://mcp.example.com/mcp",
      "oauth": true,
      "oauthClientId": "your-registered-client-id",
      "oauthRedirectUri": "http://localhost:3118/callback"
    }
  }
}
```

Use the exact URI registered for that client. It must be HTTP with `localhost`,
`127.0.0.1`, or `[::1]`, an explicit port, and no query or fragment. The listener
uses `127.0.0.1` for `localhost` and `127.0.0.1`, and `::1` for `[::1]`. Prime Agent
sends the configured URI unchanged in both authorization and code exchange. If
the required port is busy, free it before retrying; no other port will be used.

Omit `oauthRedirectUri` to keep the connector’s default callback and client
registration behavior. Most connectors use dynamic ports; the built-in [Slack
connector](slack-mcp.md) uses its public desktop client and fixed port `3118`.
This setting does not add a connector to the bundled catalog or supply client
credentials.
