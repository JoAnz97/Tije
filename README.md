# Arcade TV

PWA de salon : la télévision affiche le plateau, les téléphones servent de manettes. Premier jeu : **Pleine Lune**.

Un redémarrage du serveur efface les salles en cours.

## Lancer

```bash
cd Tije
npm install
npm run dev
```

Ouvrir la télévision avec l’adresse IP de la machine, pas avec `localhost`, pour que le QR fonctionne sur le téléphone :

```text
http://<ip-locale>:3000
```

1. Sur la TV : **Héberger sur la TV**.
2. Sur chaque téléphone : scanner le QR, choisir un pseudo, entrer.
3. Le premier joueur (VIP) choisit Pleine Lune, règle la composition et lance.
4. Il faut 5 à 16 participants, dont au moins 3 humains. Les autres places peuvent être des bots.

## Production

Une seule machine toujours allumée. Le fichier `fly.toml` garde l’instance éveillée et sonde `GET /health`.

```bash
PUBLIC_URL=https://votre-domaine.example npm start
```
