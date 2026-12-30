// Local persistence API client (saves directly to data/*.json via Node server)

export async function fetchBootstrap() {
  const resp = await fetch('/api/bootstrap');
  if (!resp.ok) throw new Error('Failed to load closet data');
  return resp.json();
}

export async function saveDataFile(name, data) {
  const resp = await fetch(`/api/data/${name}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!resp.ok) throw new Error(`Failed to save ${name}`);
  return resp.json();
}
