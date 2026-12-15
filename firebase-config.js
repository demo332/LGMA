/* =========================================================
   LGMA — Configuration Firebase
   👉 Colle ici la config de ton projet Firebase
      (Console Firebase → ⚙️ Paramètres du projet → Vos applications → </> Web)
   Ces infos sont publiques, c'est normal qu'elles soient dans le site :
   la sécurité est assurée par les "règles Firestore" (fichier firestore.rules).
   ========================================================= */
var FIREBASE_CONFIG = {
  apiKey: "AIzaSyBFH3U-t-_uA7sVd5DDN4MmEnWx4H3VDMk",
  authDomain: "lgma-37e8f.firebaseapp.com",
  projectId: "lgma-37e8f",
  storageBucket: "lgma-37e8f.firebasestorage.app",
  messagingSenderId: "693982511400",
  appId: "1:693982511400:web:d4e1d388042a682634d01d",
};

// Ne pas toucher
var FIREBASE_READY = !!(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
var FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.12.2/";

/* =========================================================
   E-mails automatiques (EmailJS)
   👉 Remplis ces 4 valeurs depuis ton compte emailjs.com
      - publicKey      : Account → General → Public Key
      - serviceId      : Email Services → ton service Gmail/Outlook → Service ID
      - templateAdmin  : Email Templates → modèle "Nouvelle commande" → Template ID
      - templateClient : Email Templates → modèle "Confirmation client" → Template ID
   ========================================================= */
var EMAILJS_CONFIG = {
  publicKey: "gQlEOvlql2riSyWTh",
  serviceId: "service_yisd363",
  templateAdmin: "template_39n6lvw",
  templateClient: "template_xuw1vmp",
};
var EMAILJS_READY = !!(EMAILJS_CONFIG.publicKey && EMAILJS_CONFIG.serviceId);

// Lien vers ton panel admin (mis dans l'e-mail que tu reçois)
var ADMIN_URL = "https://lgma-services.com/admin.html";

/* =========================================================
   Recherche de commerces Google (panel admin → Cartes NFC → Nouvelle carte)
   Clé Google Cloud du projet « LGMA Recherche », bloquée sur lgma-services.com.
   parJour : limite de recherches par jour dans le panel (Google bloque aussi à 120/jour).
   ========================================================= */
var GOOGLE_PLACES = {
  key: "AIzaSyAztsT6IomFzQoQOqvSj-uSesJZP2iFE8s",
  parJour: 120,
};

/* =========================================================
   Infos de l'entreprise (utilisées sur les devis PDF du panel admin)
   👉 Complète le SIRET et l'adresse dès que tu les as.
   👉 Vérifie la mention TVA : elle est valable si tu es en franchise de TVA
      (cas de la plupart des micro-entreprises). Sinon, vide-la.
   ========================================================= */
var COMPANY_INFO = {
  nom: "LGMA",
  activite: "Création de sites internet",
  email: "lgmaservices76@gmail.com",
  site: "lgma-services.com",
  telephone: "07 82 09 81 64",
  adresse: "",
  siret: "",
  mentionTVA: "TVA non applicable, art. 293 B du CGI",
  // 👉 Coordonnées bancaires affichées au client qui choisit « virement » (laisse vide pour ne rien afficher)
  titulaire: "",   // ex : "LGMA - Prénom Nom"
  iban: "",        // ex : "FR76 1234 5678 9012 3456 7890 123"
  bic: "",
  validiteDevisJours: 30,
};

/* =========================================================
   Boutique cartes NFC (page cartes-nfc.html)
   👉 Colle ici tes 2 liens de paiement Stripe (Payment Links).
      Tant qu'un lien est vide, le bouton affiche « Bientôt disponible ».
   👉 Dans Stripe, sur chaque lien → « Après le paiement » → « Rediriger vers ton site » :
      https://lgma-services.com/cartes-nfc.html?merci=1&session_id={CHECKOUT_SESSION_ID}
   ========================================================= */
var BOUTIQUE_NFC = {
  lien1carte: "https://buy.stripe.com/eVqfZj4WF9uEetJgJi8og01",   // 1 carte NFC — 20 €   (ex : "https://buy.stripe.com/xxxx")
  lien2cartes: "https://buy.stripe.com/5kQ3cxbl34aketJ3Ww8og02",  // Pack 2 cartes — 35 €
  photo: "",        // (facultatif) ta propre photo de la carte, ex : "carte-nfc.jpg" (envoie l'image sur GitHub avec ce nom)
  lienTest: "",     // (facultatif) lien Stripe de TEST : s'il est rempli, cartes-nfc.html?test=1 paie avec la carte 4242…
};
