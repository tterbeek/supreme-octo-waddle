type StravaCredentials = { access_token: string; refresh_token: string };
type ClientCredentials = { id: string; secret: string };

export async function revokeStravaAuthorization(
  connection: StravaCredentials,
  client: ClientCredentials | null,
  onRefresh: (tokens: StravaCredentials & { expires_at: number }) => Promise<void>,
  request = fetch,
): Promise<boolean> {
  const deauthorize = (token: string) => request("https://www.strava.com/oauth/deauthorize", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ access_token: token }),
    signal: AbortSignal.timeout(7000),
  });
  const result = await deauthorize(connection.access_token);
  if (result.ok) return true;
  if (result.status !== 401 && result.status !== 400) return false;
  if (!client || !connection.refresh_token) return false;
  const response = await request("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: client.id, client_secret: client.secret,
      refresh_token: connection.refresh_token, grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(7000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    return response.status === 400 && (payload.error === "invalid_grant"
      || Array.isArray(payload.errors) && payload.errors.some((issue: { field?: string; code?: string }) =>
        issue.field === "refresh_token" && issue.code === "invalid"));
  }
  if (typeof payload.access_token !== "string" || typeof payload.refresh_token !== "string"
    || !Number.isFinite(payload.expires_at)) return false;
  await onRefresh(payload);
  return (await deauthorize(payload.access_token)).ok;
}
