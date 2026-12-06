import { CENTER, GATEWAY, SITES } from "./sites.js";
import { t, tf, getLang, applyLang, toggleLang } from "./i18n.js";
import { auth, db } from "./firebase.js";
import { signInWithEmailAndPassword, signOut, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { ref, onValue, set, query, orderByChild, limitToLast }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// Délais au-delà desquels on considère qu'un appareil ne répond plus
const GATEWAY_TIMEOUT = 2 * 60 * 1000;   // la passerelle envoie un signal de vie chaque minute
const NODE_TIMEOUT    = 30 * 60 * 1000;  // un capteur envoie son état toutes les 15 min

// Couleurs des capteurs sur la carte : [bord, intérieur]
const COLORS = {
  none:      ["#5f5e5a", "#b4b2a9"],
  ok:        ["#3b6d11", "#97c459"],
  suspicion: ["#854f0b", "#ef9f27"],
  fire:      ["#a32d2d", "#e24b4a"],
  offline:   ["#5f5e5a", "#d3d1c7"],
};

// Données reçues de Firebase
let nodesData = {};
let gatewayData = null;
let alertsData = {};
let timeOffset = 0;                      // écart entre l'horloge du PC et celle de Firebase
const now = () => Date.now() + timeOffset;

// 1. La carte (OpenStreetMap)
const map = L.map("map");
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 18,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);

// 2. Protection civile et passerelle (carrés)
const square = (cls, label) => L.divIcon({
  className: "", html: `<div class="pin ${cls}">${label}</div>`, iconSize: [26, 26], iconAnchor: [13, 13],
});
const centerMarker  = L.marker([CENTER.lat, CENTER.lon],   { icon: square("pin-center", "PC") }).addTo(map).bindTooltip("");
const gatewayMarker = L.marker([GATEWAY.lat, GATEWAY.lon], { icon: square("pin-gateway", "G") }).addTo(map).bindTooltip("");
let gatewayIconUp = true;

// 3. Les capteurs (ronds)
const nodeMarkers = {};
for (const [id, site] of Object.entries(SITES)) {
  nodeMarkers[id] = L.circleMarker([site.lat, site.lon], {
    radius: 10, weight: 2, color: COLORS.none[0], fillColor: COLORS.none[1], fillOpacity: 0.9,
  }).addTo(map).bindTooltip("");
}

// 4. Cadrer la carte sur tous les points
const points = [[CENTER.lat, CENTER.lon], [GATEWAY.lat, GATEWAY.lon],
                ...Object.values(SITES).map(s => [s.lat, s.lon])];
const fitAll = () => map.fitBounds(L.latLngBounds(points).pad(0.25));
fitAll();

// "il y a 3 min" / "منذ 3 دقيقة"
function ago(ms) {
  const min = Math.floor((now() - ms) / 60000);
  if (min < 1) return t("justNow");
  if (min < 60) return tf("minAgo", { n: min });
  return tf("hAgo", { n: Math.floor(min / 60) });
}
const clock = ms => new Date(ms).toLocaleTimeString(getLang() === "ar" ? "ar-TN" : "fr-FR", { hour: "2-digit", minute: "2-digit" });
const siteName = id => SITES[id] ? SITES[id][getLang()] : "?";
const mapsLink = id => `https://www.google.com/maps/dir/?api=1&origin=${CENTER.lat},${CENTER.lon}`
                     + `&destination=${SITES[id].lat},${SITES[id].lon}&travelmode=driving`;

// État d'un capteur : none, ok, suspicion, fire ou offline
function nodeState(n) {
  if (!n || !n.lastSeen) return "none";
  if (now() - n.lastSeen > NODE_TIMEOUT) return "offline";
  return n.state || "ok";
}
const inAlarm = id => ["fire", "suspicion"].includes(nodeState(nodesData[id]));

// 5. Itinéraire protection civile -> capteur (routes OpenStreetMap, service OSRM)
const routeLayer = L.layerGroup().addTo(map);
let routeNode = null;   // capteur vers lequel l'itinéraire est tracé
let routeInfo = null;   // { km, min, footM } ou { crowKm } ou { loading: true }

