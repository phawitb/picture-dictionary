// a spoken word for the dictionary (a word the book has no recording of): Google's voice as an mp3, so iPad and iPhone
// play it as ordinary sound instead of the browser's speech, which Safari often keeps silent
export default async function handler(req, res) {
  const q = String(req.query.q || "").slice(0, 120), tl = req.query.tl === "en" ? "en" : "fi", slow = req.query.slow ? "&ttsspeed=0.3" : "";
  if (!q.trim()) return res.status(400).end();
  const r = await fetch(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${encodeURIComponent(q)}${slow}`,
    { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!r.ok) return res.status(502).end();
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.send(Buffer.from(await r.arrayBuffer()));
}
