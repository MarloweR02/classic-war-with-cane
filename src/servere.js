import express from "express";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const app = express();
app.use(express.json());

const FILE = "signups.json";
const MAX = 50;
const players = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : [];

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

app.get("/api/players", (req, res) => res.json(players));

app.post("/api/verify", async (req, res) => {
  const { player, status, error } = await findPlayer(req.body?.tag);
  if (error) return res.status(status).json({ error });
  res.json(player);
});

app.post("/api/join", async (req, res) => {
  const { player, status, error } = await findPlayer(req.body?.tag);
  if (error) return res.status(status).json({ error });
  if (players.some((p) => p.tag === player.tag)) {
    return res.status(409).json({ error: "Already on the list" });
  }
  if (players.length >= MAX)
    return res.status(409).json({ error: "War is full" });
  players.push(player);
  writeFileSync(FILE, JSON.stringify(players, null, 2));
  res.status(201).json(player);
});

app.listen(3001, () => console.log("API on http://localhost:3001"));
