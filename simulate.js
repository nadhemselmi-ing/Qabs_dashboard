// Page de TEST : elle écrit dans Firebase exactement comme le fera la vraie passerelle.
import { auth, db } from "./firebase.js";
import { SITES } from "./sites.js";
import { signInWithEmailAndPassword, onAuthStateChanged }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { ref, set, update, push, remove, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const rnd = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100;

function log(text) {
  const li = document.createElement("li");
  li.textContent = new Date().toLocaleTimeString() + "  " + text;
  document.getElementById("sim-log").prepend(li);
}

// Signal de vie : la passerelle et chaque capteur disent "je suis là"
async function heartbeat() {
  await set(ref(db, "gateway"), { lastSeen: serverTimestamp() });
  for (const id of Object.keys(SITES)) {
    await update(ref(db, `nodes/${id}`), {
      battery: rnd(3.75, 4.15), rssi: Math.round(rnd(-100, -70)), lastSeen: serverTimestamp(),
    });
  }
  log("Signal de vie envoyé");
}

// Changer l'état d'un capteur ; une suspicion ou un feu crée aussi une alerte
async function setState(id, state) {
  await update(ref(db, `nodes/${id}`), { state, lastSeen: serverTimestamp() });
  if (state !== "ok") {
    await push(ref(db, "alerts"), {
      node: Number(id), type: state,
      gas: state === "fire" ? 1850 : 900, crackle: state === "fire" ? 0.92 : 0.15,
      time: serverTimestamp(), ack: false,
    });
  }
  log(`Capteur ${id} : ${state}`);
}

// Coupure : la passerelle a donné son dernier signal il y a 10 minutes
async function gatewayDown() {
  await set(ref(db, "gateway"), { lastSeen: Date.now() - 10 * 60 * 1000 });
  log("Coupure d'internet simulée");
}

async function clearAlerts() {
  await remove(ref(db, "alerts"));
  for (const id of Object.keys(SITES)) await update(ref(db, `nodes/${id}`), { state: "ok" });
  log("Alertes effacées, capteurs remis à OK");
}

// Boutons
document.getElementById("node-tools").innerHTML = Object.entries(SITES).map(([id, s]) => `
  <section class="card">
    <h2>Capteur ${id} – ${s.fr}</h2>
    <button data-action="ok" data-id="${id}">OK</button>
    <button data-action="suspicion" data-id="${id}">Suspicion</button>
    <button data-action="fire" data-id="${id}">Feu</button>
  </section>`).join("");

document.getElementById("tools").addEventListener("click", async e => {
  const b = e.target.closest("button[data-action]");
  if (!b) return;
  const { action, id } = b.dataset;
  try {
    if (action === "heartbeat") await heartbeat();
    else if (action === "gateway-down") await gatewayDown();
    else if (action === "clear") await clearAlerts();
    else await setState(id, action);
  } catch (err) {
    console.error(err);
    log("ERREUR : " + err.message + " (êtes-vous connecté avec le compte de la passerelle ?)");
  }
});

// Connexion
document.getElementById("login-form").addEventListener("submit", async e => {
  e.preventDefault();
  document.getElementById("login-error").hidden = true;
  try {
    await signInWithEmailAndPassword(auth, document.getElementById("email").value.trim(),
                                     document.getElementById("password").value);
  } catch (err) { console.error(err); document.getElementById("login-error").hidden = false; }
});

onAuthStateChanged(auth, user => {
  document.getElementById("login").hidden = !!user;
  document.getElementById("tools").hidden = !user;
  document.getElementById("who").textContent = user ? user.email : "";
});