# Rapido — Phase 1 (interface seulement)

Application web installable (PWA) pour les livreurs de colis en Algérie.
Français / arabe, mode clair / sombre. Les données restent dans le téléphone (IndexedDB).

## Technologie
HTML, CSS et JavaScript simples, **sans étape de compilation** : les fichiers sont
publiés tels quels sur GitHub Pages. Rien à installer pour modifier ou déployer.

## Organisation
| Fichier | Rôle |
|---|---|
| `index.html` | Page unique de l'application |
| `css/app.css` | Tout le design (couleurs, mode sombre) |
| `js/storage.js` | **Tout l'accès aux données** (IndexedDB). À remplacer par Firebase en phase 2 |
| `js/store.js` | Données en mémoire + actions, passe toujours par `storage.js` |
| `js/i18n.js` | Textes en français et en arabe |
| `js/views/*.js` | Les écrans (Colis, Sociétés, Bilan, Historique, Réglages, maquettes) |
| `js/parcel-actions.js` | Appeler, WhatsApp, Livré, Retour, Reporter, Rappel, formulaire colis |
| `js/seed.js` | Données d'exemple |
| `sw.js` | Ouverture hors ligne. **Augmenter `VERSION` à chaque mise à jour** |

## Tester sur un ordinateur
```
python3 -m http.server 8080
```
puis ouvrir http://localhost:8080

## Comptes et stockage en ligne (Firebase)
- `js/firebase-config.js` : coller ici le bloc `firebaseConfig`. Tant qu'il vaut `null`, l'application marche sans compte (données dans le téléphone).
- `js/storage-cloud.js` : même fonctions que `storage-local.js`, mais dans Firestore (`users/{uid}/...`).
- `firestore.rules` : règles de sécurité à coller dans la console Firebase (Firestore > Règles).
- Connexion : numéro de téléphone + mot de passe (le numéro est transformé en adresse `213XXXXXXXXX@rapido.app` pour Firebase).
