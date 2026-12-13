# Putting Annexation online (and on phones)

The server is one process: it serves the web app and runs the live game (socket.io).
Once it has a public `https://` address, anyone can play in a browser, and phones can
install it as an app.

## Option A — Render (recommended, about $7/month)

1. Sign in at render.com with your GitHub account.
2. **New → Blueprint**, then pick the `annexation` repository. Render reads `render.yaml`:
   a Docker web service with a 1 GB disk at `/data`, so games survive restarts.
3. Click **Apply**. The first build takes a few minutes. You get an address such as
   `https://annexation.onrender.com`.
4. Each `git push` to `main` redeploys automatically.

Free plan: it works, but the server sleeps after 15 idle minutes (the first visit then
takes about a minute) and forgets games on every restart. To use it, change `plan:` in
`render.yaml` to `free` and delete the `disk:` block.

## Option B — any Docker host (Fly.io, Railway, a VPS)

```
docker build -t annexation .
docker run -p 3001:3001 -v annexation-data:/data annexation
```

Settings (environment variables):

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3001` | Port the server listens on |
| `ANNEX_DATA_DIR` | `/data` in Docker, `.data` locally | Where games are saved; mount a persistent disk here |

Health check: `GET /healthz`.

Phones need **https** to install the app; Render, Fly.io and Railway provide it.

## Installing on a phone

- **Android (Chrome):** open the address. Tap **Install app** on the home screen, or
  ⋮ → **Install app** / **Add to Home screen**.
- **iPhone / iPad (Safari):** open the address. Tap **Install on iPhone** for the steps:
  Share → **Add to Home Screen** → **Add**.

The app opens full-screen from its own icon. Updates arrive on their own: the next
launch loads the newest version.

## Housekeeping

Rooms nobody has opened for 7 days (finished games after 1 day) are removed hourly.
App icons are drawn by `scripts/gen-icons.ts` (`npx tsx scripts/gen-icons.ts`).
