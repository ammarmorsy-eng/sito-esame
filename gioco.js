// ============================================================
// MINIGIOCO PLATFORM — Estetica Paper-Craft + Livello 1 e 2
// Legge i tab "Gioco", "Livello" e (se presente) "Livello2"
// ============================================================

const CASELLA = 32;
const LARGHEZZA_GIOCATORE = 22;
const ALTEZZA_GIOCATORE = 28;
const VELOCITA_CADUTA_MAX = 16;
const PASSO_FISSO = 1000 / 60; // 60 aggiornamenti fissi al secondo

// Valori di riserva se una riga del tab "Gioco" manca o è vuota
const IMPOSTAZIONI_BASE = {
  titolo: "Salto Smeraldo",
  istruzioni: "Usa le frecce (o A/D) per muoverti e Spazio (o W / freccia su) per saltare. Supera entrambi i livelli!",
  sfondo: "#071211",
  giocatore: "#5EEAD4",
  piattaforme: "#183430",
  monete: "#FBBF24",
  ostacoli: "#F87171",
  bandiera: "#A78BFA",
  velocita: 4,
  salto: 12,
  gravita: 6,
  vite: 3,
  personaggio: ""
};

// Livello 1 di riserva (usato solo se ID_FOGLIO è vuoto o il foglio non risponde)
const LIVELLO_1_BASE = [
  "########################",
  "#          F           #",
  "#       #######        #",
  "#  o               o   #",
  "# ####           ####  #",
  "#        o   o         #",
  "#      #########       #",
  "#   o      ^      o    #",
  "# #####         #####  #",
  "#   o      o      o    #",
  "# o  ^^   ###   ^^  P  #",
  "########################"
].map(riga => riga.split(""));

// Livello 2 di riserva (usato se il tab "Livello2" non esiste ancora nel foglio)
const LIVELLO_2_BASE = [
  "########################",
  "#                      #",
  "# P   o           o  F #",
  "#####            ##### #",
  "#           oo         #",
  "#          #####       #",
  "#   oo           oo    #",
  "#  #####        #####  #",
  "#         o  o         #",
  "#  o    ######    o    #",
  "#     ^^      ^^    o  #",
  "########################"
].map(riga => riga.split(""));

// Stato globale del gioco
let impostazioni = { ...IMPOSTAZIONI_BASE };
let livelli = []; // Array di matrici [livello1, livello2]
let indiceLivello = 0;

let griglia = [];
let righeLivello = 0;
let colonneLivello = 0;
let partenza = { x: CASELLA, y: CASELLA };
let bandiera = null;
let moneteIniziali = [];
let monete = [];
let spuntoni = [];
let particelle = [];
let testiFluttuanti = [];
let scia = [];

let giocatore = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  aTerra: false,
  direzione: 1,
  scalaX: 1,
  scalaY: 1,
  lampiDanno: 0
};

let vite = 3;
let monetePrese = 0;
let moneteTotaliRun = 0;
let moneteDisponibiliRun = 0;
let statoPartita = "gioco"; // "gioco", "livello_ok", "vinto", "perso"
let tick = 0;
let tremore = 0;

let immaginePersonaggio = null;
let immaginePronta = false;

let audioAttivo = true;
let audioCtx = null;

const tasti = {
  sinistra: false,
  destra: false,
  salto: false
};

const canvas = document.getElementById("canvas-gioco");
const ctx = canvas.getContext("2d");

let ultimoTempo = 0;
let accumulatore = 0;

// ============================================================
// EFFETTI SONORI LEGGERI (WEB AUDIO API, ZERO LIBRERIE)
// ============================================================

function suonaTono(freqInizio, freqFine, durata, tipo, volume) {
  if (!audioAttivo) {
    return;
  }
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) {
        return;
      }
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const adesso = audioCtx.currentTime;

    osc.type = tipo || "triangle";
    osc.frequency.setValueAtTime(freqInizio, adesso);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqFine), adesso + durata);

    gain.gain.setValueAtTime(volume || 0.08, adesso);
    gain.gain.exponentialRampToValueAtTime(0.001, adesso + durata);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(adesso);
    osc.stop(adesso + durata);
  } catch (_) {
    // Ignora se l'audio non è disponibile
  }
}

function suonaFanfara(finale) {
  suonaTono(523, 659, 0.12, "triangle", 0.08);
  setTimeout(() => suonaTono(659, 784, 0.14, "triangle", 0.08), 110);
  if (finale) {
    setTimeout(() => suonaTono(784, 1046, 0.24, "triangle", 0.09), 220);
  }
}

// ============================================================
// LETTURA IMPOSTAZIONI E LIVELLI DAL GOOGLE FOGLIO
// ============================================================

