import express from "express";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const app = express();
app.use(express.json());

const FILE = "signups.json";
const MAX = 50;
const players = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : [];

app.get("/api/players", (req, res) => res.json(players));

app.post("/api/join", async (req, res) => {
  const tag =
    "#" +
    String(req.body?.tag ?? "")
      .trim()
      .toUpperCase()
      .replace(/^#/, "");
  if (!/^#[0289PYLQGRJCUV]{3,12}$/.test(tag)) {
    return res.status(400).json({ error: "Invalid player tag" });
  }

  const r = await fetch(
    `https://api.clashofclans.com/v1/players/${encodeURIComponent(tag)}`,
    { headers: { Authorization: `Bearer ${process.env.COC_TOKEN}` } },
  );
  if (r.status === 404)
    return res.status(404).json({ error: "Player not found" });
  if (!r.ok)
    return res.status(502).json({ error: `Clash API error (${r.status})` });

  if (players.some((p) => p.tag === tag)) {
    return res.status(409).json({ error: "You already joined" });
  }
  if (players.length >= MAX)
    return res.status(409).json({ error: "War is full" });

  const data = await r.json();
  const player = { tag, name: data.name, townHall: data.townHallLevel };
  players.push(player);
  writeFileSync(FILE, JSON.stringify(players, null, 2));
  res.status(201).json(player);
});

app.listen(3001, () => console.log("API on http://localhost:3001"));
