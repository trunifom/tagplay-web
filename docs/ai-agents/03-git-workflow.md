# Git-Workflow (TagPlay Web)

## Repository
- Projekt: tagplay-web (Ordner `tagplay-web`)
- GitHub: https://github.com/trunifom/tagplay-web.git (remote `origin`, Branch `main`)
- Schwesterprojekt `tagplay-android` ist ein getrenntes Repo in einem anderen Ordner (https://github.com/trunifom/tagplay-android.git).

## Regeln fuer KI-Agenten
1. **Niemals pushen.** Kein `git push` (auch nicht `--force`, `--tags`, `gh`-CLI oder API-Aufrufe, die Commits auf den Server schreiben). Pushen ist ausschliesslich Aufgabe des Menschen.
2. **Immer committen:** Nach jedem abgeschlossenen Task (bzw. sinnvollen Teilschritt) lokal committen, erst nachdem die Pruefungen gruen sind und die 4 Dokumentationen synchronisiert wurden. Commit-Nachrichten im Format `feat(P1-01): ...`, `docs: ...`, `chore: ...`.
3. **Projekte strikt trennen:** In diesem Repo nur tagplay-web aendern. Vor jedem Commit `git rev-parse --show-toplevel` und `git remote -v` pruefen - die URL muss `trunifom/tagplay-web.git` enthalten. Niemals Dateien im Ordner `tagplay-android` aendern oder dort committen.
4. Keine Geheimnisse committen (`.env`, Schluessel, Tokens).

## Manuelles Pushen durch den Menschen
```bash
cd tagplay-web
git status
git log --oneline origin/main..HEAD   # nach erstem Push: noch nicht gepushte Commits
git push -u origin main               # erster Push; danach genuegt: git push
```
Beim ersten Push fragt Git ggf. nach GitHub-Login (Browser/Token). Falls das Remote schon Commits enthaelt (z. B. README von GitHub): erst `git pull --rebase origin main`, dann pushen.