function applicaImpostazioni(righe) {
  const nuove = { ...IMPOSTAZIONI_BASE };
  const campiNumerici = ["velocita", "salto", "gravita", "vite"];

  righe.forEach(riga => {
    const chiave = (riga.impostazione || "").trim().toLowerCase();
    const valore = (riga.valore || "").trim();
    if (!chiave || !valore || !(chiave in nuove)) {
      return;
    }

    if (campiNumerici.includes(chiave)) {
      const numero = Number(valore);
      if (!Number.isNaN(numero) && numero > 0) {
        nuove[chiave] = numero;
      }
    } else {
      nuove[chiave] = valore;
    }
  });

  return nuove;
}

function caricaImmaginePersonaggio(nomeFile) {
  immaginePersonaggio = null;
  immaginePronta = false;
  if (!nomeFile) {
    return;
  }

  const img = new Image();
  img.addEventListener("load", () => {
    immaginePersonaggio = img;
    immaginePronta = true;
  });
  img.addEventListener("error", () => {
    immaginePersonaggio = null;
    immaginePronta = false;
  });
  img.src = "img/" + nomeFile;
}

// Controlla che una matrice letta dal foglio sia davvero un livello valido
function matriceValida(matrice) {
  if (!Array.isArray(matrice) || matrice.length < 4) {
    return false;
  }
  let haMuro = false;
  let haPartenza = false;
  let haBandiera = false;

  for (let r = 0; r < matrice.length; r++) {
    const riga = matrice[r];
    if (!Array.isArray(riga)) {
      continue;
    }
    for (let c = 0; c < riga.length; c++) {
      const s = (riga[c] || "").trim().toLowerCase();
      if (s === "#") haMuro = true;
      if (s === "p") haPartenza = true;
      if (s === "f") haBandiera = true;
    }
  }
  return haMuro && haPartenza && haBandiera;
}

function normalizzaMatrice(matrice) {
  const righePulite = matrice.filter(riga =>
    Array.isArray(riga) && riga.some(cella => (cella || "").trim() !== "")
  );
  const maxColonne = Math.max(...righePulite.map(r => r.length));
  return righePulite.map(riga => {
    const nuova = [];
    for (let c = 0; c < maxColonne; c++) {
      nuova.push((riga[c] || "").trim().toLowerCase());
    }
    return nuova;
  });
}

function contaMoneteMatrice(matrice) {
  let totale = 0;
  matrice.forEach(riga => {
    riga.forEach(cella => {
      if (cella === "o") {
        totale++;
      }
    });
  });
  return totale;
}

function preparaLivello(matrice) {
  griglia = matrice.map(r => r.slice());
  righeLivello = griglia.length;
  colonneLivello = griglia[0].length;

  canvas.width = colonneLivello * CASELLA;
  canvas.height = righeLivello * CASELLA;

  partenza = {
    x: CASELLA + Math.floor((CASELLA - LARGHEZZA_GIOCATORE) / 2),
    y: (righeLivello - 2) * CASELLA + (CASELLA - ALTEZZA_GIOCATORE)
  };
  bandiera = null;
  moneteIniziali = [];
  spuntoni = [];

  for (let r = 0; r < righeLivello; r++) {
    for (let c = 0; c < colonneLivello; c++) {
      const simbolo = griglia[r][c];
      if (simbolo === "p") {
        partenza = {
          x: c * CASELLA + Math.floor((CASELLA - LARGHEZZA_GIOCATORE) / 2),
          y: r * CASELLA + (CASELLA - ALTEZZA_GIOCATORE)
        };
      } else if (simbolo === "o") {
        moneteIniziali.push({
          cx: c * CASELLA + CASELLA / 2,
          cy: r * CASELLA + CASELLA / 2,
          raggio: 8,
          presa: false
        });
      } else if (simbolo === "^") {
        spuntoni.push({
          x: c * CASELLA,
          y: r * CASELLA
        });
      } else if (simbolo === "f") {
        bandiera = {
          x: c * CASELLA,
          y: r * CASELLA
        };
      }
    }
  }
}

// ============================================================
// GESTIONE PARTITA, LIVELLI E STATO
// ============================================================

function aggiornaStatoTesto() {
  const statoEl = document.getElementById("stato");
  if (statoEl) {
    statoEl.textContent =
      "Livello " + (indiceLivello + 1) + " / " + livelli.length +
      "\nMonete: " + monetePrese + " / " + moneteIniziali.length +
      "   Vite: " + vite;
  }

  // Aggiorna i bottoni di selezione livello nel pannello
  document.querySelectorAll(".btn-livello").forEach(btn => {
    const idx = Number(btn.getAttribute("data-livello"));
    btn.classList.toggle("attivo", idx === indiceLivello);
    btn.setAttribute("aria-pressed", idx === indiceLivello ? "true" : "false");
  });
}

function posizionaAllaPartenza() {
  giocatore.x = partenza.x;
  giocatore.y = partenza.y;
  giocatore.vx = 0;
  giocatore.vy = 0;
  giocatore.aTerra = false;
  giocatore.scalaX = 1;
  giocatore.scalaY = 1;
  scia = [];
}

