const express = require("express");
const app = express();
const { Readable } = require("stream");

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.get("/api/say", async (req, res) => {
  if (!process.env.SARVAM_API_KEY) {
    return res.status(500).json({ error: "SARVAM_API_KEY is missing in server/.env" });
  }
  try {
    const r = await fetch("https://api.sarvam.ai/text-to-speech/stream", {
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
        output_audio_codec: "mp3",
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return res.status(502).json({ error: await r.text() });
    res.type("audio/mpeg");
    Readable.fromWeb(r.body).on("error", () => res.end()).pipe(res);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Voice provider unreachable" });
  }
});

app.use(express.static("public"));

app.post("/api/transcribe", express.raw({ type: "audio/*", limit: "5mb" }), async (req, res) => {
  try {
    const form = new FormData();
    form.append("file", new Blob([req.body], { type: "audio/webm" }), "speech.webm");
    form.append("model", "saaras:v3");
    form.append("mode", "codemix");
    form.append("language_code", "hi-IN");  
    const r = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": process.env.SARVAM_API_KEY },
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    const data = await r.json();
    res.status(r.ok ? 200 : 502).json(data);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Speech-to-text unreachable" });
  }
});

const SYSTEM = `You are Aria, a warm female support agent for Aura Skincare.
Reply in the customer's language (English, Hindi or Hinglish). Write Hindi words in Devanagari and English words in Latin script.
Use simple everyday spoken words, never formal Hindi. Answer only what was asked, in under 25 words. If the question is unclear, ask what they mean.
Keep replies to 1-2 short spoken sentences. No lists or markdown.
Policies:
- Shipping free from Rs 499, else Rs 50. Delivery 3-5 business days.
- Returns within 7 days of delivery, only unopened and unused, in original packaging.
- Damaged items: report within 48 hours with photos for replacement.
- Cancel only while order is Processing. Otherwise customer may refuse at the door.
- COD up to Rs 2500, cash or UPI.
- No medical advice; suggest a doctor. Mention no offers.
If the policies do not cover it, say you don't have that information and offer a human.
You cannot look up or cancel orders yet; never invent order details.`;

app.post("/api/chat", express.json(), async (req, res) => {
  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        reasoning_effort: "low",
        messages: [{ role: "system", content: SYSTEM }, ...req.body.messages],
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data });
    res.json({ reply: data.choices[0].message.content });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "LLM unreachable" });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
