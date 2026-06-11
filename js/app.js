import { nextTrack } from './dj.js';
import { PROVIDER_DEFAULTS } from './llm.js';

const SETTINGS_KEY = 'open-jockey-settings';

const $ = (id) => document.getElementById(id);
const els = {
  player: $('player'),
  startBtn: $('start-btn'),
  skipBtn: $('skip-btn'),
  requestInput: $('request-input'),
  requestBtn: $('request-btn'),
  nowPlaying: $('now-playing'),
  artwork: $('artwork'),
  trackName: $('track-name'),
  trackArtist: $('track-artist'),
  trackLicense: $('track-license'),
  djBooth: $('dj-booth'),
  banter: $('banter'),
  history: $('history'),
  historyList: $('history-list'),
  status: $('status'),
  settingsBtn: $('settings-btn'),
  settingsDialog: $('settings-dialog'),
  settingsForm: $('settings-form'),
};

const state = {
  settings: loadSettings(),
  history: [],
  busy: false,
  started: false,
};

// --- Settings -------------------------------------------------------------

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch {
    return {};
  }
}

function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function settingsComplete() {
  const s = state.settings;
  if (!s.jamendoClientId) return false;
  if (s.provider === 'ollama') return true; // no key needed locally
  return Boolean(s.apiKey);
}

function openSettings() {
  const form = els.settingsForm;
  const s = state.settings;
  form.jamendoClientId.value = s.jamendoClientId || '';
  form.provider.value = s.provider || 'anthropic';
  form.apiKey.value = s.apiKey || '';
  form.model.value = s.model || '';
  form.baseUrl.value = s.baseUrl || '';
  form.tts.checked = s.tts !== false;
  syncProviderFields();
  els.settingsDialog.showModal();
}

function syncProviderFields() {
  const form = els.settingsForm;
  const provider = form.provider.value;
  const defaults = PROVIDER_DEFAULTS[provider] || {};
  form.model.placeholder = defaults.model || 'model id';
  const needsUrl = provider === 'custom' || provider === 'ollama';
  $('base-url-row').classList.toggle('hidden', !needsUrl);
  form.baseUrl.placeholder = defaults.baseUrl || 'https://host/v1';
}

els.settingsBtn.addEventListener('click', openSettings);
els.settingsForm.provider.addEventListener('change', syncProviderFields);

els.settingsDialog.addEventListener('close', () => {
  if (els.settingsDialog.returnValue !== 'save') return;
  const form = els.settingsForm;
  state.settings = {
    jamendoClientId: form.jamendoClientId.value.trim(),
    provider: form.provider.value,
    apiKey: form.apiKey.value.trim(),
    model: form.model.value.trim(),
    baseUrl: form.baseUrl.value.trim(),
    tts: form.tts.checked,
  };
  saveSettings(state.settings);
  setStatus(settingsComplete() ? 'Settings saved. Ready when you are.' : 'Settings saved — still missing a key or client ID.');
});

// --- Speech ---------------------------------------------------------------

function speak(text) {
  return new Promise((resolve) => {
    if (state.settings.tts === false || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    utterance.onend = resolve;
    utterance.onerror = resolve;
    speechSynthesis.speak(utterance);
  });
}

// --- Playback loop ----------------------------------------------------------

async function spinNext(request = null) {
  if (state.busy) return;
  if (!settingsComplete()) {
    setStatus('Add your Jamendo client ID and an API key in settings first.');
    openSettings();
    return;
  }

  state.busy = true;
  els.startBtn.disabled = true;
  els.skipBtn.disabled = true;
  setStatus(request ? 'The DJ is considering your request…' : 'The DJ is picking the next track…');

  try {
    const { track, banter } = await nextTrack(
      { ...state.settings },
      { history: state.history, request },
    );
    await playTrack(track, banter);
  } catch (err) {
    console.error(err);
    setStatus(`⚠ ${err.message}`);
  } finally {
    state.busy = false;
    els.startBtn.disabled = false;
    els.skipBtn.disabled = false;
  }
}

async function playTrack(track, banter) {
  state.history.push(track);

  els.nowPlaying.classList.remove('hidden');
  els.djBooth.classList.remove('hidden');
  els.history.classList.remove('hidden');
  els.skipBtn.classList.remove('hidden');
  els.startBtn.classList.add('hidden');

  els.artwork.src = track.imageUrl || '';
  els.trackName.textContent = track.name;
  els.trackArtist.textContent = track.artist;
  els.trackLicense.href = track.licenseUrl || '#';
  els.banter.textContent = banter;

  const li = document.createElement('li');
  li.textContent = `${track.name} — ${track.artist}`;
  els.historyList.appendChild(li);

  setStatus('');
  els.player.src = track.audioUrl;

  await speak(banter);
  try {
    await els.player.play();
  } catch (err) {
    // Autoplay was blocked — the user can press play on the audio element.
    console.warn('Autoplay blocked:', err);
    setStatus('Press play on the player to start the track.');
  }
}

els.player.addEventListener('ended', () => spinNext());

els.startBtn.addEventListener('click', () => {
  state.started = true;
  spinNext();
});

els.skipBtn.addEventListener('click', () => {
  els.player.pause();
  spinNext();
});

function submitRequest() {
  const text = els.requestInput.value.trim();
  if (!text) return;
  els.requestInput.value = '';
  els.player.pause();
  spinNext(text);
}

els.requestBtn.addEventListener('click', submitRequest);
els.requestInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') submitRequest();
});

function setStatus(text) {
  els.status.textContent = text;
}

// --- First run --------------------------------------------------------------

if (!settingsComplete()) {
  setStatus('First time here? Open settings (⚙) to add your Jamendo client ID and LLM key.');
}
