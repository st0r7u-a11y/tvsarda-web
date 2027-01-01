# TV Sarda Web — Prototipo v0.1

Prototipo statico pensato per **GitHub Pages** e test rapido su **Amazon Silk (Fire TV Stick HD)**, desktop e smartphone.

## File inclusi
- `index.html` — struttura interfaccia con barra canali richiudibile e player centrale.
- `style.css` — tema scuro TV Sarda con bordi di focus dorati ad alto contrasto.
- `app.js` — logica player (`iframe` per Videolina/Sardegna 1, `hls.js`/nativo per Uno4), fallback CORS e scorciatoie tastiera.
- `channels.json` — elenco canali e link separati dal codice (aggiornabili senza toccare HTML/JS).
- `assets/` — loghi ufficiali estratti dal progetto Android TV.
- `.nojekyll` — evita che GitHub Pages filtri file statici.

## Pubblicazione veloce su GitHub Pages
1. Crea un nuovo repository pubblico su GitHub (es. `tvsarda-web`).
2. Carica tutti questi file nella **root** del repository (non dentro una sottocartella).
3. Vai su **Settings → Pages**.
4. In **Build and deployment**, scegli **Deploy from a branch**, poi branch **`main`** e cartella **`/ (root)`**, e clicca **Save**.
5. Dopo 1–2 minuti apri l'indirizzo `https://<tuo-username>.github.io/<nome-repo>/` su **Amazon Silk** (Fire TV Stick HD) e salvalo nei preferiti.

## Cosa verificare nel primo test su Amazon Silk
- **Videolina** e **Sardegna 1**: si aprono con video + audio fluidi dentro il player Dailymotion? Parte l'autoplay o serve un clic su Play? Funziona il tasto schermo intero del player?
- **Uno4**: lo stream `.m3u8` parte tramite `HLS.JS` oppure compare l'avviso CORS? Se viene bloccato, premi **Sorgente** (o **Prova pagina ufficiale qui**) per verificare se la pagina di Uno4 si carica dentro l'iframe.
- **Aggiornare un link al volo**: basta modificare `channels.json` direttamente dal browser su GitHub e ricaricare la pagina su Silk.

## Scorciatoie tastiera
- `1`–`3`: cambia canale diretto (Videolina, Sardegna 1, Uno4)
- `M`: mostra/nascondi barra laterale canali
- `F`: schermo intero
- `R`: ricarica lo stream attivo