function caricaLivelloCorrente(resetVite) {
  preparaLivello(livelli[indiceLivello]);
  if (resetVite) {
    vite = impostazioni.vite;
    moneteTotaliRun = 0;
  }
  monetePrese = 0;
  statoPartita = "gioco";
  particelle = [];
  testiFluttuanti = [];
  tremore = 0;
  giocatore.lampiDanno = 0;
  monete = moneteIniziali.map(m => ({ ...m, presa: false }));
  posizionaAllaPartenza();
  aggiornaStatoTesto();
}

function riavviaPartita() {
  indiceLivello = 0;
  caricaLivelloCorrente(true);
}

function passaAlProssimoLivello() {
  if (indiceLivello + 1 < livelli.length) {
    indiceLivello++;
    caricaLivelloCorrente(false);
  } else {
    riavviaPartita();
  }
}

function creaParticelle(x, y, colore, quantita) {
  for (let i = 0; i < quantita; i++) {
    const angolo = Math.random() * Math.PI * 2;
    const vel = 1.2 + Math.random() * 2.8;
    particelle.push({
      x: x,
      y: y,
      vx: Math.cos(angolo) * vel,
      vy: Math.sin(angolo) * vel - 1.3,
      vita: 18 + Math.floor(Math.random() * 14),
      vitaMax: 32,
      colore: colore,
      lato: 3 + Math.random() * 3.5,
      angolo: Math.random() * Math.PI
    });
  }
}

function creaTestoFluttuante(x, y, testo, colore) {
  testiFluttuanti.push({
    x: x,
    y: y,
    testo: testo,
    colore: colore,
    vita: 32,
    vitaMax: 32
  });
}

// ============================================================
// FISICA E COLLISIONI (PASSI DI AL MASSIMO 1 PIXEL)
// ============================================================

function casellaSolida(riga, colonna) {
  // Il bordo del livello è sempre solido anche se nel foglio manca qualche #
  if (riga < 0 || colonna < 0 || riga >= righeLivello || colonna >= colonneLivello) {
    return true;
  }
  return griglia[riga][colonna] === "#";
}

function toccaSolido(x, y) {
  const sinistra = Math.floor(x / CASELLA);
  const destra = Math.floor((x + LARGHEZZA_GIOCATORE - 1) / CASELLA);
  const alto = Math.floor(y / CASELLA);
  const basso = Math.floor((y + ALTEZZA_GIOCATORE - 1) / CASELLA);

  for (let r = alto; r <= basso; r++) {
    for (let c = sinistra; c <= destra; c++) {
      if (casellaSolida(r, c)) {
        return true;
      }
    }
  }
  return false;
}

