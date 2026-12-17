// ============================================================
//  Configuration Firebase
// ============================================================
// Tant que c'est `null`, Rapido marche SANS compte : les données restent
// dans le téléphone.
//
// Pour activer les comptes (téléphone + mot de passe) et la sauvegarde en
// ligne : remplacer `null` par le bloc `firebaseConfig` donné par la console
// Firebase (Paramètres du projet > Vos applications > Web). Exemple :
//
// export const firebaseConfig = {
//   apiKey: "AIza...",
//   authDomain: "rapido-xxxx.firebaseapp.com",
//   projectId: "rapido-xxxx",
//   storageBucket: "rapido-xxxx.appspot.com",
//   messagingSenderId: "123456789",
//   appId: "1:123456789:web:abc123"
// };
//
// Ce bloc n'est pas secret : il est fait pour être dans l'application.
// La sécurité vient des règles Firestore (fichier firestore.rules).
export const firebaseConfig = null;
