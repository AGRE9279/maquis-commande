/* Commun aux écrans du maquis (cuisine, serveur, gérant) : code d'entrée, son, relecture toutes les 5 s, coupure d'Internet */
document.body.insertAdjacentHTML("afterbegin", `<header><button class="men" id="ouvrir-tiroir" aria-label="Ouvrir le menu" hidden></button><h1 id="nom"></h1><span class="badge" id="compte" hidden></span></header>
<div class="bande" id="coupe" role="alert" hidden></div>
<button class="bande" id="son" hidden>Touchez ici pour activer le son</button>
<form id="entree" hidden><label for="code" id="l-code"></label><input id="code" inputmode="numeric" type="password" autocomplete="off" maxlength="12"><p id="mal" role="alert"></p><button class="gros" id="ouvrir">Ouvrir</button></form>`);
document.body.insertAdjacentHTML("beforeend", `<div id="info" role="status" hidden><span></span><button hidden>Revenir</button></div>`);

const M = new URLSearchParams(location.search).get("m") || "";
/* Genre du lieu (maquis, restaurant, deux), retenu pour afficher « Bar » ou « Cuisine » dès l'ouverture */
const garde = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { return null; } };
let G = garde("maquis-genre:" + M) || "", nomLieu = "";
const auBar = () => G === "maquis";
const coffre = role => "maquis-" + role + ":" + M;
let P, COFFRE, jeton = null, marque = "", ecart = 0, dernier = null, retour = null, minuteur, tour = 0, pret = false;
const occupees = new Set();
const lieu = c => c.mode === "livraison" ? "Livraison" : c.mode === "emporter" ? "À emporter" : "Table " + c.table;
const nomCote = c => c === "maquis" ? "Maquis" : "Restaurant";
const minutesDepuis = d => Math.max(0, Math.floor((Date.now() + ecart - new Date(d)) / 60000));
const listePlats = (c, genre) => `<ul>${c.lignes.map(l => `<li>${net(l.quantite)} × ${net(l.nom)}${genre === "deux" ? ` <small>(${nomCote(l.cote)})</small>` : ""}${l.remarque ? `<em>${net(l.remarque)}</em>` : ""}</li>`).join("")}</ul>`;

/* Son fabriqué par le téléphone : rien à télécharger. Le navigateur exige un premier appui. */
let audio = null;
function preparerSon() {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume().then(verifierSon); } catch (e) {}
  veille();
}
const verifierSon = () => { $("son").hidden = !jeton || !!P.muet || !!(audio && audio.state === "running"); };
function sonner() {
  sonner.quand = Date.now();
  if (navigator.vibrate) try { navigator.vibrate([300, 120, 300]); } catch (e) {}
  if (!audio || audio.state !== "running") return verifierSon();
  [880, 1175, 880, 1175].forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .22;
    o.type = "square"; o.frequency.value = f; g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + .2);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .21);
  });
}
/* Garde l'écran allumé quand le téléphone le permet */
let verrou = null;
async function veille() { try { if (!verrou || verrou.released) verrou = await navigator.wakeLock.request("screen"); } catch (e) {} }

function info(texte, action) {
  const b = $("info").querySelector("button"); clearTimeout(info.m);
  $("info").querySelector("span").textContent = texte; $("info").hidden = false; b.hidden = !action; retour = action || null;
  info.m = setTimeout(() => { $("info").hidden = true; retour = null; }, action ? 8000 : 6000);
}
function titrer() { $("nom").innerHTML = net(P.titre()) + (nomLieu ? "<small>" + net(nomLieu) + "</small>" : ""); }
const compter = t => { $("compte").textContent = t; $("compte").hidden = !t; };
function sortir(texte, voulu) {
  garde(COFFRE, null); const second = coffre(P.role);
  clearTimeout(minuteur); marque = ""; pret = false; P.vider(); document.body.classList.remove("pan", "tir");
  /* La connexion du gérant a expiré : on reprend celle de cet écran s'il y en a une */
  jeton = !voulu && COFFRE !== second ? garde(second) : null; COFFRE = second;
  if (jeton) return relire();
  $("ouvrir-tiroir").hidden = true; $("l-code").textContent = P.demande();
  $("entree").hidden = false; $("liste").hidden = $("coupe").hidden = $("son").hidden = true; compter(""); $("mal").textContent = auBar() ? (texte || "").replace("de la cuisine", "du bar") : texte || "";
}
/* Une action (étape, appel réglé...). Rend true si la base l'a bien enregistrée. */
async function agir(fonction, cle, donnees) {
  if (occupees.has(cle)) return false;
  occupees.add(cle); P.dessiner();
  let r = null; try { r = await appeler(fonction, Object.assign({ jeton }, donnees)); } catch (e) {}
  occupees.delete(cle); agir.reponse = r;
  if (r && !r.ok && r.erreur === "session") { sortir(r.message); return false; }
  if (!r) info("Pas d'Internet : rien n'est enregistré. Réessayez."); else if (!r.ok) info(r.message);
  if (r && r.ok) marque = "";
  return !!(r && r.ok);
}
const FAIT = { acceptee: "acceptée", preparation: "commencée", prete: "prête", servie: "servie", livree: "livrée", refusee: "refusée" };
async function changer(c, vers, annulation) {
  const de = c.statut;
  if (await agir("maquis_etape", c.id, { id: c.id, de, vers })) {
    c.statut = vers;
    const avant = (P.retours ? P.retours() : {})[vers];
    if (annulation) info("Étape annulée."); else info("Commande n° " + c.numero + " : " + FAIT[vers] + ".", avant && (() => changer(c, avant, true)));
  }
  if (jeton) { P.dessiner(); relire(); }
}

