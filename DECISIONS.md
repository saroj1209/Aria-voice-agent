# Decisions

## Who uses this
The customer, who wants Quick service related to their Queries related to their orders. The Aura support manager, who changes how Aria speaks and checks what happened on each call.

## Three choices
**1. Own pipeline (Sarvam + Groq)**
Rejected: ready made voice platform and realtime model
Why: i wanted control over each step,so I included speed side for that.
Trade-off: we have to handle delay and interruptiion ourself

**2. Policy rules in code (tools.js)**
Rejected: writing ruless only in prompt for LLM.
Why:ai can make mistakes and can hallucinate so code check for mistake,verifications and order status

**3. Browser voice detection (VAD)**
Rejected:  a push-to-talk button.
Why:it feels like a real call
Trade-off: background noise can trigger it and silence can add delays

## One thing the AI got wrong
What happened: In an order with payment mod COD,Aria replied with"your refund will be processed soon" 
How I caught it: while testing a COD cancellation, I read Aria's reply.
How I fixed it:the cancel tool now says COD has no refund, and the prompt says never promise a refund.

## What breaks first with 50 calls at once
First: the daily limit of 100 requests ran out, so I added a fallback model (gpt-oss-20b).
Then: Orders aur sessions reset hote hain, history nahi, wo browser mein hai.
What I would change: paid tiers and database