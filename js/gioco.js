(function () {
  "use strict";

  const CFG = window.CONFIG;
  const OBIETTIVO = CFG.PAROLA_OBIETTIVO.trim().toLowerCase();
  const L = OBIETTIVO.length;
  const ALFABETO = "abcdefghijklmnopqrstuvwxyz";
  const CHIAVE_SALVATAGGIO = "indovinella-partita";
  const CHIAVE_STATISTICHE = "indovinella-statistiche";
  const CHIAVE_VISTO_REGOLE = "indovinella-regole-viste";

  // ---------- dizionario e distanze ----------
  const DIZIONARIO = new Set(window.PAROLE_VALIDE.filter(p => p.length === L));
  DIZIONARIO.add(OBIETTIVO);
  const COMUNI = new Set(window.PAROLE_COMUNI.filter(p => p.length === L));

  function vicini(parola) {
    const risultato = [];
    for (let i = 0; i < L; i++) {
      for (const c of ALFABETO) {
        if (c === parola[i]) continue;
        const nuova = parola.slice(0, i) + c + parola.slice(i + 1);
        if (DIZIONARIO.has(nuova)) risultato.push(nuova);
      }
    }
    return risultato;
  }

  // Distanza minima di ogni parola dall'obiettivo (ricerca in ampiezza).
  const DISTANZA = new Map([[OBIETTIVO, 0]]);
  (function () {
    const coda = [OBIETTIVO];
    for (let k = 0; k < coda.length; k++) {
      const p = coda[k];
      for (const v of vicini(p)) {
        if (!DISTANZA.has(v)) { DISTANZA.set(v, DISTANZA.get(p) + 1); coda.push(v); }
      }
    }
  })();

  // Prossima parola su un percorso più breve verso l'obiettivo (preferisce parole comuni).
  // Quante parole "rare" ci sono, al minimo, su un percorso più breve da questa parola all'obiettivo.
  const COSTO_RARE = new Map();
  function costoRare(parola) {
    if (parola === OBIETTIVO) return 0;
    if (COSTO_RARE.has(parola)) return COSTO_RARE.get(parola);
    const d = DISTANZA.get(parola);
    let migliore = Infinity;
    for (const v of vicini(parola)) if (DISTANZA.get(v) === d - 1) migliore = Math.min(migliore, costoRare(v));
    const costo = (COMUNI.has(parola) ? 0 : 1) + migliore;
    COSTO_RARE.set(parola, costo);
    return costo;
  }

  // Prossima parola su un percorso più breve verso l'obiettivo, scegliendo il percorso con più parole comuni.
  function prossimaMossa(parola) {
    const d = DISTANZA.get(parola);
    if (d === undefined || d === 0) return null;
    const opzioni = vicini(parola).filter(v => DISTANZA.get(v) === d - 1);
    opzioni.sort((a, b) => (costoRare(a) - costoRare(b)) || a.localeCompare(b));
    return opzioni[0] || null;
  }

  function percorsoMinimo(parola) {
    const percorso = [parola];
    let p = parola;
    while (p && p !== OBIETTIVO) { p = prossimaMossa(p); if (p) percorso.push(p); }
    return percorso;
  }

  // ---------- parole di partenza ----------
  function generatoreCasuale(seme) {
    return function () {
      seme |= 0; seme = (seme + 0x6D2B79F5) | 0;
      let t = Math.imul(seme ^ (seme >>> 15), 1 | seme);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashTesto(s) {
    let h = 2166136261;
    for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  let CANDIDATE = [...COMUNI].filter(p => {
    const d = DISTANZA.get(p);
    return d !== undefined && d >= CFG.PASSI_MIN && d <= CFG.PASSI_MAX;
  }).sort();
  if (CANDIDATE.length === 0) {
    // ripiego: qualunque parola raggiungibile
    CANDIDATE = [...DISTANZA.keys()].filter(p => DISTANZA.get(p) >= 2).sort();
  }
  (function mescola() {
    const rnd = generatoreCasuale(hashTesto(OBIETTIVO));
    for (let i = CANDIDATE.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [CANDIDATE[i], CANDIDATE[j]] = [CANDIDATE[j], CANDIDATE[i]];
    }
  })();

  function numeroPuzzleOggi() {
    const [a, m, g] = CFG.DATA_INIZIO.split("-").map(Number);
    const inizio = Date.UTC(a, m - 1, g);
    const ora = new Date();
    const oggi = Date.UTC(ora.getFullYear(), ora.getMonth(), ora.getDate());
    return Math.max(1, Math.floor((oggi - inizio) / 86400000) + 1);
  }
  function partenzaDelGiorno(n) {
    const fissa = CFG.PARTENZE_FISSE && CFG.PARTENZE_FISSE[n];
    if (fissa && DISTANZA.has(fissa.toLowerCase()) && fissa.toLowerCase() !== OBIETTIVO) return fissa.toLowerCase();
    return CANDIDATE[(n - 1) % CANDIDATE.length];
  }

  // ---------- stato ----------
  const NUMERO = numeroPuzzleOggi();
  let modalita = "giorno"; // oppure "allenamento"
  let partita;
  let digitato = "";
  let daSuggerimento = false;

  function nuovaPartita(partenza, numero) {
    return { obiettivo: OBIETTIVO, numero, partenza, parole: [partenza], aiutiUsati: 0, finita: false };
  }

  function caricaPartitaGiorno() {
    try {
      const s = JSON.parse(localStorage.getItem(CHIAVE_SALVATAGGIO));
      if (s && s.numero === NUMERO && s.obiettivo === OBIETTIVO && s.partenza === partenzaDelGiorno(NUMERO)) return s;
    } catch (e) { /* niente */ }
    return nuovaPartita(partenzaDelGiorno(NUMERO), NUMERO);
  }
  function salva() {
    if (modalita !== "giorno") return;
    try { localStorage.setItem(CHIAVE_SALVATAGGIO, JSON.stringify(partita)); } catch (e) { /* niente */ }
  }

  function leggiStatistiche() {
    const base = { giocate: 0, serie: 0, serieMax: 0, sommaPassi: 0, alPar: 0, ultimoNumero: 0 };
    try { return Object.assign(base, JSON.parse(localStorage.getItem(CHIAVE_STATISTICHE)) || {}); }
    catch (e) { return base; }
  }
  function aggiornaStatistiche() {
    const st = leggiStatistiche();
    if (st.ultimoNumero === partita.numero) return st;
    const passi = partita.parole.length - 1;
    st.giocate++;
    st.serie = st.ultimoNumero === partita.numero - 1 ? st.serie + 1 : 1;
    st.serieMax = Math.max(st.serieMax, st.serie);
    st.sommaPassi += passi;
    if (passi <= DISTANZA.get(partita.partenza)) st.alPar++;
    st.ultimoNumero = partita.numero;
    try { localStorage.setItem(CHIAVE_STATISTICHE, JSON.stringify(st)); } catch (e) { /* niente */ }
    return st;
  }

  // ---------- interfaccia ----------
  const $ = id => document.getElementById(id);
  const griglia = $("griglia");

  function creaRiga(parola, classi) {
    const riga = document.createElement("div");
    riga.className = "riga " + (classi || "");
    for (let i = 0; i < L; i++) {
      const c = document.createElement("div");
      c.className = "casella";
      const lettera = parola[i] || "";
      c.textContent = lettera;
      if (lettera) c.classList.add("piena");
      riga.appendChild(c);
    }
    return riga;
  }

  function disegna() {
    griglia.innerHTML = "";
    const parole = partita.parole;
    parole.forEach((p, idx) => {
      const vinta = partita.finita && idx === parole.length - 1;
      const riga = creaRiga(p, "usata" + (idx === 0 ? " partenza" : "") + (vinta ? " vinta" : ""));
      if (idx > 0) {
        const prec = parole[idx - 1];
        for (let i = 0; i < L; i++) if (p[i] !== prec[i]) riga.children[i].classList.add("cambiata");
      }
      griglia.appendChild(riga);
    });
    if (!partita.finita) {
      const riga = creaRiga(digitato, "attiva" + (daSuggerimento ? " suggerita" : ""));
      riga.id = "riga-attiva";
      griglia.appendChild(riga);
    }

    const passi = parole.length - 1;
    const par = DISTANZA.get(partita.partenza);
    $("info-partita").textContent = `Mosse: ${passi} · Par: ${par}`;
    $("titolo-giorno").textContent = modalita === "giorno"
      ? `#${partita.numero}: ${partita.partenza.toUpperCase()}`
      : `Allenamento: ${partita.partenza.toUpperCase()}`;

    const rimasti = CFG.AIUTI - partita.aiutiUsati;
    $("contatore-aiuti").textContent = rimasti;
    $("btn-aiuto").disabled = rimasti <= 0 || partita.finita;
    const bloccato = partita.finita || parole.length < 2;
    $("btn-annulla").disabled = bloccato;
    $("btn-azzera").disabled = bloccato;
    $("btn-nuova").hidden = modalita !== "allenamento";
    $("voce-allenamento").textContent = modalita === "giorno" ? "Modalità allenamento" : "Torna alla sfida del giorno";

    const attiva = $("riga-attiva") || griglia.lastElementChild;
    if (attiva) attiva.scrollIntoView({ block: "nearest" });
  }

  let timerAvviso;
  function avviso(testo, durata) {
    const el = $("avviso");
    el.textContent = testo;
    el.classList.add("visibile");
    clearTimeout(timerAvviso);
    timerAvviso = setTimeout(() => el.classList.remove("visibile"), durata || 1800);
  }
  function trema() {
    const r = $("riga-attiva");
    if (!r) return;
    r.classList.remove("trema"); void r.offsetWidth; r.classList.add("trema");
  }

  // ---------- logica di gioco ----------
  function premiLettera(c) {
    if (partita.finita || digitato.length >= L) return;
    digitato += c;
    daSuggerimento = false;
    disegna();
    const r = $("riga-attiva");
    if (r) {
      const casella = r.children[digitato.length - 1];
      casella.classList.add("digitata");
      setTimeout(() => casella.classList.remove("digitata"), 100);
    }
  }
  function cancella() {
    if (partita.finita || !digitato) return;
    digitato = digitato.slice(0, -1);
    daSuggerimento = false;
    disegna();
  }
  function invia() {
    if (partita.finita) return;
    const parola = digitato;
    const ultima = partita.parole[partita.parole.length - 1];
    if (parola.length < L) { avviso(`Servono ${L} lettere`); trema(); return; }
    if (!DIZIONARIO.has(parola)) { avviso("Parola non trovata nel dizionario"); trema(); return; }
    let diverse = 0;
    for (let i = 0; i < L; i++) if (parola[i] !== ultima[i]) diverse++;
    if (diverse !== 1) { avviso("Devi cambiare esattamente una lettera"); trema(); return; }
    if (partita.parole.includes(parola)) { avviso("Parola già usata"); trema(); return; }

    partita.parole.push(parola);
    digitato = "";
    daSuggerimento = false;
    if (parola === OBIETTIVO) {
      partita.finita = true;
      salva();
      disegna();
      if (modalita === "giorno") aggiornaStatistiche();
      setTimeout(mostraVittoria, 900);
    } else {
      salva();
      disegna();
    }
  }
  function annulla() {
    if (partita.finita || partita.parole.length < 2) return;
    partita.parole.pop();
    digitato = "";
    daSuggerimento = false;
    salva();
    disegna();
  }
  function azzera() {
    if (partita.finita || partita.parole.length < 2) return;
    partita.parole = [partita.partenza];
    digitato = "";
    daSuggerimento = false;
    salva();
    disegna();
    avviso("Si riparte da " + partita.partenza.toUpperCase());
  }
  function aiuto() {
    if (partita.finita) return;
    if (partita.aiutiUsati >= CFG.AIUTI) { avviso("Aiuti finiti!"); return; }
    const ultima = partita.parole[partita.parole.length - 1];
    const prossima = prossimaMossa(ultima);
    if (!prossima) { avviso("Da qui non si arriva: annulla qualche mossa", 2600); return; }
    partita.aiutiUsati++;
    digitato = prossima;
    daSuggerimento = true;
    salva();
    disegna();
    avviso("Premi Invio per usare il suggerimento");
  }

  // ---------- finestre ----------
  function apriFinestra(html) {
    $("contenuto-finestra").innerHTML = html;
    $("finestra").hidden = false;
  }
  function chiudiFinestra() { $("finestra").hidden = true; }

  function tempoAlProssimo() {
    const ora = new Date();
    const domani = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate() + 1);
    const s = Math.floor((domani - ora) / 1000);
    const h = String(Math.floor(s / 3600)).padStart(2, "0");
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${h}:${m}:${ss}`;
  }

  function urlSito() {
    if (/^https?:/.test(location.protocol)) return location.origin + location.pathname.replace(/index\.html$/, "");
    return CFG.URL_SITO || "";
  }

  function testoCondivisione() {
    const passi = partita.parole.length - 1;
    const par = DISTANZA.get(partita.partenza);
    const righe = [];
    for (let k = 1; k < partita.parole.length; k++) {
      const a = partita.parole[k - 1], b = partita.parole[k];
      if (k === partita.parole.length - 1) { righe.push("💩".repeat(L)); continue; }
      let r = "";
      for (let i = 0; i < L; i++) r += a[i] !== b[i] ? "🟪" : "⬛";
      righe.push(r);
    }
    let battuta;
    if (passi < par) battuta = "🤯 Ho battuto il par, sono un genio della cacca!";
    else if (passi === par) battuta = "⭐ Percorso perfetto, dritto alla cacca!";
    else if (passi <= par + 2) battuta = "👏 Missione cacca compiuta!";
    else battuta = "😅 Giro lungo, ma la cacca l'ho trovata!";
    if (OBIETTIVO !== "cacca") battuta = battuta.replace(/cacca/g, OBIETTIVO.toUpperCase());
    const titolo = modalita === "giorno" ? `🧻 ${CFG.NOME_GIOCO} #${partita.numero}` : `🧻 ${CFG.NOME_GIOCO} (allenamento)`;
    const esito = `${passi} mosse (par ${par})` + (partita.aiutiUsati ? ` · 💡${partita.aiutiUsati}` : "");
    const link = urlSito();
    const invito = `Riesci a fare meglio di me? 👇${link ? "\n" + link : ""}`;
    return `${titolo}\n${battuta}\n${esito}\n\n${righe.join("\n")}\n\n${invito}`;
  }

  function condividi() {
    const testo = testoCondivisione();
    if (navigator.share && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      navigator.share({ text: testo }).catch(() => { /* annullato */ });
      return;
    }
    copia(testo).then(() => avviso("Risultato copiato! Incollalo dove vuoi 📋"))
      .catch(() => avviso("Impossibile copiare"));
  }

  function copia(testo) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(testo);
    }
    return new Promise((ok, ko) => {
      const t = document.createElement("textarea");
      t.value = testo; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select();
      try { document.execCommand("copy") ? ok() : ko(); } catch (e) { ko(e); }
      t.remove();
    });
  }

  let timerConto;
  function mostraVittoria() {
    const passi = partita.parole.length - 1;
    const par = DISTANZA.get(partita.partenza);
    let messaggio;
    if (passi < par) messaggio = "Incredibile, hai battuto il par! 🤯";
    else if (passi === par) messaggio = "Perfetto, percorso più breve possibile! ⭐";
    else if (passi <= par + 2) messaggio = "Ben fatto! 👏";
    else messaggio = "Ce l'hai fatta! 🎉";

    const ottimale = percorsoMinimo(partita.partenza).join(" → ");
    let html = `<h2>${messaggio}</h2>
      <div class="risultato">Hai raggiunto <strong>${OBIETTIVO.toUpperCase()}</strong> in <strong>${passi}</strong> mosse (par ${par})${partita.aiutiUsati ? ` usando ${partita.aiutiUsati} aiut${partita.aiutiUsati === 1 ? "o" : "i"}` : ""}.</div>
      <div class="percorso">${partita.parole.join(" → ")}</div>`;
    if (passi > par) html += `<p style="text-align:center;font-size:.9rem">Un percorso più breve:<br><span class="esempio">${ottimale.toUpperCase()}</span></p>`;
    if (modalita === "giorno") html += statisticheHtml();
    html += `<button class="btn-principale" id="btn-condividi">Condividi risultato 💩</button>`;
    if (modalita === "giorno") html += `<div class="prossimo">Nuova parola tra <strong id="conto-alla-rovescia">${tempoAlProssimo()}</strong></div>`;
    else html += `<button class="btn-secondario" style="display:block;margin:12px auto 0" id="btn-altra">🔀 Un'altra parola</button>`;
    apriFinestra(html);

    $("btn-condividi").onclick = condividi;
    const altra = $("btn-altra");
    if (altra) altra.onclick = () => { chiudiFinestra(); avviaAllenamento(); };
    clearInterval(timerConto);
    timerConto = setInterval(() => {
      const el = $("conto-alla-rovescia");
      if (!el) return clearInterval(timerConto);
      el.textContent = tempoAlProssimo();
      if (numeroPuzzleOggi() !== NUMERO) location.reload();
    }, 1000);
  }

  function statisticheHtml() {
    const st = leggiStatistiche();
    const media = st.giocate ? (st.sommaPassi / st.giocate).toFixed(1) : "–";
    return `<div class="statistiche">
      <div><div class="numero">${st.giocate}</div><div class="etichetta">Vinte</div></div>
      <div><div class="numero">${st.serie}</div><div class="etichetta">Serie attuale</div></div>
      <div><div class="numero">${st.serieMax}</div><div class="etichetta">Serie migliore</div></div>
      <div><div class="numero">${media}</div><div class="etichetta">Mosse medie</div></div>
      <div><div class="numero">${st.alPar}</div><div class="etichetta">Al par</div></div>
    </div>`;
  }

  function mostraRegole() {
    const es = percorsoMinimo(CANDIDATE[CANDIDATE.length - 1]);
    apriFinestra(`<h2>Come si gioca</h2>
      <p>Ogni giorno ricevi una <strong>parola di partenza</strong>. Il tuo scopo è trasformarla in <strong class="esempio">${OBIETTIVO.toUpperCase()}</strong>.</p>
      <ul>
        <li>A ogni mossa cambi <strong>una sola lettera</strong>.</li>
        <li>Ogni parola che scrivi deve essere una <strong>parola italiana valida</strong> di ${L} lettere.</li>
        <li>Il <strong>par</strong> è il numero minimo di mosse possibile: prova a eguagliarlo!</li>
        <li>Se ti blocchi hai ${CFG.AIUTI} <strong>aiuti</strong> 💡 al giorno, che ti suggeriscono la mossa migliore.</li>
        <li>Con <strong>↶ Rimuovi mossa</strong> togli l'ultima parola, con <strong>⟲ Azzera</strong> ricominci dalla parola di partenza.</li>
      </ul>
      <p>Esempio:<br><span class="esempio">${es.join(" → ").toUpperCase()}</span></p>
      <p>Ogni giorno a mezzanotte arriva una nuova parola. Nel menu trovi anche la modalità allenamento per giocare quanto vuoi.</p>
      <button class="btn-principale" id="btn-gioca">Gioca!</button>`);
    $("btn-gioca").onclick = chiudiFinestra;
    try { localStorage.setItem(CHIAVE_VISTO_REGOLE, "1"); } catch (e) { /* niente */ }
  }

  function mostraIeri() {
    if (NUMERO <= 1) { apriFinestra(`<h2>Soluzione di ieri</h2><p style="text-align:center">Questo è il primo giorno di ${CFG.NOME_GIOCO}: non c'è ancora una partita di ieri!</p>`); return; }
    const p = partenzaDelGiorno(NUMERO - 1);
    const percorso = percorsoMinimo(p);
    apriFinestra(`<h2>Soluzione di ieri (#${NUMERO - 1})</h2>
      <p style="text-align:center">Partenza: <strong>${p.toUpperCase()}</strong> · Par: ${percorso.length - 1}</p>
      <div class="percorso">${percorso.join(" → ")}</div>`);
  }

  function mostraInfo() {
    apriFinestra(`<h2>${CFG.NOME_GIOCO} 🧻</h2>
      <p>Un piccolo gioco di parole quotidiano in italiano: cambia una lettera alla volta fino ad arrivare alla parola segreta.</p>
      <p>Il dizionario contiene circa ${DIZIONARIO.size.toLocaleString("it-IT")} parole di ${L} lettere (fonte: dizionario italiano di LibreOffice). Se una parola che conosci non viene accettata, è solo che manca dall'elenco.</p>
      <p>I tuoi progressi e le statistiche restano salvati solo in questo browser.</p>`);
  }

  // ---------- modalità ----------
  function avviaGiorno() {
    modalita = "giorno";
    partita = caricaPartitaGiorno();
    digitato = ""; daSuggerimento = false;
    disegna();
  }
  function avviaAllenamento() {
    modalita = "allenamento";
    const p = CANDIDATE[Math.floor(Math.random() * CANDIDATE.length)];
    partita = nuovaPartita(p, 0);
    digitato = ""; daSuggerimento = false;
    disegna();
    avviso("Allenamento: non conta per le statistiche");
  }

  // ---------- tastiera ----------
  function costruisciTastiera() {
    const file = ["qwertyuiop", "asdfghjkl", "+zxcvbnm-"];
    const t = $("tastiera");
    for (const f of file) {
      const fila = document.createElement("div");
      fila.className = "fila";
      for (const c of f) {
        const b = document.createElement("button");
        b.className = "tasto";
        if (c === "+") { b.textContent = "Invio"; b.classList.add("largo"); b.dataset.tasto = "invio"; }
        else if (c === "-") { b.textContent = "⌫"; b.classList.add("largo"); b.dataset.tasto = "cancella"; b.setAttribute("aria-label", "Cancella"); }
        else { b.textContent = c; b.dataset.tasto = c; }
        fila.appendChild(b);
      }
      t.appendChild(fila);
    }
    t.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      b.blur();
      const k = b.dataset.tasto;
      if (k === "invio") invia();
      else if (k === "cancella") cancella();
      else premiLettera(k);
    });
  }

  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$("finestra").hidden) { if (e.key === "Escape") chiudiFinestra(); return; }
    if (e.key === "Enter") { e.preventDefault(); invia(); }
    else if (e.key === "Backspace") cancella();
    else if (/^[a-zA-Z]$/.test(e.key)) premiLettera(e.key.toLowerCase());
  });

  // ---------- menu ----------
  $("btn-menu").addEventListener("click", e => { e.stopPropagation(); $("menu").hidden = !$("menu").hidden; });
  document.addEventListener("click", e => { if (!e.target.closest("#menu")) $("menu").hidden = true; });
  $("menu").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    $("menu").hidden = true;
    const a = b.dataset.azione;
    if (a === "ieri") mostraIeri();
    else if (a === "statistiche") apriFinestra(`<h2>Statistiche</h2>${statisticheHtml()}`);
    else if (a === "regole") mostraRegole();
    else if (a === "info") mostraInfo();
    else if (a === "allenamento") { if (modalita === "giorno") avviaAllenamento(); else avviaGiorno(); }
  });
  $("btn-aiuto").addEventListener("click", aiuto);
  $("btn-annulla").addEventListener("click", annulla);
  $("btn-azzera").addEventListener("click", azzera);
  $("btn-nuova").addEventListener("click", avviaAllenamento);
  $("chiudi-finestra").addEventListener("click", chiudiFinestra);
  $("finestra").addEventListener("click", e => { if (e.target.id === "finestra") chiudiFinestra(); });

  // ---------- avvio ----------
  $("nome-gioco").textContent = CFG.NOME_GIOCO;
  $("parola-obiettivo").textContent = OBIETTIVO;
  costruisciTastiera();
  avviaGiorno();
  if (partita.finita) setTimeout(mostraVittoria, 400);
  else {
    let visto = null;
    try { visto = localStorage.getItem(CHIAVE_VISTO_REGOLE); } catch (e) { /* niente */ }
    if (!visto) mostraRegole();
  }

  // utile per prove dalla console
  window.INDOVINELLA = { partenzaDelGiorno, percorsoMinimo, CANDIDATE, DISTANZA };
})();
