// Shared office leaderboard (Supabase). The publishable key is meant to live
// in public web pages; the table's row-level security only allows reading and
// adding scores.
const URL_BASE = 'https://mrdjqqlbriatfwxpcgxt.supabase.co/rest/v1/scores';
const KEY = 'sb_publishable_UGElUpNUh-aJmSFpUbMIyQ_rM4-axQc';
// New-style publishable keys go in the apikey header only; they're not JWTs,
// so sending them as an Authorization: Bearer token gets rejected.
const HEADERS = { apikey: KEY, 'Content-Type': 'application/json' };

export async function topScores(limit = 10) {
  const res = await fetch(`${URL_BASE}?select=name,seconds,traps,method,created_at&order=seconds.asc&limit=${limit}`, { headers: HEADERS });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.warn('Leaderboard read failed', res.status, body);
    throw new Error(`Leaderboard read failed (${res.status})`);
  }
  return res.json();
}

export async function submitScore({ name, seconds, traps, method }) {
  const clean = String(name).trim().replace(/\s+/g, ' ').slice(0, 20);
  if (!clean) throw new Error('Enter a name');
  const res = await fetch(URL_BASE, {
    method: 'POST',
    headers: { ...HEADERS, Prefer: 'return=minimal' },
    body: JSON.stringify({ name: clean, seconds: Math.round(seconds * 10) / 10, traps, method }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.warn('Leaderboard save failed', res.status, body);
    throw new Error(`Couldn't save score (${res.status})`);
  }
}
