import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import type {
  ClientToServer,
  ServerToClient,
  RoomState,
} from "../../shared/events.js";
import { createRoom, joinRoom, getRoom, leaveRoom } from "./rooms.js";
import {
  addSeen,
  getMovieGame,
  startMovieGame,
  stopMovieGame,
} from "./games/movieGuess.js";
import { applySettings } from "./games/movieSettings.js";
import { getKartGame, startKartGame, stopKartGame } from "./games/kartRace.js";
import { getTootGame, startTootGame, stopTootGame } from "./games/tootRaft.js";
import { getTankGame, startTankGame, stopTankGame } from "./games/tankDuel.js";
import { getBomberGame, startBomberGame, stopBomberGame } from "./games/bomber.js";
import { getMilitiaGame, startMilitiaGame, stopMilitiaGame } from "./games/militia.js";
import { limitsFor } from "./games/limits.js";

const app = express();
app.use(cors());
app.get("/health", (_req, res) => res.json({ ok: true }));

// production: serve the built client from this same server
const clientDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../client/dist",
);
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/socket.io"))
      return next();
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

const httpServer = createServer(app);
const io = new Server<ClientToServer, ServerToClient>(httpServer, {
  cors: { origin: "*" },
  transports: ["websocket"],
});

const clean = (s: string) => (s ?? "").trim().slice(0, 16) || "Player";

