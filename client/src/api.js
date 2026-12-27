export async function api(path, body, method = body ? 'POST' : 'GET') {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.token}` },
    body: body && JSON.stringify(body)
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Server not reachable');
  return res.headers.get('content-type').includes('pdf') ? res.blob() : res.json();
}
