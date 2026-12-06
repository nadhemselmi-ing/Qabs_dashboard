import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// Collez ici VOTRE firebaseConfig (copié à l'étape 1d), à la place de ce bloc d'exemple.
const firebaseConfig = {
  apiKey: "AIzaSyAyNh4n1FnYmS_YnyeY1MJkfhRoMeo6n1s",
  authDomain: "qabs-dashboard.firebaseapp.com",
  databaseURL: "https://qabs-dashboard-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "qabs-dashboard",
  storageBucket: "qabs-dashboard.firebasestorage.app",
  messagingSenderId: "826113961219",
  appId: "1:826113961219:web:d727406eed7bb7e9c48d36"
};

export const app  = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db   = getDatabase(app);