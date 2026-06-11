# Open Jockey

An AI radio jockey for Creative Commons music. A single static page — hostable
free on GitHub Pages — where an LLM of your choice curates a continuous radio
set from [Jamendo](https://www.jamendo.com)'s legally free catalog, introduces
each track with spoken banter, and takes listener requests.

No ads, no accounts, no backend, no telemetry. **Bring your own key.**

## How it works

```
Browser (GitHub Pages)
 ├── Jamendo API ── search & stream CC-licensed tracks (free client ID)
 ├── LLM provider ── picks tracks + writes banter (your key, or localhost)
 └── speechSynthesis ── speaks the banter (built into your browser, free)
```

Each turn, the DJ sees the recent set list and any listener request, proposes
catalog searches, reviews the candidates, picks a track, and writes its on-air
intro. Everything runs client-side; your keys live in `localStorage` and are
sent only to the provider you chose.

## Setup

1. **Jamendo client ID** (free): register an app at
   [devportal.jamendo.com](https://devportal.jamendo.com/) and copy the client ID.
2. **An LLM** — any one of:
   - **Anthropic** — an API key from [platform.claude.com](https://platform.claude.com).
     Browser-direct calls are supported via the
     `anthropic-dangerous-direct-browser-access` header (safe here: the key is
     your own, entered locally).
   - **OpenAI / OpenRouter** — an API key from the respective console.
   - **Ollama (localhost, completely free)** — install [Ollama](https://ollama.com),
     pull a model, and allow this site's origin:

     ```sh
     OLLAMA_ORIGINS="https://YOURNAME.github.io" ollama serve
     ```

     No API key needed. (Safari blocks HTTPS→localhost requests; use
     Chrome or Firefox for the localhost option.)
   - **Custom** — any OpenAI-compatible endpoint (LM Studio, llama.cpp server,
     vLLM, …).
3. Open the site, hit ⚙, paste the values, and start the radio.

## Run locally

Any static file server works:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

(Opening `index.html` directly via `file://` won't work — ES modules require http.)

## Publish on GitHub Pages

```sh
git init && git add -A && git commit -m "Open Jockey"
gh repo create open-jockey --public --source . --push
gh api repos/{owner}/open-jockey/pages -X POST -f 'source[branch]=main' -f 'source[path]=/'
```

Or via the UI: push the repo, then Settings → Pages → Deploy from branch → `main` / root.

## Security posture

- This site has **zero external scripts** — no CDNs, no analytics, no
  dependencies. What you see in this repo is everything that runs.
- API keys are stored in `localStorage` on your device and sent only to the
  provider you configured. Anyone who can run JavaScript on this page could
  read them, which is exactly why the page runs nothing but its own code.
- Use a dedicated, spend-capped API key if your provider supports it.

## Licensing notes

- Tracks are streamed directly from Jamendo under Creative Commons licenses;
  the player displays and links each track's license. If you reuse a track
  outside of listening, follow its specific license (some are NonCommercial
  or NoDerivatives, and all require attribution).
- This project deliberately does **not** stream from the Free Music Archive:
  FMA [prohibits hotlinking](https://freemusicarchive.org/app-developers) and
  has no public API. Jamendo's API exists for exactly this use.
