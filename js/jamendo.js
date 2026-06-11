// Jamendo API client. Free client ID: https://devportal.jamendo.com/
// All tracks returned are Creative Commons licensed and legal to stream.

const API_BASE = 'https://api.jamendo.com/v3.0';

export async function searchTracks(clientId, query, { limit = 8 } = {}) {
  const params = new URLSearchParams({
    client_id: clientId,
    format: 'json',
    limit: String(limit),
    search: query,
    include: 'musicinfo',
    audioformat: 'mp32',
    boost: 'popularity_month',
  });

  const res = await fetch(`${API_BASE}/tracks/?${params}`);
  if (!res.ok) throw new Error(`Jamendo request failed (HTTP ${res.status})`);
  const data = await res.json();
  if (data.headers?.status !== 'success') {
    throw new Error(`Jamendo error: ${data.headers?.error_message || 'unknown'}`);
  }

  return data.results.map((t) => ({
    id: String(t.id),
    name: t.name,
    artist: t.artist_name,
    album: t.album_name,
    duration: t.duration,
    audioUrl: t.audio,
    imageUrl: t.image,
    licenseUrl: t.license_ccurl,
    tags: [
      ...(t.musicinfo?.tags?.genres || []),
      ...(t.musicinfo?.tags?.vartags || []),
    ],
  }));
}
