# Aria: voice support agent for Aura Skincare
Live: https://aria-smart-voice-agent.onrender.com/ (free plan: first load may take about a minute)

## Setup (Node 20.6+)
    cd server
    npm install
    cp .env.example .env   # add SARVAM_API_KEY and GROQ_API_KEY
    npm start              # http://localhost:3001

## Architecture
```mermaid
flowchart LR
  Mic --> VAD[Browser VAD] --> STT[Sarvam STT] --> LLM[Groq gpt-oss]
  LLM <--> Tools[tools.js]
  LLM --> TTS[Sarvam Bulbul v3] --> Speaker
```

## Extra feature: manager dashboard
It helps the Aura support manager see call volume, share resolved, top reasons and calls needing follow-up. I chose it so follow-ups are not missed.

## Limitations
- Free Groq quota is small; the app falls back to gpt-oss-20b when the main model is rate limited.
- Response time can exceed the 2 s target.
- Speech-to-text can mishear order numbers; phone digits and confirmation guard against this.
- Orders are in server memory and reset on restart.
- History and settings are stored per browser.
- No login or rate limit on the API.
- The yes/no check before cancelling uses a word list.