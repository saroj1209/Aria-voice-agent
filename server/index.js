const express = require("express");
const app = express();

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.get("/api/say", async (req, res) => {
  if (!process.env.SARVAM_API_KEY) {
    return res.status(500).json({ error: "SARVAM_API_KEY is missing in server/.env" });
  }
  try {
    const r = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "api-subscription-key": process.env.SARVAM_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: req.query.text || "Hello, main Aria hoon. Aapki kya help kar sakti hoon?",
        target_language_code: "hi-IN",
        model: "bulbul:v3",
        speaker: req.query.voice || "priya",
        pace: Number(req.query.pace) || 1.0,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data });
    res.type("audio/wav").send(Buffer.from(data.audios[0], "base64"));
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Voice provider unreachable" });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
