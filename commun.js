/* Réglages partagés par tous les écrans. La clé ci-dessous est publique : elle ne donne accès qu'aux fonctions prévues. */
const BASE = "https://qqpmfmozykavxmphlxmh.supabase.co";
const CLE_PUBLIQUE = "sb_publishable_U_cIMYL0ypAYta3M1-6VdQ_flCzAPCw";

/* Appelle la base. Rend la réponse, ou lève une erreur si Internet ou la base ne répond pas. */
async function appeler(fonction, p) {
  const stop = new AbortController();
  const minuterie = setTimeout(() => stop.abort(), 15000);
  try {
    const r = await fetch(BASE + "/rest/v1/rpc/" + fonction, {
      method: "POST", signal: stop.signal,
      headers: { "Content-Type": "application/json", apikey: CLE_PUBLIQUE },
      body: JSON.stringify({ p })
    });
    if (!r.ok) throw new Error("base " + r.status);
    return await r.json();
  } finally { clearTimeout(minuterie); }
}
const $ = id => document.getElementById(id);
const fcfa = n => String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "\u00a0F";
const net = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const heure = d => new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
function identifiant() {
  const o = crypto.getRandomValues(new Uint8Array(16));
  o[6] = o[6] & 15 | 64; o[8] = o[8] & 63 | 128;
  const h = Array.from(o, x => x.toString(16).padStart(2, "0")).join("");
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join("-");
}

/* Photos prises par le gérant : rangées dans la base, téléchargées une seule fois par téléphone */
const photos = {};
function imagePlat(p) {
  const f = p.photo || "img/plat.svg";
  if (!f.startsWith("base:")) return `src="${net(f)}"`;
  let d = photos[f]; if (!d) try { d = localStorage.getItem("photo-" + f); } catch (e) {}
  if (d && d !== "attente") { photos[f] = d; return `src="${net(d)}"`; }
  if (!d) {
    photos[f] = "attente";
    appeler("maquis_photo", { id: f.slice(5) }).then(r => {
      if (!r.ok) return;
      photos[f] = r.photo; try { localStorage.setItem("photo-" + f, r.photo); } catch (e) {}
      document.querySelectorAll(`img[data-photo="${f}"]`).forEach(i => { i.src = r.photo; });
    }).catch(() => { delete photos[f]; });
  }
  return `src="img/plat.svg" data-photo="${net(f)}"`;
}
/* Oublie les anciennes photos pour ne pas remplir le téléphone */
function rangerPhotos(plats) {
  try { const ici = new Set(plats.map(p => "photo-" + p.photo)); Object.keys(localStorage).forEach(k => { if (k.startsWith("photo-base:") && !ici.has(k)) localStorage.removeItem(k); }); } catch (e) {}
}