async function showRoute(id) {
  routeNode = id;
  routeLayer.clearLayers();
  routeInfo = id ? { loading: true } : null;
  if (!id) { fitAll(); return; }
  const s = SITES[id];
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${CENTER.lon},${CENTER.lat};${s.lon},${s.lat}`
              + `?overview=full&geometries=geojson`;
    const res = await (await fetch(url)).json();
    if (routeNode !== id) return;                     // une autre alerte est arrivée entre-temps
    const r = res.routes[0];
    const road = r.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
    L.polyline(road, { color: "#185fa5", weight: 6, opacity: 0.85 }).addTo(routeLayer);
    // La route s'arrête au chemin le plus proche : le reste se fait à pied
    const footM = Math.round(res.waypoints[1].distance);
    if (footM > 50) {
      L.polyline([road[road.length - 1], [s.lat, s.lon]], { color: "#185fa5", weight: 4, dashArray: "6 8" }).addTo(routeLayer);
    }
    routeInfo = { km: (r.distance / 1000).toFixed(1), min: Math.round(r.duration / 60), footM };
    map.fitBounds(L.latLngBounds([...road, [s.lat, s.lon]]).pad(0.15));
  } catch (err) {
    console.error(err);
    if (routeNode !== id) return;
    // Pas d'itinéraire routier : on trace une ligne droite
    L.polyline([[CENTER.lat, CENTER.lon], [s.lat, s.lon]], { color: "#185fa5", weight: 4, dashArray: "6 8" }).addTo(routeLayer);
    routeInfo = { crowKm: (map.distance([CENTER.lat, CENTER.lon], [s.lat, s.lon]) / 1000).toFixed(1) };
    map.fitBounds(L.latLngBounds([[CENTER.lat, CENTER.lon], [s.lat, s.lon]]).pad(0.3));
  }
  render();
}

function routeText() {
  if (!routeInfo || routeInfo.loading) return t("routeLoading");
  if (routeInfo.crowKm) return tf("crowFly", { d: routeInfo.crowKm });
  return tf("byCar", { d: routeInfo.km, m: routeInfo.min });
}

// 6. Sirène dans le navigateur (le navigateur exige un clic avant de jouer un son)
let audioCtx = null, beepTimer = null;
function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume().then(render);
  } catch (e) { console.error(e); }
}
document.addEventListener("pointerdown", unlockAudio);
const soundReady = () => audioCtx && audioCtx.state === "running";

function beep() {
  if (!soundReady()) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime;
  o.type = "square"; g.gain.value = 0.06;
  o.frequency.setValueAtTime(880, t0); o.frequency.setValueAtTime(660, t0 + 0.3);
  o.connect(g).connect(audioCtx.destination);
  o.start(t0); o.stop(t0 + 0.6);
}
function setAlarm(on) {
  if (on && !beepTimer) { beep(); beepTimer = setInterval(beep, 1500); }
  if (!on && beepTimer) { clearInterval(beepTimer); beepTimer = null; }
}

// 7. Tout l'affichage
function render() {
  const lang = getLang();
  centerMarker.setTooltipContent(CENTER[lang]);
  gatewayMarker.setTooltipContent(GATEWAY[lang]);

  // Passerelle
  const pill = document.getElementById("gateway-status");
  const gwOnline = !!(gatewayData && gatewayData.lastSeen && now() - gatewayData.lastSeen < GATEWAY_TIMEOUT);
  const gwDown = !!gatewayData && !gwOnline;
  pill.className = "pill " + (!gatewayData ? "" : gwOnline ? "ok" : "down");
  pill.textContent = !gatewayData ? t("gatewayWaiting") : gwOnline ? t("gatewayOnline") : t("gatewayOffline");
  if (gatewayIconUp === gwDown) {
    gatewayIconUp = !gwDown;
    gatewayMarker.setIcon(square(gwDown ? "pin-gateway-down" : "pin-gateway", "G"));
  }
  const offline = document.getElementById("offline-banner");
  offline.hidden = !gwDown;
  if (gwDown) offline.innerHTML = `<strong>⚠ ${tf("offlineTitle", { t: ago(gatewayData.lastSeen) })}</strong><p>${t("offlineText")}</p>`;

  // Capteurs : carte + liste
  document.getElementById("node-list").innerHTML = Object.entries(SITES).map(([id, site]) => {
    const n = nodesData[id];
    const state = nodeState(n);
    const [stroke, fill] = COLORS[state];
    nodeMarkers[id].setStyle({ color: stroke, fillColor: fill });
    nodeMarkers[id].setRadius(state === "fire" ? 14 : 10);
    nodeMarkers[id].setTooltipContent(site[lang]);
    const label = state === "none" ? t("waiting") : t(state);
    const meta = state === "none" ? t("noData")
      : `${t("battery")} ${n.battery ?? "–"} V · ${t("signal")} ${n.rssi ?? "–"} dBm · ${ago(n.lastSeen)}`
        + (gwDown ? ` (${t("lastKnown")})` : "");
    return `
      <section class="card state-${state}${gwDown ? " stale" : ""}" id="node-${id}">
        <div class="row"><strong>${t("sensor")} ${id}</strong><span class="state">${label}</span></div>
        <div class="name">${site[lang]}</div>
        <div class="meta">${meta}</div>
      </section>`;
  }).join("");

  // Alertes, de la plus récente à la plus ancienne
  const alerts = Object.entries(alertsData).map(([key, a]) => ({ key, ...a }))
    .filter(a => SITES[a.node]).sort((a, b) => (b.time || 0) - (a.time || 0));
  const pending = alerts.filter(a => !a.ack);

  // Bandeau rouge : la dernière alerte non acquittée
  const banner = document.getElementById("alert-banner");
  banner.hidden = pending.length === 0;
  if (pending.length) {
    const a = pending[0];
    banner.className = a.type === "fire" ? "fire" : "suspicion";
    const sub = [tf("detected", { t: ago(a.time) }), a.delayed ? t("delayed") : "", routeNode == a.node ? routeText() : ""]
      .filter(Boolean).join(" · ");
    banner.innerHTML = `
      <div>
        <div class="alert-title">${a.type === "fire" ? "🔥 " + t("alertFire") : "⚠ " + t("alertSuspicion")} · ${t("sensor")} ${a.node} – ${siteName(a.node)}</div>
        <div class="alert-sub">${sub}${pending.length > 1 ? "<br>" + tf("more", { n: pending.length - 1 }) : ""}</div>
      </div>
      <div class="alert-actions">
        <button class="btn btn-ack" data-ack="${a.key}">${t("ack")}</button>
        <a class="btn btn-maps" href="${mapsLink(a.node)}" target="_blank" rel="noopener">${t("maps")}</a>
      </div>`;
  }
  setAlarm(pending.length > 0);

  // Bouton du son : visible seulement quand il y a une alerte
  const soundBtn = document.getElementById("sound-btn");
  soundBtn.hidden = pending.length === 0;
  soundBtn.textContent = soundReady() ? t("soundOn") : t("soundOff");
  soundBtn.classList.toggle("warn", !soundReady());

  // Itinéraire : vers la dernière alerte non acquittée, sinon vers un capteur encore en alarme
  const target = pending[0]?.node ?? alerts.find(a => inAlarm(a.node))?.node ?? null;
  if (String(target) !== String(routeNode)) showRoute(target);   // showRoute rappelle render() à la fin

  const card = document.getElementById("route-card");
  card.hidden = !routeNode;
  if (routeNode) {
    card.innerHTML = `
      <h2>${t("route")}</h2>
      <div class="name">→ ${t("sensor")} ${routeNode} – ${siteName(routeNode)}</div>
      <div class="km">${routeText()}</div>
      ${routeInfo?.footM > 50 ? `<div class="meta">${tf("onFoot", { d: routeInfo.footM })}</div>` : ""}
      <a class="btn" href="${mapsLink(routeNode)}" target="_blank" rel="noopener">${t("maps")}</a>`;
  }

  // Journal
  document.getElementById("alert-log").innerHTML = alerts.length === 0 ? `<li>${t("noAlert")}</li>`
    : alerts.map(a => `
      <li><b>${clock(a.time)}</b> · <span class="t-${a.type}">${a.type === "fire" ? t("alertFire") : t("alertSuspicion")}</span>
        · ${t("sensor")} ${a.node} – ${siteName(a.node)}
        · <span class="${a.ack ? "done" : "pending"}">${a.ack ? "✓ " + t("acked") : t("notAcked")}</span>
        ${a.delayed ? `<br><small>${t("delayed")}</small>` : ""}</li>`).join("");
}

// 8. Boutons
document.getElementById("lang-btn").addEventListener("click", () => { toggleLang(); render(); });
document.getElementById("sound-btn").addEventListener("click", () => { unlockAudio(); render(); });
document.getElementById("alert-banner").addEventListener("click", async e => {
  const b = e.target.closest("[data-ack]");
  if (!b) return;
  b.disabled = true;
  try { await set(ref(db, `alerts/${b.dataset.ack}/ack`), true); }
  catch (err) { console.error(err); b.disabled = false; alert(err.message); }
});
applyLang();
render();

// 9. Connexion : le tableau de bord ne s'affiche qu'après la connexion
const loginBox  = document.getElementById("login");
const dashboard = document.getElementById("dashboard");
const loginErr  = document.getElementById("login-error");

document.getElementById("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  loginErr.hidden = true;
  try {
    await signInWithEmailAndPassword(auth,
      document.getElementById("email").value.trim(),
      document.getElementById("password").value);
  } catch (err) {
    console.error(err);
    loginErr.hidden = false;
  }
});

document.getElementById("logout-btn").addEventListener("click", () => signOut(auth));

// 10. Données en direct : on écoute Firebase seulement quand on est connecté
let stopListening = [];
function startListening() {
  stopListening = [
    onValue(ref(db, ".info/serverTimeOffset"), s => { timeOffset = s.val() || 0; render(); }),
    onValue(ref(db, "gateway"), s => { gatewayData = s.val(); render(); }),
    onValue(ref(db, "nodes"),   s => { nodesData = s.val() || {}; render(); }),
    onValue(query(ref(db, "alerts"), orderByChild("time"), limitToLast(20)),
            s => { alertsData = s.val() || {}; render(); }),
  ];
}

onAuthStateChanged(auth, user => {
  loginBox.hidden  = !!user;
  dashboard.hidden = !user;
  document.getElementById("logout-btn").hidden = !user;
  document.getElementById("user-email").textContent = user ? user.email : "";
  stopListening.forEach(stop => stop());
  stopListening = [];
  gatewayData = null; nodesData = {}; alertsData = {};
  if (user) {
    map.invalidateSize();                         // la carte était cachée : on recalcule sa taille
    fitAll();
    startListening();
  }
  render();
});

// 11. Mettre à jour "il y a X min" et les états hors ligne toutes les 30 secondes
setInterval(render, 30 * 1000);