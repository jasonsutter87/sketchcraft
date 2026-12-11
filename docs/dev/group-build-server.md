# Build with friends: the server

Everyone in a room connects to one small relay server. The server passes messages between them: who is in the room, cursors, chat and the host's model updates. It never stores or opens the model. The host's copy of SketchCraft is the source of truth.

The server is **partyparrot**, a small open-source presence and relay server (github.com/jasonsutter87/partyparrot). The name only appears here and in the server's own repo. In the app it is just "the server".

## The free relay (the default)

`wss://partyparrot.jasonsutter87.workers.dev` is partyparrot running on Cloudflare's **free** plan (Workers + Durable Objects, one object per room).

- **Cost:** none. On the free plan Cloudflare refuses connections once the daily quota is used up and never bills. If that happens, rooms stop working until 00:00 UTC.
- **Quota:** about 100,000 Durable Object requests a day. Incoming WebSocket messages count 20 to 1, which is why the app sends a cursor at most 5 times a second, and none while it is still.
- **Limits:** 6 people per room (`MAX_ROOM_USERS`) and 20 connections a minute per IP. A user id that is already live can't be taken over.
- **Deploying:** see partyparrot's `deploy/CLOUDFLARE.md`. Never add a payment method to the account.

## Running your own

Any partyparrot server works. Put its `wss://` address in File › Build with friends… › Server.

- **On one machine:** `bun run src/server.ts` (port 8787) and `ws://localhost:8787`. Plain `ws://` is allowed only for localhost.
- **Docker:** the Dockerfile is in the partyparrot repo.
- **Your own Cloudflare account:** run `npx wrangler deploy`.

Set the room cap to 6 to match the app (`MAX_ROOM_USERS=6`).

## In the app

- `app/src/group/prefs.ts`: `DEFAULT_SERVER`. A saved `ws://localhost:8787`, the old default, moves over to the free relay once.
- `app/src/group/code.ts`: 8-character room codes. The room's address on the server is a salted hash of the code.
- `app/src/group/session.ts`:
  - `CURSOR_MS` (200 ms) sets the cursor send rate.
  - Close code `4001` shows "This room is full".
