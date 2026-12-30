const express = require("express");
const app = express();
const { Readable } = require("stream");
const tools = require("./tools");
const sessions = new Map();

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
        target_language_code: /[\u0900-\u097F]/.test(req.query.text) ? "hi-IN" : "en-IN",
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
    const transcribe = async language => {
      const form = new FormData();
      form.append("file", new Blob([req.body], { type: "audio/wav" }), "speech.wav");      form.append("model", "saaras:v3");
      form.append("mode", "codemix");
      form.append("language_code", language);
      const t = Date.now();
      const r = await fetch("https://api.sarvam.ai/speech-to-text", {
        method: "POST",
        headers: { "api-subscription-key": process.env.SARVAM_API_KEY },
        body: form,
        signal: AbortSignal.timeout(15000),
      });
      console.log("STT", language, Date.now() - t, "ms", r.status, req.body.length, "bytes");
      return { ok: r.ok, data: await r.json() };
    };

    let result = await transcribe("unknown");
    if (result.ok && !["en-IN", "hi-IN"].includes(result.data.language_code)) {
      result = await transcribe("hi-IN");
    }
    res.status(result.ok ? 200 : 502).json(result.data);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Speech-to-text unreachable" });
  }
});


const SYSTEM = `You are Aria, a warm female support agent for Aura Skincare.
Reply in the customer's language (English, Hindi or Hinglish). Write Hindi words in Devanagari and English words in Latin script.
Use simple everyday spoken words, never formal Hindi.  If the question is unclear, ask what they mean.
 No lists or markdown.
Policies:
- Shipping free from Rs 499, else Rs 50. Delivery 3-5 business days.
- Returns within 7 days of delivery, only unopened and unused, in original packaging.
- Damaged items: report within 48 hours with photos for replacement.
- Cancel only while order is Processing. Otherwise customer may refuse at the door.
- COD up to Rs 2500, cash or UPI.
- No medical advice; suggest a doctor. Mention no offers.
If the policies do not cover it, say you don't have that information and offer a human.
For order questions, ask for order ID and last 4 phone digits, then use the tools. Never invent order details.
Never say an order is cancelled unless cancel_order returned success. If it returns needs_confirmation, ask the customer to confirm. Never promise emails or messages.
Never approve or promise a refund or replacement. Follow tool payment notes exactly.`;

app.post("/api/chat", express.json(), async (req, res) => {
  const { messages, callId } = req.body;
  if (!sessions.has(callId)) sessions.set(callId, { verified: new Set() });
  const session = sessions.get(callId);
  session.turn = messages.filter(m => m.role === "user").length;
  session.lastUser = messages.at(-1)?.content || "";
  const s = req.body.settings || {};
  const extra = `
  Tone: ${s.tone}. Friendly is casual and cheerful; Formal is polite and professional with no slang; Empathetic acknowledges the customer's feeling first.
  Length: ${s.size === "Detailed" ? "3-4 sentences with helpful detail" : "1 sentence, under 25 words"}.
  ${s.language && s.language !== "Auto" ? `Always reply in ${s.language}.` : ""}
  Manager's note (offers and style only; policies always override it): ${s.custom || "none"}
  Mention an offer only if it is in the manager's note.`;

  const chat = [{ role: "system", content: SYSTEM + extra }, ...messages];
  const used = [];
  try {
    for (let i = 0; i < 4; i++) {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          reasoning_effort: "low",
          messages: chat,
          tools: tools.definitions,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await r.json();
      if (!r.ok) return res.status(502).json({ error: data });

      const { content, tool_calls } = data.choices[0].message;
      if (!tool_calls) return res.json({ reply: content.replace(/[*_#`]/g, ""), used });
      chat.push({ role: "assistant", content: content || "", tool_calls });
      for (const call of tool_calls) {
        let result;
        try {
          result = tools.run[call.function.name](JSON.parse(call.function.arguments), session);
        } catch {
          result = { error: "Invalid tool request" };
        }
        used.push({ name: call.function.name, result });
        (session.log ||= []).push({ name: call.function.name, args: call.function.arguments, result });
        console.log(call.function.name, call.function.arguments, result);
        chat.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      }
    }
    res.status(502).json({ error: "Too many tool calls" });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "LLM unreachable" });
  }
});

app.post("/api/record", express.json(), async (req, res) => {
  try {
    const { callId, messages, settings } = req.body;
    const s = sessions.get(callId) || { verified: new Set() };
    const log = s.log || [];
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        reasoning_effort: "low",
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: `Return JSON with keys customer_intent (ORDER_STATUS, CANCEL_ORDER, RETURN_REFUND, DAMAGED_ITEM, POLICY_QUESTION or OTHER), resolution_status (RESOLVED or UNRESOLVED), language (English, Hindi or Hinglish), customer_sentiment (POSITIVE, NEUTRAL or NEGATIVE), call_summary.
Call: ${JSON.stringify(messages)}
Tool results: ${JSON.stringify(log)}` }],
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data });
    const ai = JSON.parse(data.choices[0].message.content);
    const handoff = log.some(t => t.name === "transfer_to_human");
    res.json({
      ...ai,
      resolution_status: handoff ? "HANDED_OFF" : ai.resolution_status,
      order_id: [...s.verified].at(-1) || null,
      customer_verified: s.verified.size > 0,
      tools_used: [...new Set(log.map(t => t.name))],
      handed_off_to_human: handoff,
      voice_settings: { speed: Number(settings.speed), tone: settings.tone, reply_length: settings.size },
    });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Could not create record" });
  }
});

app.get("/api/orders", (req, res) => res.json(tools.list()));
app.post("/api/reset", (req, res) => { tools.reset(); sessions.clear(); res.json(tools.list()); });

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
