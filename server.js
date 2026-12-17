/* global process */
import express from "express";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const app = express();
app.use(express.json());

const MAX = 50;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const load = (file, fallback) =>
  existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
const save = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2));

let players = load("signups.json", []).map((p) => ({
  ...p,
  joinedAt: p.joinedAt ?? Date.now(),
}));
let settings = load("settings.json", { minTownHall: 1 });

const active = () => players.filter((p) => Date.now() - p.joinedAt < WEEK);
const sorry = () =>
  `Sorry, this war is for Town Hall ${settings.minTownHall} and above.`;

async function findPlayer(input) {
  const tag =
    "#" +
    String(input ?? "")
      .trim()
      .toUpperCase()
      .replace(/^#/, "");
  if (!/^#[0289PYLQGRJCUV]{3,12}$/.test(tag)) {
    return { status: 400, error: "Invalid player tag" };
  }
  try {
    const r = await fetch(
      `https://api.clashofclans.com/v1/players/${encodeURIComponent(tag)}`,
      { headers: { Authorization: `Bearer ${process.env.COC_TOKEN}` } },
    );
    if (r.status === 404) return { status: 404, error: "Player not found" };
    if (!r.ok) return { status: 502, error: `Clash API error (${r.status})` };
    const d = await r.json();
    return {
      player: {
        tag,
        name: d.name,
        level: d.expLevel,
        townHall: d.townHallLevel,
      },
    };
  } catch {
    return { status: 502, error: "Could not reach the Clash API" };
  }
}

app.get("/api/players", (req, res) => res.json(active()));
app.get("/api/settings", (req, res) => res.json(settings));

app.post("/api/settings", (req, res) => {
  const { password, minTownHall } = req.body ?? {};
  if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Wrong password" });
  }
  const level = Number(minTownHall);
  if (!Number.isInteger(level) || level < 1 || level > 30) {
    return res.status(400).json({ error: "Invalid Town Hall level" });
  }
  settings = { minTownHall: level };
  save("settings.json", settings);
  res.json(settings);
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
  if (players.length >= MAX)
    return res.status(409).json({ error: "War is full" });
  const entry = { ...player, joinedAt: Date.now() };
  players.push(entry);
  save("signups.json", players);
  res.status(201).json(entry);
});

app.use(express.static("dist"));
app.listen(3001, () => console.log("API on http://localhost:3001"));
