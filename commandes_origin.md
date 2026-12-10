# Commandes Origin

Dépôt actuel : `johann-azl/Tije`  
Hôte : `https://origin.cursor.com`  
Aide à jour : `origin agent prompt`

```bash
cd Tije
```

## Auth

```bash
origin auth status
origin auth login
origin auth setup-git
origin update
```

## Après un clone

```bash
cd Tije
origin auth status
git pull
git push
origin repo view
origin pr list
```

Cloner un dépôt :

```bash
origin repo clone johann-azl/Tije
```

## Git (push / pull)

Le credential helper est déjà posé pour `origin.cursor.com`. Dans le clone :

```bash
git status
git add -A
git commit -m "message"
git push -u origin HEAD
git pull
```

## Dépôts

```bash
origin repo list
origin repo view
origin repo view johann-azl/Tije
origin repo view johann-azl/Tije --json mirrorStatus
```

`no-mirror` ou `outbound` → le dépôt est chez Origin : utiliser `origin pr`.  
Sinon le dépôt est chez GitHub : utiliser `gh`.

## Pull requests

`[cible]` = numéro, URL, ou branche (défaut : PR de la branche courante).

```bash
origin pr list
origin pr status
origin pr view
origin pr view 123 --comments
origin pr create --title "Titre" --body "Résumé"
origin pr create --title "Titre" --body-file body.md --status open
origin pr checks
origin pr comment 123 --body "Commentaire"
origin pr diff
origin pr ready
origin pr close
```

Fusionner seulement si on le demande :

```bash
origin pr merge
```

## Checks

```bash
origin pr checks
origin pr checks 123
origin pr watch
```

## Divers

```bash
origin --help
origin pr --help
origin repo --help
origin agent prompt
origin agent prompt prs
origin agent prompt reference repo
```
