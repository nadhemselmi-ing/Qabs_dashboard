// Qabs – TÉLÉCOMMANDE DE DÉMO : la vraie passerelle fait tout le travail.
// Ce script lui envoie seulement des ordres (via Firebase, chemin /demo) :
//   feu 1 · suspicion 2 · ok 1   un capteur change d'état
//   coupure                      la passerelle fait comme si internet était coupé
//   panne                        la passerelle fait comme si le courant était coupé
//   vie                          internet et courant reviennent
//   effacer                      efface les alertes, tout revient à OK
//   quitter
// Lancer :  node terminal/demo.mjs      (arrêter sim.mjs avant : les deux ne doivent pas tourner ensemble)
import { readFileSync } from "node:fs";
import readline from "node:readline";

const DB_URL = "https://qabs-dashboard-default-rtdb.europe-west1.firebasedatabase.app";
const NODES  = ["1", "2"];
const cfg    = JSON.parse(readFileSync(new URL("./config.json", import.meta.url), "utf8"));

let token = null, tokenTime = 0, uid = "?";
const log = text => console.log(new Date().toLocaleTimeString() + "  " + text);

async function login() {
  const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + cfg.apiKey, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: cfg.email, password: cfg.password, returnSecureToken: true }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`connexion refusée (${j.error?.message}). Vérifie config.json`);
  token = j.idToken; tokenTime = Date.now(); uid = j.localId;
  log(`Connecté : ${j.email}`);
}

async function write(method, path, body) {
  if (!token || Date.now() - tokenTime > 50 * 60 * 1000) await login();
  const r = await fetch(`${DB_URL}/${path}.json?auth=${token}`, {
    method, headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (r.status === 401) throw new Error(`permission refusée sur /${path}. Ajoute "demo" dans les règles Firebase (UID ${uid}) puis Publish`);
  if (!r.ok) throw new Error(`${method} ${path} : erreur ${r.status}`);
}

const ordre = (node, state) => write("PUT", "demo/event", { node: Number(node), state, id: Date.now() });
const STATES = { feu: "fire", suspicion: "suspicion", ok: "ok" };

async function run(line) {
  const [cmd, id] = line.trim().toLowerCase().split(/\s+/);
  if (!cmd) return;
  if (STATES[cmd] && NODES.includes(id)) { await ordre(id, STATES[cmd]); log(`Ordre envoyé : capteur ${id} ${STATES[cmd]}`); }
  else if (cmd === "coupure") { await write("PUT", "demo/outage", "internet"); log("Ordre envoyé : coupure d'internet"); }
  else if (cmd === "panne") { await write("PUT", "demo/outage", "courant"); log("Ordre envoyé : panne de courant"); }
  else if (cmd === "vie") { await write("DELETE", "demo/outage"); log("Ordre envoyé : internet et courant reviennent"); }
  else if (cmd === "effacer") {
    await write("DELETE", "demo/outage");
    await write("DELETE", "alerts");
    for (const n of NODES) await write("PATCH", `nodes/${n}`, { state: "ok" });
    await ordre(0, "reset");
    log("Alertes effacées, tout revient à OK");
  }
  else if (cmd === "quitter") process.exit(0);
  else console.log("Commandes : feu 1, suspicion 1, ok 1, coupure, panne, vie, effacer, quitter");
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: "demo> " });
rl.on("SIGINT", () => process.exit(0));
try { await login(); } catch (e) { console.error("ERREUR : " + e.message); }
console.log("Commandes : feu 1, suspicion 1, ok 1, coupure, panne, vie, effacer, quitter");
console.log("Regarde l'écran et la sirène de la passerelle, et le tableau de bord.");
rl.prompt();
rl.on("line", async line => {
  try { await run(line); } catch (e) { console.error("ERREUR : " + e.message); }
  rl.prompt();
});