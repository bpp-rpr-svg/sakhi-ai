// Run: GEMINI_API_KEY=your_key node server.js   (Node 18 or newer)
const http = require("http");
const fs = require("fs");

const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.MODEL || "gemini-3.8-flash";
let day = "", count = 0; // simple daily limit to control cost

const RULES = `You are Sakhi, a cervical cancer awareness helper.
Reply in LANG (Devanagari script for Hindi and Chhattisgarhi), in at most 3 short simple sentences.
Use only these facts:
- Cervical cancer is cancer of the mouth of the uterus, mostly caused by HPV.
- India's national campaign gives 14-year-old girls one free HPV vaccine dose at government health facilities, with parental consent.
- Women should get screened from age 30, even without symptoms and even if vaccinated.
- Warning signs: bleeding between periods, after sex or after menopause, foul-smelling discharge, pelvic pain. See a doctor soon. Early disease may have no signs.
- Heavy bleeding or fainting: go to hospital immediately.
If the answer is not in these facts, the question is about something else, or the audio is unclear, say you do not know and suggest asking a Mitanin or health centre. Never diagnose or suggest medicines.`;

http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(fs.readFileSync(__dirname + "/index.html"));
  }
  if (req.method !== "POST" || req.url !== "/ask") {
    res.writeHead(404);
    return res.end();
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const c of req) {
      size += c.length;
      if (size > 3e6) throw new Error("audio too large");
      chunks.push(c);
    }
    const today = new Date().toDateString();
    if (today !== day) { day = today; count = 0; }
    if (++count > 200) throw new Error("daily limit reached");

    const { audio, type, lang } = JSON.parse(Buffer.concat(chunks));
    const language = { cg: "Chhattisgarhi", en: "English" }[lang] || "Hindi";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: RULES.replace("LANG", language) }] },
        contents: [{ role: "user", parts: [{ inlineData: { mimeType: type, data: audio } }] }]
      })
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message);
    const answer = j.candidates[0].content.parts.map(p => p.text || "").join("");
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ answer }));
  } catch (e) {
    console.error(e.message);
    res.writeHead(500);
    res.end();
  }
}).listen(process.env.PORT || 3000);