async function relire() {
  clearTimeout(minuteur);
  const mien = ++tour, j = jeton; let r = null;
  if (!j) return;
  try { r = await appeler(P.lire, { jeton: j, marque }); } catch (e) {}
  if (mien !== tour || j !== jeton) return;
  if (r && !r.ok) return sortir(r.message);
  $("coupe").hidden = !!r;
  if (!r) $("coupe").textContent = "Pas d'Internet : " + P.coupure + (dernier ? " depuis " + heure(dernier) : "") + ".";
  else {
    dernier = Date.now(); ecart = new Date(r.maintenant) - Date.now();
    if (!r.pareil) { marque = r.marque; if (G !== r.genre) garde("maquis-genre:" + M, G = r.genre); nomLieu = r.nom; $("liste").hidden = $("ouvrir-tiroir").hidden = false; pret = true; if (P.recevoir(r)) sonner(); titrer(); }
    P.dessiner();
  }
  minuteur = setTimeout(relire, 5000);
}
/* On ne redessine que si quelque chose a changé : un appui en cours n'est jamais perdu */
function afficher(page) {
  const l = $("liste"); if (page === l.page) return;
  const f = document.activeElement && document.activeElement.dataset.id;
  l.innerHTML = l.page = page;
  if (f) { const b = l.querySelector(`.gros[data-id="${f}"]`); if (b) b.focus({ preventScroll: true }); }
}

function demarrerPoste(poste) {
  P = poste; titrer(); $("l-code").textContent = P.demande();
  /* Le gérant connecté passe d'un écran à l'autre sans retaper de code */
  COFFRE = coffre("gerant"); jeton = garde(COFFRE);
  if (!jeton) { COFFRE = coffre(P.role); jeton = garde(COFFRE); }
  monterTiroir(() => nomLieu || "Menu", () => {
    const page = (n, t, r) => ({ t, ici: P.role === r, href: n + "?m=" + encodeURIComponent(M) }), bar = page("cuisine.html", auBar() ? "Bar" : "Cuisine", "cuisine"), serveur = page("serveur.html", "Serveur", "serveur");
    const fin = { t: "Fermer cet écran", fin: true, clic: () => { if (confirm("Fermer cet écran ? Il faudra retaper le code pour revenir.")) sortir("Écran fermé.", true); } };
    if (COFFRE !== coffre("gerant")) return [P.role === "cuisine" ? bar : serveur, fin];
    return [bar, serveur, ...[["caisse", "Caisse"], ["menu", auBar() ? "Boissons et prix" : "Menu et prix"], ["stock", "Stock"], ["bilan", "Bilan du jour"], ["reglages", "Réglages"]].map(([v, t]) =>
      P.aller ? { t, n: P.nombre ? P.nombre(v) : 0, ici: P.vue() === v, clic: () => P.aller(v) } : { t, href: "gerant.html?m=" + encodeURIComponent(M) + "#" + v }), fin];
  });
  addEventListener("popstate", () => document.body.classList.contains("tir") ? fermerTiroir() : fermerPanneau());
  $("info").querySelector("button").onclick = () => { const f = retour; retour = null; $("info").hidden = true; if (f) f(); };
  $("entree").onsubmit = async ev => {
    ev.preventDefault(); preparerSon(); $("mal").textContent = ""; $("ouvrir").disabled = true;
    let r = null; try { r = await appeler("maquis_entrer", { maquis: M, role: P.role, code: $("code").value.trim() }); } catch (e) {}
    $("ouvrir").disabled = false;
    if (!r || !r.ok) return $("mal").textContent = r ? r.message : "Pas d'Internet. Réessayez.";
    jeton = r.jeton; garde(COFFRE, jeton);
    $("code").value = ""; $("entree").hidden = true; verifierSon(); relire();
  };
  $("son").onclick = () => { preparerSon(); setTimeout(sonner, 150); };
  document.addEventListener("click", () => { if (jeton && (!audio || audio.state !== "running")) preparerSon(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && jeton) { veille(); relire(); } });
  /* Les minutes avancent même sans réseau ; le son revient toutes les 20 s tant que quelqu'un attend une réponse */
  setInterval(() => { if (!jeton || !pret) return; P.dessiner(); if (P.attend() && Date.now() - (sonner.quand || 0) > 19000) sonner(); }, 10000);
  if (jeton) { verifierSon(); relire(); } else $("entree").hidden = false;
}
