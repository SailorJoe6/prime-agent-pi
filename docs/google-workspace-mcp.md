# Google Drive and Google Sheets MCP

Configure Google’s remote Workspace MCP servers as user-defined HTTP servers in
Prime Agent Pi. They are not bundled connectors, and you supply your own OAuth
client. Check Google’s [Workspace MCP setup guide](https://developers.google.com/workspace/guides/configure-mcp-servers)
for Developer Preview eligibility and API enablement.

## Register a Google OAuth client

1. In Google Cloud, enable the product API and MCP service for each server you
   want to use. In **Google Auth Platform**, set up the consent screen and add
   the scopes you intend to request under **Data Access**.
2. Create a **Web application** OAuth client. Select **Use this client for an
   AI-powered agent**. Add an authorized redirect URI on a free local port, such
   as `http://localhost:8719/callback`.
3. Put the client secret in the `GOOGLE_WORKSPACE_MCP_CLIENT_SECRET` environment
   variable where Prime Agent Pi runs. Keep the secret out of `settings.json`.
   The variable must be available for both login and token refresh.

## Add the servers to Pi

Merge the entries you need into `mcpServers` in `~/.prime/agent/settings.json`.
Do not put them in project settings. Replace `YOUR_GOOGLE_OAUTH_CLIENT_ID` with
Google’s client ID. Use the **exact** registered redirect URI in
`oauthRedirectUri`, including its host, port, and path. The port must be free at
login. List the scopes you need in `oauthScopes`; the Drive example requests
read-only access, and the Sheets example also requests spreadsheet access.

```json
{
  "mcpServers": {
    "google-drive": {
      "type": "http",
      "url": "https://drivemcp.googleapis.com/mcp/v1",
      "oauth": true,
      "oauthClientId": "YOUR_GOOGLE_OAUTH_CLIENT_ID",
      "oauthClientSecretEnvVar": "GOOGLE_WORKSPACE_MCP_CLIENT_SECRET",
      "oauthRedirectUri": "http://localhost:8719/callback",
      "oauthScopes": ["https://www.googleapis.com/auth/drive.readonly"]
    },
    "google-sheets": {
      "type": "http",
      "url": "https://sheetsmcp.googleapis.com/mcp/v1",
      "oauth": true,
      "oauthClientId": "YOUR_GOOGLE_OAUTH_CLIENT_ID",
      "oauthClientSecretEnvVar": "GOOGLE_WORKSPACE_MCP_CLIENT_SECRET",
      "oauthRedirectUri": "http://localhost:8719/callback",
      "oauthScopes": [
        "https://www.googleapis.com/auth/drive.readonly",
        "https://www.googleapis.com/auth/spreadsheets"
      ]
    }
  }
}
```

In Pi, run `/mcp login google-drive` or `/mcp login google-sheets` and review
Google’s consent screen in your browser. Pi asks Google for offline access and
consent (`access_type=offline`, `prompt=consent`) so it can refresh access if
Google issues a refresh token. To disconnect locally, run `/mcp logout google-drive`
or `/mcp logout google-sheets`.
