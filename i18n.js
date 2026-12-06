// Textes de l'interface en français et en arabe.
export const TEXT = {
  fr: {
    title: "Protection civile",
    tagline: "Détecter tôt, agir vite",
    gatewayWaiting: "Passerelle : en attente",
    log: "Journal des alertes",
    noAlert: "Aucune alerte pour l'instant",
    sensor: "Capteur",
    waiting: "En attente",
    noData: "Pas encore de données",
    switchTo: "عربي",
    loginTitle: "Connexion opérateur",
    email: "E-mail",
    password: "Mot de passe",
    signIn: "Se connecter",
    signOut: "Se déconnecter",
    loginError: "E-mail ou mot de passe incorrect.",
    ok: "OK",
    suspicion: "Suspicion",
    fire: "Feu !",
    offline: "Hors ligne",
    battery: "Batterie",
    signal: "Signal",
    justNow: "à l'instant",
    minAgo: "il y a {n} min",
    hAgo: "il y a {n} h",
    gatewayOnline: "Passerelle en ligne",
    gatewayOffline: "Passerelle hors ligne",
    offlineTitle: "Passerelle hors ligne – dernier signal {t}",
    offlineText: "Le tableau de bord ne reçoit plus rien. En cas de feu, la sirène sonne sur place et l'écran de la passerelle indique le site et la direction. Les alertes arriveront ici dès le retour d'internet.",
    lastKnown: "Dernières infos connues : la passerelle ne répond plus",
    alertFire: "FEU",
    alertSuspicion: "SUSPICION DE FEU",
    detected: "détecté {t}",
    delayed: "reçu en retard (coupure d'internet)",
    ack: "Acquitter",
    acked: "Acquittée",
    notAcked: "Non acquittée",
    more: "+ {n} autre(s) alerte(s) non acquittée(s)",
    route: "Itinéraire depuis la protection civile",
    routeLoading: "Calcul de l'itinéraire…",
    byCar: "{d} km · {m} min en voiture",
    onFoot: "puis {d} m à pied (hors route)",
    crowFly: "{d} km à vol d'oiseau (itinéraire routier indisponible)",
    maps: "Ouvrir dans Google Maps",
    soundOff: "Activer le son",
    soundOn: "Son activé",
    lastMsg: "Dernier message",
    legendCenter: "Protection civile",
    legendGateway: "Passerelle",
    legendRoute: "Itinéraire",
  },
  ar: {
    title: "الحماية المدنية",
    tagline: "رصد مبكر، تدخّل سريع",
    gatewayWaiting: "البوابة: في الانتظار",
    log: "سجل الإنذارات",
    noAlert: "لا توجد إنذارات حاليًا",
    sensor: "المستشعر",
    waiting: "في الانتظار",
    noData: "لا توجد بيانات بعد",
    switchTo: "Français",
    loginTitle: "دخول المشغّل",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    signIn: "تسجيل الدخول",
    signOut: "تسجيل الخروج",
    loginError: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    ok: "سليم",
    suspicion: "اشتباه",
    fire: "حريق!",
    offline: "غير متصل",
    battery: "البطارية",
    signal: "الإشارة",
    justNow: "الآن",
    minAgo: "منذ {n} دقيقة",
    hAgo: "منذ {n} ساعة",
    gatewayOnline: "البوابة متصلة",
    gatewayOffline: "البوابة غير متصلة",
    offlineTitle: "البوابة غير متصلة – آخر إشارة {t}",
    offlineText: "لوحة المتابعة لم تعد تتلقى أي بيانات. في حالة حريق، تنطلق صفارة الإنذار في الموقع وتعرض شاشة البوابة الموقع والاتجاه. ستصل الإنذارات إلى هنا فور عودة الإنترنت.",
    lastKnown: "آخر معلومات معروفة: البوابة لا تستجيب",
    alertFire: "حريق",
    alertSuspicion: "اشتباه في حريق",
    detected: "رُصد {t}",
    delayed: "وصل متأخرًا (انقطاع الإنترنت)",
    ack: "تأكيد الاستلام",
    acked: "تم التأكيد",
    notAcked: "لم يتم التأكيد",
    more: "+ {n} إنذارات أخرى غير مؤكدة",
    route: "المسار من الحماية المدنية",
    routeLoading: "جارٍ حساب المسار…",
    byCar: "{d} كم · {m} دقيقة بالسيارة",
    onFoot: "ثم {d} م سيرًا على الأقدام (خارج الطريق)",
    crowFly: "{d} كم في خط مستقيم (المسار غير متاح)",
    maps: "فتح في خرائط Google",
    soundOff: "تفعيل الصوت",
    soundOn: "الصوت مفعّل",
    lastMsg: "آخر رسالة",
    legendCenter: "الحماية المدنية",
    legendGateway: "البوابة",
    legendRoute: "المسار",
  },
};

let lang = "fr";
try { lang = localStorage.getItem("qabs-lang") || "fr"; } catch (e) {}

export const getLang = () => lang;
export const t = key => TEXT[lang][key] ?? key;
// Texte avec des valeurs : tf("minAgo", { n: 3 }) -> "il y a 3 min"
export const tf = (key, vars = {}) => t(key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");

// Applique la langue à toute la page (textes + sens d'écriture)
export function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.getElementById("lang-btn").textContent = t("switchTo");
}

export function toggleLang() {
  lang = lang === "fr" ? "ar" : "fr";
  try { localStorage.setItem("qabs-lang", lang); } catch (e) {}
  applyLang();
}