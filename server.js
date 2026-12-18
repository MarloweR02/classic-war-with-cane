/* global process */
import express from "express";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const app = express();
app.use(express.json());

app.use((req, res, next) => {
  console.log(new Date().toISOString(), req.method, req.url);
  next();
});

const LIMIT = 50;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const load = (file, fallback) =>
  existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
const save = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2));

let players = load("signups.json", []).map((p) => ({
  ...p,
  joinedAt: p.joinedAt ?? Date.now(),
}));
let settings = {
  minTownHall: 1,
  maxPlayers: LIMIT,
  ...load("settings.json", {}),
};

// Banned tags, kept in bans.json
let bans = load("bans.json", []);

// Everyone who signed up in the last 7 days. Entries marked `cleared` were taken
// off the roster by a roster reset, but still count against the weekly limit.
const active = () => players.filter((p) => Date.now() - p.joinedAt < WEEK);
const roster = () => active().filter((p) => !p.cleared);
const savePlayers = () => save("signups.json", players);
const saveBans = () => save("bans.json", bans);
const isBanned = (tag) => bans.some((b) => b.tag === tag);
const sorry = () =>
  `Sorry, this war is for Town Hall ${settings.minTownHall} and above.`;

const normalizeTag = (input) =>
  "#" +
  String(input ?? "")
    .trim()
    .toUpperCase()
    .replace(/^#/, "");
const validTag = (tag) => /^#[0289PYLQGRJCUV]{3,12}$/.test(tag);

async function findPlayer(input) {
  const tag = normalizeTag(input);
  if (!validTag(tag)) {
    return { status: 400, error: "Invalid player tag" };
  }
  if (isBanned(tag)) {
    return {
      status: 403,
      error: "This account is not allowed to join this war.",
    };
  }
  try {
    const r = await fetch(
      `https://api.clashofclans.com/v1/players/${encodeURIComponent(tag)}`,
      { headers: { Authorization: `Bearer ${process.env.COC_TOKEN}` } },
    );
    if (r.status === 404) return { status: 404, error: "Player not found" };
    if (!r.ok) {
      console.log("Clash API status:", r.status, await r.text());
      return { status: 502, error: `Clash API error (${r.status})` };
    }
    const d = await r.json();
    return {
      player: {
        tag,
        name: d.name,
        level: d.expLevel,
        townHall: d.townHallLevel,
      },
    };
  } catch (e) {
    console.log("Clash fetch failed:", e);
    return { status: 502, error: "Could not reach the Clash API" };
  }
}

app.get("/api/players", (req, res) => res.json(roster()));
app.get("/api/settings", (req, res) => res.json(settings));

app.use("/api/admin", (req, res, next) => {
  const password = process.env.ADMIN_PASSWORD;
  if (!password || req.body?.password !== password) {
    return res.status(401).json({ error: "Wrong password" });
  }
  next();
});

app.post("/api/admin/login", (req, res) => res.json(settings));

app.post("/api/admin/settings", (req, res) => {
  const minTownHall = Number(req.body.minTownHall);
  const maxPlayers = Number(req.body.maxPlayers);
  const inRange = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
  if (!inRange(minTownHall, 30)) {
    return res.status(400).json({ error: "Invalid Town Hall level" });
  }
  if (!inRange(maxPlayers, LIMIT)) {
    return res.status(400).json({ error: `Max players must be 1 to ${LIMIT}` });
  }
  settings = { minTownHall, maxPlayers };
  save("settings.json", settings);
  res.json(settings);
});

// Full reset for the whole week: clears the roster and the weekly limit,
// so everyone can join again.
app.post("/api/admin/reset", (req, res) => {
  players = [];
  savePlayers();
  res.json(players);
});

// Roster reset: empties the roster for a new war, but players who already
// joined this week still can't sign up again until the week is over.
app.post("/api/admin/reset-roster", (req, res) => {
  players = active().map((p) => ({ ...p, cleared: true }));
  savePlayers();
  res.json(roster());
});

// Removes one player from the roster. They can sign up again unless banned.
app.post("/api/admin/remove", (req, res) => {
  const tag = normalizeTag(req.body.tag);
  if (!roster().some((p) => p.tag === tag)) {
    return res.status(404).json({ error: "That player is not on the roster" });
  }
  players = players.filter((p) => p.tag !== tag);
  savePlayers();
  res.json({ players: roster(), bans });
});

app.post("/api/admin/bans", (req, res) => res.json(bans));

// Bans a tag, and takes it off the roster if it is there.
app.post("/api/admin/ban", (req, res) => {
  const tag = normalizeTag(req.body.tag);
  if (!validTag(tag)) {
    return res.status(400).json({ error: "Invalid player tag" });
  }
  if (!isBanned(tag)) {
    bans.push({
      tag,
      name: players.find((p) => p.tag === tag)?.name ?? "",
      note: String(req.body.note ?? "")
        .trim()
        .slice(0, 100),
      bannedAt: Date.now(),
    });
    saveBans();
  }
  players = players.filter((p) => p.tag !== tag);
  savePlayers();
  res.json({ players: roster(), bans });
});

app.post("/api/admin/unban", (req, res) => {
  const tag = normalizeTag(req.body.tag);
  if (!isBanned(tag)) {
    return res.status(404).json({ error: "That tag is not banned" });
  }
  bans = bans.filter((b) => b.tag !== tag);
  saveBans();
  res.json({ players: roster(), bans });
});

app.post("/api/verify", async (req, res) => {
  const { player, status, error } = await findPlayer(req.body?.tag);
  if (error) return res.status(status).json({ error });
  res.json(player);
});

app.post("/api/join", async (req, res) => {
  const { player, status, error } = await findPlayer(req.body?.tag);
  if (error) return res.status(status).json({ error });
  if (player.townHall < settings.minTownHall) {
    return res.status(403).json({ error: sorry() });
  }
  players = active();
  if (players.some((p) => p.tag === player.tag)) {
    return res
      .status(409)
      .json({ error: "This account already joined this week" });
  }
  if (roster().length >= settings.maxPlayers)
    return res.status(409).json({ error: "War is full" });
  const entry = { ...player, joinedAt: Date.now() };
  players.push(entry);
  savePlayers();
  res.status(201).json(entry);
});

app.use(express.static("dist"));
app.listen(3001, () => console.log("API on http://localhost:3001"));
