# companion-module-aux-outputs

🇬🇧 [English](README.md) · 🇮🇹 Italiano

Modulo di connessione per [Bitfocus Companion](https://bitfocus.com/companion) dedicato al plugin **OBS Aux Outputs**: un'uscita video aux indipendente per ogni monitor collegato, comandabile da Stream Deck o da qualsiasi superficie Companion.

Parla con OBS tramite obs-websocket (integrato in OBS Studio dalla versione 28) usando l'API vendor `obs-aux-outputs` del plugin, e offre azioni, feedback, variabili e preset. L'elenco completo è in [companion/HELP.md](companion/HELP.md), in inglese perché è il testo che Companion mostra nel modulo.

## Installazione
1. Procurati `obs-aux-outputs-<versione>.tgz` (non scompattarlo).
2. In Companion: *Modules > Import module package* e scegli il file.
3. Aggiungi una connessione di questo modulo e inserisci indirizzo di OBS, porta e password.

Prima serve OBS Studio 28 o successivo con il server WebSocket attivo (*Strumenti > Impostazioni del server WebSocket*) e il plugin OBS Aux Outputs installato con il controllo remoto.

## Come si usa
- **Azioni:** imposta la sorgente di un'uscita (scena, fonte, Program, Preview o nero), accendi, spegni o inverti un'uscita, cambia la modalità di scala, spegni tutto.
- **Uscita:** in ogni azione scegli un'uscita dall'elenco, oppure scrivi il suo numero (`1`), `all` per tutte, o l'id del monitor. Il campo accetta anche variabili ed espressioni.
- **Feedback:** pulsante rosso quando l'uscita è in onda, blu quando mostra una certa sorgente, giallo quando aspetta il ritorno del suo monitor.
- **Variabili:** nome, stato, sorgente, scala, monitor e risoluzione di ogni uscita, utili per scrivere il testo dei pulsanti.
- **Preset:** pulsanti già pronti per ogni uscita (acceso/spento, nero, Program, Preview, modalità di scala, una scena o fonte per pulsante) e per tutte le uscite insieme. Ogni pulsante ha una variabile locale `aux` per puntarlo a un'altra uscita.

## Compilare dai sorgenti
```
npm install
npm run package     # compila e crea obs-aux-outputs-<versione>.tgz
npm test            # compila ed esegue i test contro un finto OBS
```
Serve Node.js 22 o successivo.

## Licenza
MIT
