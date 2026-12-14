export default async function handler(req, res) {
  const r = await fetch("https://dict.com/finnish-english/sairas", { headers: { "User-Agent": "Mozilla/5.0 (Suomea picture dictionary)" } });
  const t = await r.text();
  res.send(JSON.stringify({ s: r.status, url: r.url, len: t.length, nuxt: t.includes("__NUXT_DATA__"), head: t.includes("lex_ful_entr"), start: t.slice(0, 300) }));
}
