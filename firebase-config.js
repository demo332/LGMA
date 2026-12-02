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
