# TV Sarda Web — v0.2 (Dirette + On Demand integrato)

Versione statica per **GitHub Pages** e **Amazon Silk (Fire TV Stick HD)** con sezione **On Demand** integrata (`Videolina TG` e `Catalan TV`) aggiornata automaticamente tramite **GitHub Actions**.

## File nuovi/aggiornati nella v0.2
- `index.html`, `style.css`, `app.js` — browser interno On Demand + riproduzione diretta (`.m3u8` / `.mp4` / `<iframe>`) con tasto **← Elenco**.
- `channels.json` — voci `Videolina TG` e `Catalan TV` impostate come `type: "vod"`.
- `vod.json` — elenco puntate On Demand (inizialmente vuoto, viene popolato da `update_vod.py`).
- `update_vod.py` — script Python senza dipendenze esterne che aggiorna `vod.json` e controlla eventuali nuovi link Dailymotion live in `channels.json`.
- `.github/workflows/update-vod.yml` — workflow GitHub Actions pianificato ogni 3 ore (con avvio manuale `workflow_dispatch`).

## Come aggiornare il repository su GitHub
1. Carica nella root di `tvsarda-web` (sovrascrivendo i file esistenti):
   `index.html`, `style.css`, `app.js`, `channels.json`, `vod.json`, `update_vod.py`, `README.md`.
2. Crea il file `.github/workflows/update-vod.yml` (con **`+ Create new file`** scrivendo `.github/workflows/update-vod.yml` e incollando il contenuto del file).
3. Vai su **Actions → Update VOD → Run workflow** per eseguire subito il primo aggiornamento di `vod.json`.
   *(Se il commit fallisce per permessi, controlla **Settings → Actions → General → Workflow permissions** e abilita **Read and write permissions**.)*
