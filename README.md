# CurriculAI

CurriculAI est un petit outil pour créer un CV propre sans inventer son parcours.

L'idée est simple : l'utilisateur écrit ses vraies expériences, sa formation et ses compétences. L'IA aide à formuler et à ranger le texte, mais elle ne doit pas créer de diplôme, d'employeur, de date ou de chiffre à la place de la personne.

## Ce que fait le site

- Formulaire de CV avec aperçu en direct
- Brouillon sauvegardé automatiquement dans le navigateur
- Aide IA pour formuler un résumé et des descriptions d'expérience
- Import d'une image de CV, avec relecture demandée avant envoi
- Export PDF en texte léger, facile à ouvrir et à partager
- Aucun compte obligatoire

## Principes

- Ne pas inventer de faits dans un CV
- Nettoyer les réponses de l'IA avant de les mettre dans le document
- Demander confirmation avant de remplacer un CV déjà commencé
- Garder la clé Gemini côté serveur, dans une fonction Netlify

## Lancer le projet

Prérequis : Node.js

```bash
npm install
npm run dev
```

Pour tester les fonctions IA en local, utilise Netlify Dev avec une variable `GEMINI_API_KEY` côté serveur.

## Déploiement

Le site est déployé sur Netlify. La variable `GEMINI_API_KEY` doit être ajoutée dans les variables d'environnement Netlify. Elle ne doit jamais être exposée au navigateur.

Projet conçu par Beni Madimba Yombo à Montréal.