function rettangoliSovrapposti(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function aggiornaFisica() {
  tick++;

  if (tremore > 0) {
    tremore = Math.max(0, tremore - 0.6);
  }
  if (giocatore.lampiDanno > 0) {
    giocatore.lampiDanno--;
  }

  for (let i = particelle.length - 1; i >= 0; i--) {
    const p = particelle[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.14;
    p.angolo += 0.12;
    p.vita--;
    if (p.vita <= 0) {
      particelle.splice(i, 1);
    }
  }

  for (let i = testiFluttuanti.length - 1; i >= 0; i--) {
    const t = testiFluttuanti[i];
    t.y -= 0.7;
    t.vita--;
    if (t.vita <= 0) {
      testiFluttuanti.splice(i, 1);
    }
  }

  giocatore.scalaX += (1 - giocatore.scalaX) * 0.22;
  giocatore.scalaY += (1 - giocatore.scalaY) * 0.22;

  if (statoPartita !== "gioco") {
    return;
  }

  // Movimento orizzontale
  giocatore.vx = 0;
  if (tasti.sinistra) {
    giocatore.vx -= impostazioni.velocita;
    giocatore.direzione = -1;
  }
  if (tasti.destra) {
    giocatore.vx += impostazioni.velocita;
    giocatore.direzione = 1;
  }

  // Salto (solo se appoggiato a terra)
  if (tasti.salto && giocatore.aTerra) {
    giocatore.vy = -impostazioni.salto;
    giocatore.aTerra = false;
    giocatore.scalaX = 0.82;
    giocatore.scalaY = 1.2;
    creaParticelle(giocatore.x + LARGHEZZA_GIOCATORE / 2, giocatore.y + ALTEZZA_GIOCATORE, "rgba(11,18,33,0.22)", 5);
    suonaTono(260, 520, 0.11, "triangle", 0.07);
  }

  // Gravità (valore dal foglio diviso 10, caduta massima 16)
  giocatore.vy = Math.min(VELOCITA_CADUTA_MAX, giocatore.vy + impostazioni.gravita / 10);

  // 1) Spostamento orizzontale a passi di al massimo 1 pixel
  const passiX = Math.ceil(Math.abs(giocatore.vx));
  const passoX = passiX > 0 ? giocatore.vx / passiX : 0;
  for (let i = 0; i < passiX; i++) {
    const prossimoX = giocatore.x + passoX;
    if (!toccaSolido(prossimoX, giocatore.y)) {
      giocatore.x = prossimoX;
    } else {
      giocatore.vx = 0;
      break;
    }
  }

  // 2) Spostamento verticale a passi di al massimo 1 pixel
  const eraATerra = giocatore.aTerra;
  giocatore.aTerra = false;
  const passiY = Math.ceil(Math.abs(giocatore.vy));
  const passoY = passiY > 0 ? giocatore.vy / passiY : 0;
  for (let i = 0; i < passiY; i++) {
    const prossimoY = giocatore.y + passoY;
    if (!toccaSolido(giocatore.x, prossimoY)) {
      giocatore.y = prossimoY;
    } else {
      if (giocatore.vy > 0) {
        giocatore.aTerra = true;
        if (!eraATerra && giocatore.vy > 4) {
          giocatore.scalaX = 1.18;
          giocatore.scalaY = 0.84;
          creaParticelle(giocatore.x + LARGHEZZA_GIOCATORE / 2, giocatore.y + ALTEZZA_GIOCATORE, "rgba(11,18,33,0.18)", 4);
        }
      }
      giocatore.vy = 0;
      break;
    }
  }

  // Scia di carta dietro al personaggio
  if (Math.abs(giocatore.vx) > 0.5 || Math.abs(giocatore.vy) > 1.2) {
    scia.push({
      x: giocatore.x + LARGHEZZA_GIOCATORE / 2,
      y: giocatore.y + ALTEZZA_GIOCATORE * 0.6,
      vita: 9
    });
    if (scia.length > 9) {
      scia.shift();
    }
  }
  for (let i = scia.length - 1; i >= 0; i--) {
    scia[i].vita--;
    if (scia[i].vita <= 0) {
      scia.splice(i, 1);
    }
  }

  // Controllo raccolta monete
  for (let i = 0; i < monete.length; i++) {
    const m = monete[i];
    if (m.presa) {
      continue;
    }
    if (
      rettangoliSovrapposti(
        giocatore.x,
        giocatore.y,
        LARGHEZZA_GIOCATORE,
        ALTEZZA_GIOCATORE,
        m.cx - m.raggio,
        m.cy - m.raggio,
        m.raggio * 2,
        m.raggio * 2
      )
    ) {
      m.presa = true;
      monetePrese++;
      moneteTotaliRun++;
      aggiornaStatoTesto();
      creaParticelle(m.cx, m.cy, impostazioni.monete, 9);
      creaTestoFluttuante(m.cx, m.cy - 8, "+1", "#FEF3C7");
      suonaTono(660, 990, 0.12, "sine", 0.08);
    }
  }

  // Controllo ostacoli (parte bassa dello spuntone)
  for (let i = 0; i < spuntoni.length; i++) {
    const s = spuntoni[i];
    if (
      rettangoliSovrapposti(
        giocatore.x,
        giocatore.y,
        LARGHEZZA_GIOCATORE,
        ALTEZZA_GIOCATORE,
        s.x + 5,
        s.y + 14,
        CASELLA - 10,
        CASELLA - 14
      )
    ) {
      vite--;
      tremore = 8;
      giocatore.lampiDanno = 24;
      creaParticelle(giocatore.x + LARGHEZZA_GIOCATORE / 2, giocatore.y + ALTEZZA_GIOCATORE / 2, impostazioni.ostacoli, 14);
      suonaTono(220, 85, 0.22, "sawtooth", 0.08);

      if (vite <= 0) {
        vite = 0;
        statoPartita = "perso";
      } else {
        // Torna alla partenza mantenendo le monete già raccolte
        posizionaAllaPartenza();
      }
      aggiornaStatoTesto();
      return;
    }
  }

  // Controllo bandiera di arrivo
  if (
    bandiera &&
    rettangoliSovrapposti(
      giocatore.x,
      giocatore.y,
      LARGHEZZA_GIOCATORE,
      ALTEZZA_GIOCATORE,
      bandiera.x + 4,
      bandiera.y + 4,
      CASELLA - 8,
      CASELLA - 4
    )
  ) {
    creaParticelle(bandiera.x + CASELLA / 2, bandiera.y + CASELLA / 2, impostazioni.bandiera, 22);
    if (indiceLivello + 1 < livelli.length) {
      statoPartita = "livello_ok";
      suonaFanfara(false);
    } else {
      statoPartita = "vinto";
      suonaFanfara(true);
    }
  }
}

// ============================================================
// DISEGNO ESTETICA PAPER-CRAFT / DIORAMA ARCHITETTONICO
// ============================================================

function disegnaSfondo() {
  // Base dal colore impostato nel tab Gioco
  ctx.fillStyle = impostazioni.sfondo;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Griglia leggera notturna da foglio di progettazione
  ctx.strokeStyle = "rgba(148, 179, 255, 0.07)";
  ctx.lineWidth = 1;
  for (let x = CASELLA; x < canvas.width; x += CASELLA) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, canvas.height);
    ctx.stroke();
  }
  for (let y = CASELLA; y < canvas.height; y += CASELLA) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(canvas.width, y + 0.5);
    ctx.stroke();
  }

  // Piccole stelle discrete nel cielo mezzanotte
  const stelle = [
    [95, 58], [185, 92], [290, 48], [415, 76], [530, 52], [655, 84], [140, 130], [495, 118]
  ];
  stelle.forEach((stella, idx) => {
    const luce = 0.25 + Math.abs(Math.sin(tick * 0.03 + idx)) * 0.45;
    ctx.fillStyle = "rgba(226, 238, 255, " + luce.toFixed(2) + ")";
    ctx.beginPath();
    ctx.arc(stella[0], stella[1], idx % 2 === 0 ? 1.6 : 1.1, 0, Math.PI * 2);
    ctx.fill();
  });

  // Due strati di montagne origami ritagliate in parallasse
  const shift = (giocatore.x / Math.max(1, canvas.width)) * 22;

  ctx.fillStyle = "rgba(96, 165, 250, 0.09)";
  ctx.beginPath();
  ctx.moveTo(0, canvas.height);
  ctx.lineTo(0, canvas.height - 96);
  ctx.lineTo(130 - shift * 0.5, canvas.height - 154);
  ctx.lineTo(270 - shift * 0.5, canvas.height - 88);
  ctx.lineTo(430 - shift * 0.5, canvas.height - 168);
  ctx.lineTo(600 - shift * 0.5, canvas.height - 92);
  ctx.lineTo(canvas.width, canvas.height - 140);
  ctx.lineTo(canvas.width, canvas.height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(148, 179, 255, 0.13)";
  ctx.beginPath();
  ctx.moveTo(0, canvas.height);
  ctx.lineTo(0, canvas.height - 54);
  ctx.lineTo(180 - shift, canvas.height - 108);
  ctx.lineTo(350 - shift, canvas.height - 52);
  ctx.lineTo(540 - shift, canvas.height - 116);
  ctx.lineTo(canvas.width, canvas.height - 62);
  ctx.lineTo(canvas.width, canvas.height);
  ctx.closePath();
  ctx.fill();

  // Badge discreto del livello sullo sfondo in alto al centro
  ctx.save();
  ctx.fillStyle = "rgba(226, 238, 255, 0.32)";
  ctx.font = "700 12px 'IBM Plex Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText("LIVELLO 0" + (indiceLivello + 1), canvas.width / 2, CASELLA + 22);
  ctx.restore();
}

