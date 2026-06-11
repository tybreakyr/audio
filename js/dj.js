// The jockey: two LLM turns per track.
//   1. Plan — given the set list and any listener request, propose search queries.
//   2. Pick — given the candidate tracks those searches returned, choose one
//      and write on-air banter introducing it.

import { chatJSON } from './llm.js';
import { searchTracks } from './jamendo.js';

const PERSONA = `You are the host of a small independent radio station that plays
Creative Commons music. You have warm, knowledgeable taste and a light touch on
the mic — a sentence or two between tracks, never a monologue. You build sets
with flow: songs should follow each other naturally in energy and mood, with an
occasional deliberate left turn to keep things interesting. You take listener
requests seriously but interpret them with taste.`;

const PLAN_SCHEMA = {
  type: 'object',
  properties: {
    searches: {
      type: 'array',
      items: { type: 'string' },
      description: 'One to three search queries for a music catalog: genres, moods, instruments, or descriptive phrases. Keep each short.',
    },
  },
  required: ['searches'],
  additionalProperties: false,
};

const PICK_SCHEMA = {
  type: 'object',
  properties: {
    track_id: { type: 'string', description: 'The id of the chosen track, exactly as listed.' },
    banter: { type: 'string', description: 'One or two spoken sentences introducing the track on air. Mention the artist. No emojis, no hashtags.' },
  },
  required: ['track_id', 'banter'],
  additionalProperties: false,
};

export async function nextTrack(settings, { history, request }) {
  const context = buildContext(history, request);

  const plan = await chatJSON(settings, {
    system: PERSONA,
    user: `${context}\n\nPropose 1-3 catalog search queries for what should play next. Respond with JSON only: {"searches": ["..."]}`,
    schema: PLAN_SCHEMA,
  });

  const queries = (plan.searches || []).slice(0, 3);
  if (queries.length === 0) throw new Error('The DJ could not think of anything to search for');

  const playedIds = new Set(history.map((t) => t.id));
  const seen = new Set();
  const candidates = [];
  for (const q of queries) {
    let results = [];
    try {
      results = await searchTracks(settings.jamendoClientId, q);
    } catch (err) {
      console.warn(`Search "${q}" failed:`, err);
    }
    for (const t of results) {
      if (!playedIds.has(t.id) && !seen.has(t.id)) {
        seen.add(t.id);
        candidates.push(t);
      }
    }
  }
  if (candidates.length === 0) {
    throw new Error(`No tracks found for: ${queries.join(', ')}. Try another request.`);
  }

  const menu = candidates
    .map((t) => `id ${t.id}: "${t.name}" by ${t.artist} (${formatDuration(t.duration)})${t.tags.length ? ` — ${t.tags.slice(0, 5).join(', ')}` : ''}`)
    .join('\n');

  const pick = await chatJSON(settings, {
    system: PERSONA,
    user: `${context}\n\nThe catalog returned these candidates:\n${menu}\n\nChoose the track that best fits the set right now and write your on-air intro. Respond with JSON only: {"track_id": "...", "banter": "..."}`,
    schema: PICK_SCHEMA,
  });

  const track = candidates.find((t) => t.id === String(pick.track_id)) || candidates[0];
  return { track, banter: pick.banter || `Up next: ${track.name} by ${track.artist}.` };
}

function buildContext(history, request) {
  const lines = [];
  if (history.length === 0) {
    lines.push('The show is just starting — this is the opening track.');
  } else {
    const recent = history.slice(-6)
      .map((t) => `- "${t.name}" by ${t.artist}${t.tags?.length ? ` (${t.tags.slice(0, 3).join(', ')})` : ''}`)
      .join('\n');
    lines.push(`Recently played (oldest first):\n${recent}`);
  }
  if (request) lines.push(`A listener just requested: "${request}"`);
  return lines.join('\n\n');
}

function formatDuration(seconds) {
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}
