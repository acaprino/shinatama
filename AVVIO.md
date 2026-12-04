# Avviare Shinatama

1. Fai doppio clic su `Shinatama.cmd` nella cartella del progetto.
2. Premi **New session** e scegli l'harness. Il progetto selezionato è già impostato; puoi cambiarlo.
3. Premi **Open**. Se Claude richiede l'accesso, completalo nel suo terminale.

Preparazione e servizio locale partono automaticamente con **Open**. Non serve
eseguire un controllo separato. Sono disponibili Claude Code, Codex, OpenCode e PowerShell.

**Split** divide i pannelli; **Find** cerca nel
testo del terminale. La scelta del tema e il layout vengono salvati automaticamente.
Chiudendo la finestra con terminali aperti puoi annullare oppure confermare l'arresto.

**Shinatama alerts** → **Prova viso e suono** mostra il viso in sovraimpressione.
Nello stesso pannello puoi disattivare il suono o gli avvisi. La comparsa lascia
il focus nella finestra in uso; **Apri sessione** torna al terminale associato.
Aggiornamenti e notifiche di completamento non scadono dopo pochi secondi:
puoi chiuderli con la **X**, con **Esc** quando il widget ha il focus, oppure
aprendo la sessione. Gli avvisi vengono aggiornati quando cambia la situazione.
Questa prima versione riceve i segnali di attenzione nativi del terminale e la
fine del processo mentre Shinatama è aperta. La disponibilità delle notifiche
dipende dall'harness; la domanda completa si legge e si risponde nel terminale.

Quando la memoria disponibile scende, il widget mostra un avviso e indica il
terminale che consuma di più tra quelli misurati, con il suo consumo in MiB.
Shinatama non chiude né sospende i terminali già aperti per la memoria. Può
rifiutare l'apertura di un nuovo terminale quando manca il piccolo margine
necessario all'avvio: non richiede gigabyte liberi per aprire una shell.
L'avviso non prende il focus; **Apri sessione** porta al terminale indicato.
I dettagli sono nella [politica di memoria](docs/notes/2026-11-12-interactive-memory.md).

Il progetto contiene i thread, caricati automaticamente quando lo selezioni.
Nel pannello **Threads**, **New session** apre lo stesso dialogo con il progetto
selezionato. Seleziona un thread e premi **Rename** per cambiarne il nome:
Invio salva, Esc annulla. **Reload threads** rilegge quelli salvati. Il bordo destro
ridimensiona il pannello; la freccia lo comprime. Dimensioni e stato sono salvati.
Il workspace può mostrare viste di progetti diversi: cambiare il progetto nel
pannello Threads non cambia la disposizione. Chiudere una vista conserva il thread.
La ripresa delle conversazioni Claude è collegata al comando **Resume**, quando disponibile,
ma la prova completa con una conversazione reale resta aperta. Le finestre flottanti restano da implementare.