function disegnaPiattaforme() {
  // Passo 1: ombre portate da cartoncino ritagliato sotto ogni blocco
  ctx.fillStyle = "rgba(11, 18, 33, 0.16)";
  for (let r = 0; r < righeLivello; r++) {
    for (let c = 0; c < colonneLivello; c++) {
      if (griglia[r][c] !== "#") {
        continue;
      }
      ctx.beginPath();
      ctx.roundRect(c * CASELLA + 4, r * CASELLA + 5, CASELLA, CASELLA, 4);
      ctx.fill();
    }
  }

  // Passo 2: blocchi principali con piega luminosa e borchie sugli spigoli
  for (let r = 0; r < righeLivello; r++) {
    for (let c = 0; c < colonneLivello; c++) {
      if (griglia[r][c] !== "#") {
        continue;
      }
      const x = c * CASELLA;
      const y = r * CASELLA;
      const sopraLibero = r > 0 && griglia[r - 1][c] !== "#";

      ctx.fillStyle = impostazioni.piattaforme;
      ctx.beginPath();
      ctx.roundRect(x, y, CASELLA, CASELLA, sopraLibero ? [6, 6, 2, 2] : 2);
      ctx.fill();

      // Bordo superiore in rilievo carta
      if (sopraLibero) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
        ctx.fillRect(x + 2, y + 2, CASELLA - 4, 4);
      }

      // Linea di taglio sottile tra i blocchi
      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, CASELLA - 1, CASELLA - 1);
    }
  }
}

