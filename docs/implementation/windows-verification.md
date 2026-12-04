# Verifica Windows — F32CI

Eseguire dalla radice:

```powershell
pwsh -NoProfile -File scripts/verify.ps1
```

Equivalente: `npm run verify`. Lo stesso script e usato da GitHub Actions (`.github/workflows/verify.yml`, lo stesso file in ogni app della
suite), nei due job di `.github/verify.json`: su Linux tutti i controlli che girano lì, su Windows solo clippy. Windows x64 resta l'unico target del prodotto;
macOS/Linux e Daodan restano rinviati.

## Prerequisiti

PowerShell 7 e rustup con la toolchain fissata in `rust-toolchain.toml`; su Linux anche Python 3.13 e Node con la
versione maggiore di `.node-version` (24, quella con cui costruisce la release). La prima esecuzione ripristina le dipendenze esatte di npm/Cargo: servono le normali connessioni ai
registri. Nessun browser viene scaricato.

## Controlli

Verify su develop è minimo in tempo, risorse e costo (la regola del proprietario del 2026-12-04, in `AGENTS.md`).
Su Linux il runner usa `npm ci` senza audit/fund, valida piano e checkpoint, esegue le prove del runner, i test Python
e frontend, il controllo dei tipi (`tsc --noEmit`), i controlli di design (`imago-check`, `sigrid-check`), la
formattazione Rust e i test Rust dei crate che compilano su Linux (tutti tranne `shinatama-engine`, la CLI e il desktop;
un test che chiede Windows è `#[cfg(windows)]`). Su Windows esegue solo clippy su tutto il workspace, con
`--features custom-protocol` e `-D warnings`.

Nessuna build dell'app, nessun browser, nessuna finestra. L'inventario delle dipendenze Windows e dei notice
(`scripts/dependencies.py check`) gira nella release, prima della build (`.github/release.json`). Le sonde native
(`apps/desktop/tests/native`: finestra, area di lavoro con PTY reale, thread, file, progetti, impostazioni) e le prove
che avviano un agente vero o una finestra di sistema (`claude-*`, `codex-*`, `picker`, `sessions`) si lanciano a mano
su una build di debug: l'exe di release non ha la porta di debug di WebView2. Storage, SQLite, manutenzione e creazione
progetti sono provati dai test Rust dei crate.

Ogni controllo ha un limite di 15 minuti, 60 per clippy e test Rust; il run locale ha un limite predefinito di 25
minuti, modificabile entro 1–180 con `-TimeoutMinutes`. Il job remoto usa 40 minuti e dura al massimo 45.
Dopo l'installazione delle dipendenze ogni controllo gira anche se uno precedente
è fallito: il run fallisce alla fine elencandoli tutti, e un controllo che dipende
da uno non passato risulta saltato. In CI la compilazione usa tutti i core. Un processo in timeout viene terminato con il proprio
albero. Log per controllo
limitati a 32 MiB, diagnostica mostrata limitata a 4 KiB per stream. Le prove
del runner coprono errore, timeout singolo/globale e output eccessivo.

## Risultati e artefatti

`verification.json` registra versioni, stato/durata/exit code, commit sorgente e
modifiche locali. Ogni job carica solo `.verification/verification.json` e i log
dei controlli in `.verification/logs` (gli artefatti `verification-linux` e `verification-windows`).

Nessun profilo WebView, cronologia, impostazione personale, dump ambiente o log
generico e incluso negli artefatti. La CI usa `contents: read`, checkout senza
credenziali persistenti e azioni ufficiali fissate a SHA completi. Non pubblica
release, non firma e non avvia modelli/agenti reali.

## Confini della prova

Configurazione del workflow ed esecuzione locale sono distinte da un run GitHub
effettivo. Un'immagine Windows Server non certifica da sola Windows 10/11.
Le prove native sono interattive e Windows: non eseguire altri test GUI in parallelo.
TL1 ha [una prova Windows separata con agente reale](../verification/2026-11-02-TL1-windows.md).
P14, installazione/firma, sidecar/Node provisioning e i gate completi
X3/X4/X5 restano aperti. L'inventario segnala obblighi MPL da riesaminare per la
release e non fornisce approvazione legale automatica.
