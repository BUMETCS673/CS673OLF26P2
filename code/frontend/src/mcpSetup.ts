// The JSON that Claude Code (a project's .mcp.json), Cursor and VS Code read for a remote server.
export function mcpConfig(url: string, token: string) {
  const server = { type: 'http', url, headers: { Authorization: `Bearer ${token}` } };
  return JSON.stringify({ mcpServers: { cadence: server } }, null, 2);
}

export function claudeCodeCommand(url: string, token: string) {
  return `claude mcp add --transport http cadence ${url} --header "Authorization: Bearer ${token}"`;
}