function disegnaMonete() {
  const oscillazione = Math.sin(tick * 0.08) * 2.4;
  const scalaOrizz = 0.62 + Math.abs(Math.cos(tick * 0.07)) * 0.38;

  monete.forEach(m => {
    if (m.presa) {
      return;
    }
    ctx.save();
    ctx.translate(m.cx, m.cy + oscillazione);

    // Ombra leggera
    ctx.fillStyle = "rgba(11, 18, 33, 0.14)";
    ctx.beginPath();
    ctx.ellipse(2, 10 - oscillazione * 0.4, 6 * scalaOrizz, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(scalaOrizz, 1);

    // Gemma/moneta sfaccettata paper-craft
    ctx.beginPath();
    ctx.arc(0, 0, m.raggio, 0, Math.PI * 2);
    ctx.fillStyle = impostazioni.monete;
    ctx.fill();

    // Rombo interno luminoso
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(0, 5);
    ctx.lineTo(-4.5, 0);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.fill();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(11, 18, 33, 0.25)";
    ctx.beginPath();
    ctx.arc(0, 0, m.raggio, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  });
}

function disegnaSpuntoni() {
  spuntoni.forEach(s => {
    for (let i = 0; i < 2; i++) {
      const bx = s.x + i * (CASELLA / 2);
      const by = s.y + CASELLA;
      const meta = CASELLA / 4;

      // Ombra origami
      ctx.beginPath();
      ctx.moveTo(bx + 4, by);
      ctx.lineTo(bx + meta + 3, s.y + 10);
      ctx.lineTo(bx + CASELLA / 2 + 2, by);
      ctx.closePath();
      ctx.fillStyle = "rgba(11, 18, 33, 0.16)";
      ctx.fill();

      // Triangolo principale
      ctx.beginPath();
      ctx.moveTo(bx + 1, by);
      ctx.lineTo(bx + meta, s.y + 7);
      ctx.lineTo(bx + CASELLA / 2 - 1, by);
      ctx.closePath();
      ctx.fillStyle = impostazioni.ostacoli;
      ctx.fill();

      // Piega chiara a sinistra
      ctx.beginPath();
      ctx.moveTo(bx + meta, s.y + 7);
      ctx.lineTo(bx + meta, by);
      ctx.lineTo(bx + 1, by);
      ctx.closePath();
      ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
      ctx.fill();
    }
  });
}

function disegnaBandiera() {
  if (!bandiera) {
    return;
  }
  const x = bandiera.x;
  const y = bandiera.y;
  const onda = Math.sin(tick * 0.11) * 2.8;

  // Alone morbido se tutte le monete del livello sono state raccolte
  if (moneteIniziali.length > 0 && monetePrese >= moneteIniziali.length) {
    ctx.save();
    ctx.globalAlpha = 0.22 + Math.sin(tick * 0.12) * 0.1;
    ctx.fillStyle = impostazioni.bandiera;
    ctx.beginPath();
    ctx.arc(x + 16, y + 14, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Piedistallo e asta
  ctx.fillStyle = "#0B1221";
  ctx.fillRect(x + 7, y + CASELLA - 4, 11, 4);
  ctx.fillStyle = "#334155";
  ctx.fillRect(x + 11, y + 3, 3, CASELLA - 7);

  // Pennant ondulato a coda di rondine
  ctx.beginPath();
  ctx.moveTo(x + 14, y + 4);
  ctx.quadraticCurveTo(x + 22, y + 5 + onda, x + 30, y + 8);
  ctx.lineTo(x + 25, y + 12 + onda * 0.4);
  ctx.lineTo(x + 30, y + 17);
  ctx.lineTo(x + 14, y + 18);
  ctx.closePath();
  ctx.fillStyle = impostazioni.bandiera;
  ctx.fill();
}

function disegnaGiocatore() {
  // Scia origami del mantello dietro al personaggio
  scia.forEach(punto => {
    const t = punto.vita / 9;
    ctx.save();
    ctx.globalAlpha = t * 0.28;
    ctx.fillStyle = impostazioni.giocatore;
    ctx.translate(punto.x, punto.y);
    ctx.rotate(Math.PI / 4);
    const lato = 4 + t * 5;
    ctx.fillRect(-lato / 2, -lato / 2, lato, lato);
    ctx.restore();
  });

  const cx = giocatore.x + LARGHEZZA_GIOCATORE / 2;
  const baseY = giocatore.y + ALTEZZA_GIOCATORE;

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(giocatore.scalaX, giocatore.scalaY);

  if (giocatore.lampiDanno > 0 && Math.floor(giocatore.lampiDanno / 3) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  if (immaginePronta && immaginePersonaggio) {
    if (giocatore.direzione < 0) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(
      immaginePersonaggio,
      -LARGHEZZA_GIOCATORE / 2,
      -ALTEZZA_GIOCATORE,
      LARGHEZZA_GIOCATORE,
      ALTEZZA_GIOCATORE
    );
  } else {
    const rx = -LARGHEZZA_GIOCATORE / 2;
    const ry = -ALTEZZA_GIOCATORE;

    // Ombra ritagliata
    ctx.fillStyle = "rgba(11, 18, 33, 0.18)";
    ctx.beginPath();
    ctx.roundRect(rx + 3, ry + 3, LARGHEZZA_GIOCATORE, ALTEZZA_GIOCATORE, [9, 9, 5, 5]);
    ctx.fill();

    // Mantellino che svolazza sul retro
    const sciarpaOnda = Math.sin(tick * 0.28) * 2.5;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.beginPath();
    if (giocatore.direzione > 0) {
      ctx.moveTo(rx + 2, ry + 13);
      ctx.lineTo(rx - 7, ry + 16 + sciarpaOnda);
      ctx.lineTo(rx - 4, ry + 22 + sciarpaOnda);
      ctx.lineTo(rx + 2, ry + 19);
    } else {
      ctx.moveTo(rx + LARGHEZZA_GIOCATORE - 2, ry + 13);
      ctx.lineTo(rx + LARGHEZZA_GIOCATORE + 7, ry + 16 + sciarpaOnda);
      ctx.lineTo(rx + LARGHEZZA_GIOCATORE + 4, ry + 22 + sciarpaOnda);
      ctx.lineTo(rx + LARGHEZZA_GIOCATORE - 2, ry + 19);
    }
    ctx.closePath();
    ctx.fill();

    // Corpo paper-hero 22x28
    ctx.fillStyle = impostazioni.giocatore;
    ctx.beginPath();
    ctx.roundRect(rx, ry, LARGHEZZA_GIOCATORE, ALTEZZA_GIOCATORE, [9, 9, 5, 5]);
    ctx.fill();

    // Fascia frontale chiara
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(rx + 2, ry + 2, LARGHEZZA_GIOCATORE - 4, 5);

    // Visiera / occhi espressivi
    const offsetOcchi = giocatore.direzione > 0 ? 3 : -3;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(offsetOcchi - 6, ry + 8, 13, 7, 3.5);
    ctx.fill();

    ctx.fillStyle = "#0B1221";
    const pupilla = giocatore.direzione > 0 ? 1.5 : -1.5;
    ctx.fillRect(offsetOcchi - 3.5 + pupilla, ry + 10, 2.4, 3.4);
    ctx.fillRect(offsetOcchi + 2 + pupilla, ry + 10, 2.4, 3.4);
  }

  ctx.restore();
}

function disegnaParticelle() {
  particelle.forEach(p => {
    const alpha = Math.max(0, p.vita / p.vitaMax);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angolo);
    ctx.fillStyle = p.colore;
    ctx.fillRect(-p.lato / 2, -p.lato / 2, p.lato, p.lato);
    ctx.restore();
  });

  testiFluttuanti.forEach(t => {
    const alpha = Math.max(0, t.vita / t.vitaMax);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = t.colore;
    ctx.font = "700 13px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(t.testo, t.x, t.y);
    ctx.restore();
  });
}

function disegnaMessaggioCentro(titolo, sottotitolo, coloreAccento) {
  ctx.save();
  ctx.fillStyle = "rgba(11, 18, 33, 0.68)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const boxW = Math.min(canvas.width - 32, 410);
  const boxH = 132;
  const bx = (canvas.width - boxW) / 2;
  const by = (canvas.height - boxH) / 2;

  // Ombra cartoncino
  ctx.fillStyle = "rgba(3, 7, 18, 0.55)";
  ctx.beginPath();
  ctx.roundRect(bx + 6, by + 6, boxW, boxH, 14);
  ctx.fill();

  ctx.fillStyle = "#0E1733";
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 14);
  ctx.fill();

  ctx.strokeStyle = coloreAccento;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#EEF3FF";
  ctx.font = "800 24px 'Bricolage Grotesque', system-ui, sans-serif";
  ctx.fillText(titolo, canvas.width / 2, by + 56);

  ctx.fillStyle = "#A3B6DE";
  ctx.font = "600 15px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(sottotitolo, canvas.width / 2, by + 92);
  ctx.restore();
}

function disegnaScena() {
  ctx.save();
  if (tremore > 0) {
    const dx = (Math.random() - 0.5) * tremore;
    const dy = (Math.random() - 0.5) * tremore;
    ctx.translate(dx, dy);
  }

  disegnaSfondo();
  disegnaPiattaforme();
  disegnaMonete();
  disegnaSpuntoni();
  disegnaBandiera();
  disegnaGiocatore();
  disegnaParticelle();

  ctx.restore();

  if (statoPartita === "perso") {
    disegnaMessaggioCentro("Game over", "Premi Invio per rigiocare", "#DC2626");
  } else if (statoPartita === "livello_ok") {
    disegnaMessaggioCentro(
      "Livello " + (indiceLivello + 1) + " completato!",
      "Premi Invio per passare al Livello " + (indiceLivello + 2),
      "#1B4DFF"
    );
  } else if (statoPartita === "vinto") {
    disegnaMessaggioCentro(
      "Hai vinto! Monete: " + moneteTotaliRun + " / " + moneteDisponibiliRun,
      "Premi Invio per rigiocare",
      "#009E73"
    );
  }
}

// ============================================================
// CICLO PRINCIPALE A 60 FPS FISSI
// ============================================================

function cicloGioco(tempoAttuale) {
  if (!ultimoTempo) {
    ultimoTempo = tempoAttuale;
  }
  const delta = Math.min(100, tempoAttuale - ultimoTempo);
  ultimoTempo = tempoAttuale;
  accumulatore += delta;

  while (accumulatore >= PASSO_FISSO) {
    aggiornaFisica();
    accumulatore -= PASSO_FISSO;
  }

  disegnaScena();
  requestAnimationFrame(cicloGioco);
}

// ============================================================
// INPUT TASTIERA, PULSANTI LIVELLO E CONTROLLI TOUCH
// ============================================================

function evidenziaTasto(nome, premuto) {
  const el = document.querySelector('.tasto-kbd[data-tasto="' + nome + '"]');
  if (el) {
    el.classList.toggle("premuto", premuto);
  }
}

function gestisciTastiera(evento, premuto) {
  const codice = evento.code;
  const chiave = evento.key.toLowerCase();

  if (codice === "ArrowLeft" || chiave === "a") {
    evento.preventDefault();
    tasti.sinistra = premuto;
    evidenziaTasto("sinistra", premuto);
  } else if (codice === "ArrowRight" || chiave === "d") {
    evento.preventDefault();
    tasti.destra = premuto;
    evidenziaTasto("destra", premuto);
  } else if (codice === "ArrowUp" || codice === "Space" || chiave === "w") {
    evento.preventDefault();
    tasti.salto = premuto;
    evidenziaTasto("salto", premuto);
  } else if (codice === "Enter") {
    evidenziaTasto("invio", premuto);
    if (premuto) {
      evento.preventDefault();
      if (statoPartita === "livello_ok") {
        passaAlProssimoLivello();
      } else {
        riavviaPartita();
      }
    }
  }
}

window.addEventListener("keydown", e => gestisciTastiera(e, true));
window.addEventListener("keyup", e => gestisciTastiera(e, false));
window.addEventListener("blur", () => {
  tasti.sinistra = false;
  tasti.destra = false;
  tasti.salto = false;
});

const btnAudio = document.getElementById("btn-audio");
if (btnAudio) {
  btnAudio.addEventListener("click", () => {
    audioAttivo = !audioAttivo;
    btnAudio.setAttribute("aria-pressed", audioAttivo ? "true" : "false");
    btnAudio.textContent = audioAttivo ? "AUDIO ON" : "AUDIO OFF";
  });
}

const btnRicomincia = document.getElementById("btn-ricomincia");
if (btnRicomincia) {
  btnRicomincia.addEventListener("click", () => {
    caricaLivelloCorrente(true);
    canvas.focus();
  });
}

document.querySelectorAll(".btn-livello").forEach(btn => {
  btn.addEventListener("click", () => {
    const idx = Number(btn.getAttribute("data-livello"));
    if (!Number.isNaN(idx) && idx >= 0 && idx < livelli.length) {
      indiceLivello = idx;
      caricaLivelloCorrente(false);
      canvas.focus();
    }
  });
});

// Controlli touch su smartphone
document.querySelectorAll(".btn-touch").forEach(btn => {
  const azione = btn.getAttribute("data-touch");
  if (!azione) {
    return;
  }
  const attiva = e => {
    e.preventDefault();
    tasti[azione] = true;
  };
  const disattiva = e => {
    e.preventDefault();
    tasti[azione] = false;
  };
  btn.addEventListener("touchstart", attiva, { passive: false });
  btn.addEventListener("touchend", disattiva, { passive: false });
  btn.addEventListener("touchcancel", disattiva, { passive: false });
  btn.addEventListener("mousedown", attiva);
  btn.addEventListener("mouseup", disattiva);
  btn.addEventListener("mouseleave", disattiva);
});

// ============================================================
// AVVIO DELLA PAGINA GIOCO (LIVELLO 1 + LIVELLO 2)
// ============================================================

async function avviaGioco() {
  let lvl1 = normalizzaMatrice(LIVELLO_1_BASE);
  let lvl2 = normalizzaMatrice(LIVELLO_2_BASE);

  try {
    if (ID_FOGLIO) {
      const [righeImpostazioni, matrice1] = await Promise.all([
        leggiFoglio(urlTab("Gioco")),
        leggiGriglia(urlTab("Livello"))
      ]);
      impostazioni = applicaImpostazioni(righeImpostazioni);
      if (matriceValida(matrice1)) {
        lvl1 = normalizzaMatrice(matrice1);
      }

      // Prova a caricare anche il tab opzionale "Livello2" dal foglio
      try {
        const matrice2 = await leggiGriglia(urlTab("Livello2"));
        if (matriceValida(matrice2)) {
          lvl2 = normalizzaMatrice(matrice2);
        }
      } catch (_) {
        // Se Livello2 non esiste nel foglio, usa il Livello 2 di riserva
      }
    }
  } catch (errore) {
    mostraErrore("Non riesco a caricare i tab Gioco e Livello dal foglio Google. Uso i livelli di prova.");
    console.error(errore);
  }

  livelli = [lvl1, lvl2];
  moneteDisponibiliRun = contaMoneteMatrice(lvl1) + contaMoneteMatrice(lvl2);

  // Mostra titolo e istruzioni con textContent
  const titoloEl = document.getElementById("gioco-titolo");
  const istruzioniEl = document.getElementById("gioco-istruzioni");
  if (titoloEl) {
    renderMarkdown(titoloEl, impostazioni.titolo, true);
  }
  if (istruzioniEl) {
    renderMarkdown(istruzioniEl, impostazioni.istruzioni);
  }

  caricaImmaginePersonaggio(impostazioni.personaggio);
  riavviaPartita();
  requestAnimationFrame(cicloGioco);
}

avviaGioco();