**Sessioni che parlano tra loro.** Nelle impostazioni di un thread (⋯) attiva **Sessions talk
to each other**. Da quel momento le sessioni Claude Code, Codex, OpenCode e Pi aperte nel thread (Claude Code e
Codex anche quando riprese) entrano nella sua stanza Mukade: leggono ciò che scrivono le altre a ogni turno e, dopo un turno,
aspettano fino a 5 minuti un messaggio indirizzato a loro (scrivere o Esc interrompe l'attesa).
Chiedi a una sessione, per esempio, «chiedi alla sessione Codex di questo thread di rivedere il
diff». Il pulsante **Chat** sulla riga del thread apre la conversazione accanto ai terminali:
chi è nella stanza, i messaggi, e un campo per scrivere tu a una sessione (Ctrl+Invio invia). Un
punto sul pulsante segnala messaggi nuovi; le schede dicono « · in chat». Le sessioni già aperte
entrano quando le riprendi o riapri; Hermes non partecipa. Serve il programma Mukade nel
pacchetto. Senza interruttore le sessioni possono comunque usare la stanza a mano, ma una
sessione inattiva legge solo al turno successivo. [Dettagli](docs/notes/2026-11-13-mukade-skill-contract.md#thread-che-parlano-hook-mukade-e-interfaccia-adr-0057)

**Il team del thread.** In un thread con l'interruttore acceso, il pulsante **Team** (accanto a
**Chat**) apre la mappa del team: trascina le sessioni del thread sulla mappa (o premi **+ New agent**
per un agente senza sessione), tira la freccia di una scheda su un'altra e clicca la freccia per dire che
cos'è: **gives work to** (con **when done**, **at every step** oppure **only done / blocked**, e le tue parole)
o **observes** (segue e spiega, non scrive mai). I ruoli (lead, worker, observer, peer) non si scrivono: li
ricava Shinatama dalle frecce, e rifiuta cicli di lavoro e osservatori che danno o prendono lavoro. **Apply**
dice a ogni sessione il suo posto con un messaggio nella stanza Mukade del thread («From the user, through
shinatama»), una volta sola: un cambiamento sveglia solo le sessioni che riguarda. **Arrange as** (Star, Chain,
Peers) e **Tidy up** ordinano le schede; **Templates** salva e riapplica un team; ogni agente può avere il suo
modello, e **Apply** apre le sessioni che mancano (Claude Code, Codex, OpenCode, Pi). Serve il programma Mukade
v0.1.2 o successivo. [ADR-0058](docs/adr/ADR-0058-the-thread-team-map-and-telling-the-sessions.md) · la prova con
agenti reali è ancora da fare ([lista](docs/verification/2026-11-18-team-map-real-agents.md)).

Se dopo un arresto dell'app un thread risulta ancora aperto senza terminale,
**Recover session** tenta di recuperarlo. Quando riesce, premi **Resume**.
Se la fine della sessione precedente non può essere verificata, il recupero
viene rifiutato e la conversazione salvata viene conservata.

**Il primo Resume dopo l'avvio.** Il proxy dei modelli parte insieme a Shinatama. Il primo
Resume o New session dopo un avvio aspetta che il proxy sia pronto e che l'agente superi il suo
controllo, e intanto la barra dei messaggi dice cosa aspetta (per esempio «Opening Claude Code:
checking Claude Code…»). Non serve più un secondo clic; se l'apertura non riesce, il messaggio
dice il motivo.

**Log diagnostico.** `shinatama.log` nella cartella dati (accanto a `shinatama.db`; il
precedente è `shinatama.log.1`) dice perché un'apertura, un Resume o il layout salvato non sono
riusciti, quando il proxy è stato pronto e cosa ha fatto la sincronizzazione di Pilot.
Contiene solo frasi fisse, codici e durate, mai il testo delle conversazioni.

Per consultare un archivio esistente, apri **Sessions** e **Add a read-only archive**.
Scegli Claude Code, Codex o Pi e indica la cartella archivio dell'agente; premi
**Add archive**, poi **Reload sessions**. Le pagine contengono fino a 50 sessioni;
il filtro cerca nella pagina corrente. La consultazione non modifica l'archivio.
Seleziona un ID e premi **Open detail** per leggere la conversazione. Nessuna
sessione viene rifiutata per la sua dimensione; vengono rifiutati solo gli archivi
con più di 4.096 file. **Close session detail** torna all'elenco.

Claude conserva i propri strumenti e le richieste di permesso nel terminale.
Autenticazione, copertura dei provider, ripresa per ogni harness, ricerca globale
e hop restano distinti: non sono certificati dalla sola apertura della TUI.

## Novità (novembre 2026)

- **Team del thread**: la mappa degli agenti di un thread, con frecce «dà lavoro a» e «osserva»,
  ruoli ricavati, modelli e template; **Apply** dice a ogni sessione il suo posto e apre quelle che mancano.
  Un agente può aprire sessioni OpenCode e Pi con `shinatama_session_open`.
- **Projects** (barra in alto): progetti preferiti con la stella, branch e file modificati,
  ultimo thread con **Resume last**, **New session**, **New in worktree…** (crea un worktree
  Git solo dopo la tua conferma).
- **Files**: albero e ricerca dei file del progetto. Aprire un file non lo esegue mai.
  Markdown in Source, Preview, Split o **Visual** (titoli, paragrafi e codice; il resto resta
  com'è). **Save** non sovrascrive mai in silenzio un file cambiato da un agente.
- **Instances**: ogni terminale aperto con lo stato osservato e la sua fonte (gli stati in
  corso sono incerti finché non sono collegati gli hook nativi), cosa sta facendo, token dai
  record dell'agente, avvisi di collisione sui file, hop recenti. Unica azione: **Focus**.
- Nel dettaglio di una sessione: **Export…** (STX, Mukade JSON, Markdown; i segreti sono
  oscurati, il ragionamento non è mai esportato) e **Hop…** (anteprima esatta di cosa riceve
  l'altro agente, poi **Hop** apre la destinazione e le consegna il riepilogo).
- Riga di comando in `cli\shinatama.exe`: `sessions`, `find`, `export`, `forget`,
  `check-state` (integrità e ricerca di credenziali nei dati di Shinatama, senza mai stamparle)
  e `mcp` (gli strumenti di messaggistica tra istanze).
- **Settings** (menu ⋯): **Full access** avvia gli agenti senza le loro protezioni (Claude in
  bypass-permissions senza conferma, Codex senza sandbox né approvazioni, OpenCode con ogni
  strumento consentito); è attivo di default e vale per le sessioni aperte dopo il salvataggio.
  Attenzione: la home privata separa le impostazioni e gli accessi degli agenti, non confina i
  loro file. Nello stesso pannello puoi salvare il **token GitHub** (non la password: GitHub
  non la accetta più) e **variabili d'ambiente**. Gli agenti ricevono `GH_TOKEN` e una
  credenziale Git per github.com, quindi `git push` e `gh` non chiedono nulla. I segreti sono
  cifrati per il tuo utente Windows e non tornano mai nella pagina; ogni agente avviato può
  però leggerli.

## Cosa lasciano le sessioni (Xiox)

Se accanto a Shinatama c'è `xiox\xiox.exe` ([Xiox](https://github.com/acaprino/xiox): lo mette
lì `build-release.bat`, scaricato dalla release fissata in `scripts\xiox-pin.json`; Xiox legge
le sessioni con il `mukade\mukade.exe` di Shinatama), la prima sessione agente in un progetto
avvia `xiox observe` su quel progetto. L'osservatore fa una fotografia iniziale e da quel
momento segnala ciò che compare.

- **Pannello Leftovers** (a destra, pulsante **Leftovers** nella barra con il numero degli
  elementi nuovi). Per ogni progetto elenca, dal più recente, i worktree, le copie del
  repository, le cartelle col nome del progetto (bench, backup…), le cartelle create dalle
  sessioni, le build e i log. Di ognuno mostra dimensione, percorso, da quanto tempo esiste,
  perché Xiox lo considera del progetto e se è bloccato (modifiche non salvate, commit che
  esistono solo lì).
- **Chi l'ha creato.** Se lo storico di una sessione mostra che l'ha creato, il pannello lo
  dice ("Created by Codex session …"). Altrimenti mostra quali sessioni di Shinatama erano
  aperte nel progetto quando è comparso, con un pulsante per andare alla sessione. Se ce n'era
  una sola, è quasi certamente lei.
- **Subito, non a fine sessione.** Mentre una sessione agente del progetto è aperta Xiox
  controlla ogni minuto; senza sessioni aperte, ogni dieci minuti. Ogni nuovo worktree, copia,
  cartella col nome del progetto o cartella di sessione fa comparire subito il widget. Se
  poteva crearlo una sola sessione, il widget porta a quella sessione, così la fermi prima che
  ne crei altre.
- **Copy path**, **Show in Explorer** (seleziona la cartella e non apre niente) e **Copy clean
  command**: copia il comando `xiox clean --include …` che Xiox prepara per gli elementi nuovi
  raccomandati. Shinatama non lo esegue mai: lo incolli in un terminale, e `xiox clean` chiede
  conferma prima di rimuovere. Copie e cartelle col nome del progetto non sono mai nel comando:
  per quelle scegli tu, con `--include`.

Le sessioni archiviate degli agenti non compaiono nell'elenco (ogni sessione ne lascia una): il
pannello ne riporta solo il numero. La stessa sintesi c'è anche in **Projects**, alla riga
**Leftovers** di ogni progetto. Un worktree e il suo progetto condividono un solo osservatore.
Gli osservatori restano attivi finché Shinatama è aperto e si chiudono con lui. Per usare un
altro `xiox.exe` imposta `SHINATAMA_XIOX` al suo percorso; per non osservare niente,
`SHINATAMA_XIOX=off`.

## Pilot

Ogni sessione di Claude Code, Codex, Pi e OpenCode aperta da Shinatama parte
con **Pilot**, il plugin costruito con [Muro](https://github.com/acaprino/muro) per i file
Office e PDF, il lavoro di ingegneria, i documenti di design, i piani e la ricerca di articoli;
include anche le regole di lavoro e di comunicazione di i-have-adhd.
Non c'è nulla da installare e la configurazione dei tuoi agenti non cambia.

A ogni avvio Shinatama controlla l'ultima release di Pilot pubblicata nel suo
repository, [acaprino/mpilot](https://github.com/acaprino/mpilot/releases) (tag
`mpilot-v<versione>`; gli altri tag sono ignorati) e, se è nuova, la scarica in `mpilot\` dentro la
cartella dati, ne verifica lo
SHA-256 e la usa per le sessioni aperte da quel momento. Il pacchetto contiene già una release
di Pilot (`mpilot\` accanto a `Shinatama.exe`): al primo avvio, anche senza rete,
Shinatama la verifica e la installa nella cartella dati, poi la sincronizzazione la aggiorna.
Senza rete resta in uso l'ultima copia verificata.
Prima di ogni sessione Shinatama verifica i file dell'adapter di quell'agente:
se uno è stato modificato, quella sessione parte senza Pilot e il
controllo successivo ripara la copia. Claude Code, OpenCode e Pi caricano una copia privata
del loro adapter (`mpilot-claude\`, `mpilot-opencode\`, `mpilot-pi\` nella
cartella dati): ciò che una sessione ci scrive, come la cache di Python accanto agli script,
non tocca la copia verificata. Per disattivarla imposta la variabile
d'ambiente `SHINATAMA_PILOT=off` prima di aprire Shinatama.

Pilot ha preso il posto di Marionette: al primo avvio Shinatama cancella le cartelle che
Marionette aveva lasciato nella cartella dati (`marionette\`, `marionette-claude\`,
`marionette-opencode\`, `marionette-pi\`).

In Codex le istruzioni di sessione arrivano dagli hook di Pilot, che
richiedono la fiducia: apri `/hooks`, accorda la fiducia e avvia un nuovo
thread. Le skill di Pilot usano `python` (e per alcuni helper `node`)
dal `PATH`.

### Formule e diagrammi in Claude Code

Solo per Claude Code, insieme a Pilot, Shinatama carica la mod
**shn-render** (`resources/claude-mods`): mostra le formule LaTeX e i diagrammi
Mermaid semplici come testo Unicode. Cambia solo ciò che si vede nel terminale:
la risposta salvata resta identica, e `ctrl+o` mostra l'originale. Copiando una
formula dal pannello si copia la versione Unicode. Codex, Pi e OpenCode
disegnano già formule e diagrammi da soli e non ricevono nulla.

La mod ha una verifica sua (`mods.lock.json`): se un file non torna, viene
tolta solo lei e Pilot resta attivo. Parte solo con le
versioni di Claude Code con cui è stata provata (oggi 2.1.322); con le altre la
sessione parte senza. Per disattivarla imposta `SHINATAMA_CLAUDE_MODS=off`.
Per ora è presente nella build locale (`Shinatama.cmd`), non ancora nel
pacchetto portabile.

### Fuori da Shinatama

Per le CLI che apri da PowerShell per conto tuo, usa la copia che Shinatama ha
scaricato. Parti dalla cartella dati di Shinatama (nel pacchetto portabile è
`data\` accanto a `Shinatama.exe`).

```powershell
$tag = (Get-Content './mpilot/current.json' | ConvertFrom-Json).tag
$adapters = (Resolve-Path "./mpilot/releases/$tag/mpilot/adapters").Path
```

- Claude Code: `claude --plugin-dir "$adapters/claude-code"`.
- Codex: `codex plugin marketplace add "$(Resolve-Path "./mpilot/releases/$tag")"`, poi
  `codex plugin add mpilot@shinatama`.
- Pi: `pi -e "$adapters/pi/extensions/policy.js" --skill "$adapters/pi/skills"`.
- OpenCode e gli altri host: segui `INSTALL.md` nella cartella dell'adapter.

## Plugin degli agenti con Muro

Gli agenti che Shinatama apre hanno una casa privata nella cartella dati di Shinatama, quindi i
plugin che installi con il tuo Muro non arrivano lì. Shinatama ha una sua lista Muro, separata
dalla tua: in **Impostazioni → Plugins** **Apri Muro** mostra Muro su quella lista, dove scegli i
plugin per gli agenti di Shinatama, e **Sincronizza ora** li porta subito nelle loro case. A ogni
avvio Shinatama registra le case dei suoi agenti in quella lista e avvia il suo Muro in background,
che le tiene allineate da solo. Il tuo Muro e le case abituali degli agenti non vengono mai toccati.
Mentre Shinatama è aperto vedi una seconda icona di Muro nell'area di notifica. Per disattivare
tutto imposta `SHINATAMA_MURO=off` prima di aprire Shinatama.
