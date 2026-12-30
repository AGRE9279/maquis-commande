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
  const f = p.photo && !(p.sur_place && p.photo === "img/plat.svg") ? p.photo : p.sur_place ? "img/boisson.svg" : "img/plat.svg";
  if (f === "img/boisson.svg") return `src="${bouteille(p.nom)}"`;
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

/* Dessin de bouteille coloré d'après le nom, quand il n'y a pas de vraie photo */
function bouteille(nom) {
  const n = String(nom).toLowerCase(), regle = [[/bleu/, "#2f6fc4", "#ffffff"], [/black|noir/, "#33241d", "#e9b949"], [/vin|valpierre/, "#5c1430", "#f3e6d8"], [/desp/, "#d9a514", "#b3261e"], [/nergie|energy/, "#c8102e", "#ffd21f"], [/sucrerie|jus/, "#e2592a", "#ffffff"], [/\beau\b/, "#8fc7ea", "#ffffff"]].find(r => r[0].test(n)) || [0, "#7a4a16", "#f6e3b0"];
  const petit = /petit/.test(n) ? 'transform="translate(6 22) scale(.7)"' : "";
  return "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 0 100 100"><g ' + petit + '><path d="M15 6h10v24q8 7 8 18v43q0 5-5 5H12q-5 0-5-5V48q0-11 8-18z" fill="' + regle[1] + '"/><path d="M7 56h26v22H7z" fill="' + regle[2] + '"/><rect x="13" y="2" width="14" height="8" rx="2" fill="#c9a227"/></g></svg>');
}

/* Menu qui s'ouvre à gauche. liste() rend [{ t: texte, n: petit nombre, ici, href ou clic, fin }] */
let fermerPanneau = () => {};
function monterTiroir(titre, liste) {
  document.body.insertAdjacentHTML("beforeend", '<nav id="tiroir" aria-label="Menu"><div class="ptete"><h2></h2><button class="x" aria-label="Fermer le menu">×</button></div><div id="liens"></div></nav><div id="voile"></div>');
  const t = $("tiroir");
  $("ouvrir-tiroir").onclick = () => {
    t.querySelector("h2").textContent = titre(); $("liens").innerHTML = "";
    liste().forEach(l => {
      const e = document.createElement(l.href ? "a" : "button"); e.className = "lien" + (l.ici ? " ici" : "") + (l.fin ? " fin" : ""); e.append(l.t);
      if (l.n) { const s = document.createElement("small"); s.textContent = l.n; e.append(s); }
      if (l.href) e.href = l.href; else e.onclick = ev => { ev.stopPropagation(); fermerTiroir(); l.clic(); };
      $("liens").append(e);
    });
    document.body.classList.add("tir"); history.pushState(Object.assign({}, history.state, { tiroir: 1 }), ""); t.querySelector(".x").focus();
  };
  t.querySelector(".x").onclick = fermerTiroir;
  $("voile").onclick = () => document.body.classList.contains("tir") ? fermerTiroir() : fermerPanneau();
  document.addEventListener("keydown", e => { if (e.key === "Escape") $("voile").onclick(); });
}
const fermerTiroir = () => document.body.classList.remove("tir");
addEventListener("pageshow", e => { if (e.persisted) fermerTiroir(); });
