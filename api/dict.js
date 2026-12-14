// a word's meanings from dict.com (Lingea's Finnish-English dictionary, used with the owner's permission), as plain JSON:
// { lang: "fi" | "en", entries: [{ head, pron, forms, blocks: [{ pos, senses: [{ t, n }], phr: [{ a, b }] }] }] }
// one address serves both directions; a Finnish entry is the one with a pronunciation ("talo [talo]", "house" has none).
// An inflected or ä-less form comes back as its basic word ("omenoihin" -> omena, "aanella" -> ääni).
const BASE = "https://dict.com/finnish-english/";

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const text = h => h.replace(/<[^>]+>/g, "").replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m)
  .replace(/\s+/g, " ").replace(/\s+([,.;:!?)])/g, "$1").replace(/\(\s+/g, "(").trim();
const tip = h => (h.match(/class="ex-tooltip">([^<]*)/) || [])[1] || "";

// a translation "(sprint etc.) juosta" / "ill, sick (diseased)": the whole line, the notes in brackets that tell the senses
// apart, and the words themselves, without "jnk halki" or "sth" (what goes with them)
function sense(h) {
  h += "</span>".repeat(Math.max(0, (h.match(/<span/g) || []).length - (h.match(/<\/span>/g) || []).length));   // cut at its last </span>
  const n = [...h.matchAll(/<span class='lex_ful_[cd]'>([\s\S]*?)<\/span>/g)].map(m => text(m[1]).replace(/^\(|\)$/g, "")).filter(Boolean);
  const w = text(h.replace(/<span class='lex_ful_[cdvw]'>[\s\S]*?<\/span>/g, "")).split(/\s*[,;]\s*/).filter(Boolean);
  return { t: text(h), n: n.join("; "), w: [...new Set(w)] };
}
const pairs = (h, cls) => [...h.matchAll(new RegExp(`<div class='lex_ful_${cls}'>([\\s\\S]*?)</div>`, "g"))].map(m => {
  const a = m[1].match(new RegExp(`<span class='lex_ful_${cls}s[^']*'>([\\s\\S]*?)</span> <span class='lex_ful_${cls}t`));
  const b = m[1].match(new RegExp(`<span class='lex_ful_${cls}t[^']*'>([\\s\\S]*)</span>\\s*$`));
  return a && b ? { a: text(a[1]), b: text(b[1]) } : null;
}).filter(Boolean);

export function parse(html) {
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/); if (!m) return null;
  const d = JSON.parse(m[1]), v = i => typeof i === "number" ? d[i] : i;
  const e = d.find(x => x && typeof x === "object" && !Array.isArray(x) && "head" in x && "content" in x); if (!e) return null;
  const head = v(e.head) || "", rest = v(e.rest) || "", content = v(e.content) || "";
  const pron = (head.match(/lex_ful_pron'>\s*\[([^\]]*)\]/) || [])[1];
  const out = { head: text((head.match(/lex_ful_entr[^>]*>([\s\S]*?)<\/span>/) || [])[1] || "").replace(/\d+$/, ""),
    pron: pron ? text(pron) : "", forms: text((rest.match(/<span class='lex_ful_form'>([\s\S]*)<\/span>/) || [])[1] || ""), blocks: [] };
  let b = { pos: tip(rest), senses: [], phr: [] }; out.blocks.push(b);
  for (const [, g, s] of content.matchAll(/<group>([\s\S]*?)<\/group>|<sense>([\s\S]*?)<\/sense>/g)) {
    if (g != null) { b = { pos: tip(g), senses: [], phr: [] }; out.blocks.push(b); continue; }
    const tr = s.match(/<span class='lex_ful_tran[^']*'>([\s\S]*?)<\/span><\/span>/);
    if (tr) b.senses.push(sense(tr[1]));
    b.phr.push(...pairs(s, "coll2"), ...pairs(s, "samp2"), ...pairs(s, "idis2"));
  }
  out.blocks = out.blocks.filter(x => x.senses.length || x.phr.length);
  // the other words written the same ("kuusi" 1 six, 2 spruce) are listed beside it, each at word_N
  const same = [...html.matchAll(/<li><a href="[^"]*"[^>]*>([^<]*)<sup>(\d+)<\/sup><\/a><\/li>/g)].filter(x => x[1] === out.head).map(x => +x[2]);
  return { entry: out, lang: pron ? "fi" : "en", more: [...new Set(same)].filter(n => n > 1) };
}

async function page(w) {
  const r = await fetch(BASE + encodeURIComponent(w), { headers: { "User-Agent": "Mozilla/5.0 (Suomea picture dictionary)" } });
  return r.ok || r.status === 403 ? r.text() : "";
}

// dict.com's Cloudflare turns away Vercel's servers ("Just a moment..."), so the site mostly reads the copy made
// from a home connection by dcfetch.mjs (dc.json); this answers on the local server, and on Vercel if it is ever let in
export async function lookup(q) {
  const t = await page(q); if (/<title>Just a moment/.test(t)) throw new Error("blocked");
  const first = parse(t);
  const body = { lang: first ? first.lang : "", entries: first ? [first.entry] : [] };
  if (first) for (const n of first.more.slice(0, 3)) { const x = parse(await page(`${first.entry.head}_${n}`)); if (x) body.entries.push(x.entry); }
  return body;
}

export default async function handler(req, res) {
  const q = String(req.query.q || "").trim().slice(0, 60);
  if (!q) return res.status(400).end();
  try {
    const body = await lookup(q);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=2592000");
    res.send(JSON.stringify(body));
  } catch (e) { res.status(502).end(); }
}