io.on("connection", (socket) => {
  const broadcast = (room: RoomState) =>
    io.to(room.code).emit("room:state", room);

  const leave = () => {
    const room = leaveRoom(socket.id);
    if (room) {
      stopMovieGame(room.code);
      stopKartGame(room.code);
      stopTootGame(room.code);
      stopTankGame(room.code);
      stopMilitiaGame(room.code);
      stopBomberGame(room.code);
      socket.leave(room.code);
      broadcast(room);
    }
  };

  socket.on("time:sync", (ack) => ack(Date.now()));

  socket.on("room:create", ({ name }, ack) => {
    const room = createRoom(socket.id, clean(name));
    socket.join(room.code);
    ack({ ok: true, code: room.code });
  });

  socket.on("room:join", ({ code, name }, ack) => {
    const roomCode = (code ?? "").trim().toUpperCase();
    const res = joinRoom(socket.id, roomCode, clean(name));
    if ("error" in res) return ack({ ok: false, error: res.error });
    socket.join(res.room.code);
    broadcast(res.room);
    ack({ ok: true, state: res.room, you: socket.id });
  });

  socket.on("room:leave", leave);
  socket.on("disconnect", leave);

  socket.on("room:ready", (ready) => {
    const room = getRoom(socket.id);
    const me = room?.players.find((p) => p.id === socket.id);
    if (!room || !me) return;
    me.ready = ready;
    broadcast(room);
  });

  socket.on("room:select-game", (gameId) => {
    const room = getRoom(socket.id);
    if (!room || room.phase !== "lobby") return;
    room.gameId = gameId;
    room.limits = limitsFor(gameId);
    room.players.forEach((p) => (p.ready = false));
    broadcast(room);
  });

  socket.on("room:set-mode", (mode) => {
    const room = getRoom(socket.id);
    if (!room || room.phase !== "lobby") return;
    if (mode !== "versus" && mode !== "coop") return;
    room.mode = mode;
    room.players.forEach((p) => (p.ready = false));
    broadcast(room);
  });

  socket.on("room:set-settings", (patch) => {
    const room = getRoom(socket.id);
    if (!room || room.phase !== "lobby") return;
    room.settings = applySettings(room.settings, patch ?? {});
    room.players.forEach((p) => (p.ready = false));
    broadcast(room);
  });

  socket.on("room:start", () => {
    const room = getRoom(socket.id);
    if (!room || !room.gameId) return;
    const { min, max } = room.limits;
    if (
      room.players.length < min ||
      room.players.length > max ||
      !room.players.every((p) => p.ready)
    )
      return;
    room.phase = "playing";
    broadcast(room);
    if (room.gameId === "movie-guess") startMovieGame(io, room);
    if (room.gameId === "kart-race") startKartGame(io, room);
    if (room.gameId === "toot-raft") startTootGame(io, room);
    if (room.gameId === "tank-duel") startTankGame(io, room);
    if (room.gameId === "cat-militia") startMilitiaGame(io, room);
    if (room.gameId === "cat-bomber") startBomberGame(io, room);
  });

  socket.on("room:back", () => {
    const room = getRoom(socket.id);
    if (!room) return;
    stopMovieGame(room.code);
    stopKartGame(room.code);
    stopTootGame(room.code);
    stopTankGame(room.code);
    stopMilitiaGame(room.code);
    stopBomberGame(room.code);
    room.phase = "lobby";
    room.players.forEach((p) => (p.ready = false));
    broadcast(room);
  });

  /* ----- movie guess ----- */

  socket.on("movie:request-state", () => {
    const room = getRoom(socket.id);
    const game = room && getMovieGame(room.code);
    if (game?.ready) socket.emit("movie:state", game.publicState());
    if (game) socket.emit("movie:state", game.publicState());
  });

  socket.on("movie:guess", (text) => {
    const room = getRoom(socket.id);
    if (room) getMovieGame(room.code)?.guess(socket.id, text);
  });

  socket.on("movie:history", (ids) => {
    const room = getRoom(socket.id);
    if (room && Array.isArray(ids)) addSeen(room.code, ids);
  });

  socket.on("movie:skip", () => {
    const room = getRoom(socket.id);
    if (room) getMovieGame(room.code)?.skip(socket.id);
  });

  /* ----- kart race ----- */

  const kart = () => {
    const room = getRoom(socket.id);
    return room ? getKartGame(room.code) : undefined;
  };

  socket.on("kart:request-state", () => {
    const game = kart();
    if (game) socket.emit("kart:state", game.publicState());
  });
  socket.on("kart:customize", ({ avatar, color }) =>
    kart()?.customize(socket.id, avatar, color),
  );
  socket.on("kart:settings", (patch) => kart()?.setSettings(patch ?? {}));
  socket.on("kart:ready", (ready) => kart()?.setReady(socket.id, !!ready));
  socket.on("kart:finish", (p) => kart()?.finish(socket.id, p));
  socket.on("kart:attack", (a) => {
    const room = getRoom(socket.id);
    const attack = room && getKartGame(room.code)?.attack(socket.id, a);
    if (room && attack) socket.to(room.code).emit("kart:attack", attack);
  });
  socket.on("kart:again", () => kart()?.again());
  socket.on("kart:update", (snap) => {
    const room = getRoom(socket.id);
    const peer = room && getKartGame(room.code)?.snapshot(socket.id, snap);
    if (room && peer) socket.to(room.code).volatile.emit("kart:peer", peer);
  });

  /* ----- toot raft ----- */

  const toot = () => {
    const room = getRoom(socket.id);
    return room ? getTootGame(room.code) : undefined;
  };

  socket.on("toot:request-state", () => {
    const game = toot();
    if (game) socket.emit("toot:state", game.publicState());
  });
  socket.on("toot:input", (input) => toot()?.setInput(socket.id, input));
  socket.on("toot:next", () => toot()?.next());
  socket.on("toot:again", () => toot()?.again());
  
  socket.on("toot:pick", (p) => toot()?.pick(socket.id, p ?? {}));
  socket.on("toot:ready", (ready) => toot()?.setReady(socket.id, !!ready));
  socket.on("toot:right", () => toot()?.right(socket.id));
  socket.on("toot:reset", () => toot()?.voteReset(socket.id));
  socket.on("toot:custom", (m) => toot()?.setCustom(socket.id, m));

  /* ----- cat bomber ----- */
  const bomber = () => {
    const room = getRoom(socket.id);
    return room ? getBomberGame(room.code) : undefined;
  };
  socket.on("bomber:request-state", () => {
    const g = bomber();
    if (g) socket.emit("bomber:state", g.publicState());
  });
  socket.on("bomber:settings", (p) => bomber()?.setSettings(socket.id, p ?? {}));
  socket.on("bomber:color", (c) => bomber()?.setColor(socket.id, String(c)));
  socket.on("bomber:ready", (r) => bomber()?.setReady(socket.id, !!r));
  socket.on("bomber:input", (d) => bomber()?.input(socket.id, Number(d?.dx), Number(d?.dy)));
  socket.on("bomber:bomb", () => bomber()?.placeBomb(socket.id));
  socket.on("bomber:again", () => bomber()?.again());

  /* ----- cat militia ----- */
  const militia = () => {
    const room = getRoom(socket.id);
    return room ? getMilitiaGame(room.code) : undefined;
  };
  socket.on("militia:request-state", () => {
    const g = militia();
    if (g) socket.emit("militia:state", g.publicState());
  });
  socket.on("militia:settings", (p) => militia()?.setSettings(socket.id, p ?? {}));
  socket.on("militia:color", (c) => militia()?.setColor(socket.id, String(c)));
  socket.on("militia:ready", (r) => militia()?.setReady(socket.id, !!r));
  socket.on("militia:update", (snap) => militia()?.relay(socket.id, snap));
  socket.on("militia:fire", (f) => militia()?.fire(socket.id, f));
  socket.on("militia:hit", (h) => militia()?.hit(socket.id, h));
  socket.on("militia:song", (p) => militia()?.setSong(socket.id, p ?? {}));
  socket.on("militia:bosssnap", (s) => militia()?.bossSnap(socket.id, s));
  socket.on("militia:bossev", (e) => militia()?.bossEvent(socket.id, e));
  socket.on("militia:bossdmg", (d) => militia()?.bossDamage(socket.id, Number(d)));
  socket.on("militia:hazard", () => militia()?.hazard(socket.id));
  socket.on("militia:pickup", (id) => militia()?.pickup(socket.id, Number(id)));
  socket.on("militia:again", () => militia()?.again());

  /* ----- tank duel ----- */

  const tanks = () => {
    const room = getRoom(socket.id);
    return room ? getTankGame(room.code) : undefined;
  };

  socket.on("tanks:request-state", () => {
    const game = tanks();
    if (!game) return;
    socket.emit("tanks:state", game.publicState());
    const terrain = game.terrainPayload();
    if (terrain) socket.emit("tanks:terrain", terrain);
  });
  socket.on("tanks:pick", (p) => tanks()?.pick(socket.id, p ?? {}));
  socket.on("tanks:settings", (p) => tanks()?.setSettings(socket.id, p ?? {}));
  socket.on("tanks:ready", (r) => tanks()?.setReady(socket.id, !!r));
  socket.on("tanks:buy", (id) => tanks()?.buy(socket.id, String(id)));
  socket.on("tanks:select", (id) => tanks()?.select(socket.id, String(id)));
  socket.on("tanks:move", (dir) => tanks()?.move(socket.id, Number(dir)));
  socket.on("tanks:aim", (a) => {
    const room = getRoom(socket.id);
    const peer = room && getTankGame(room.code)?.aim(socket.id, a);
    if (room && peer) socket.to(room.code).volatile.emit("tanks:aim", peer);
  });
  socket.on("tanks:fire", (f) => tanks()?.fire(socket.id, String(f?.weapon), Number(f?.angle), Number(f?.power)));
  socket.on("tanks:again", () => tanks()?.again());
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => console.log(`server on :${PORT}`));
