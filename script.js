// ============================================================
// CONFIGURAZIONE UNICA DEL SITO (modifica qui per tutte le pagine)
// ============================================================

// Inserisci qui l'ID del tuo Google Foglio condiviso ("Chiunque abbia il link"):
// è la parte tra "/d/" e "/edit" nell'indirizzo del foglio.
const ID_FOGLIO = "1DYRGLDr8Uni0cO-Hg5ZfJf1HJclJV8yKzUCPptCecz0";

// Link CSV del foglio "Home" di prova (usato solo se ID_FOGLIO è vuoto)
const URL_HOME = "https://docs.google.com/spreadsheets/d/e/2PACX-1vS5e8jPwFTlUONeCyyen9uVue9zfoWCD9Vb3sqh3Ky18BCTHFPmLsQTidqNJVFoNJ4E9KhP_6IUS5h5/pub?gid=0&single=true&output=csv";

// Impostazioni di sidebar e footer comuni a tutte le pagine
const CONFIG_SITO = {
  titoloHeader: "Ammar Morsy",
  sottotitoloSidebar: "Operatore Informatico",
  vociMenu: [
    { testo: "Home", href: "index.html", icona: "home" },
    { testo: "CV", href: "cv.html", icona: "cv" },
    { testo: "Stage", href: "stage.html", icona: "stage" },
    { testo: "Extra", href: "extra.html", icona: "extra" },
    { testo: "Gioco", href: "gioco.html", icona: "gioco" }
  ],
  contattiFooter: [
    "Indirizzo: ...",
    "Email: ammar.morsy@edu.immaginazioneelavoro.it",
    "Cellulare: +39 348421****"
  ],
  logoFooter: "img/logo.webp",
  logoAlt: "Logo Immaginazione e Lavoro"
};

// Render Markdown in Google Sheets content without injecting raw HTML.
function renderMarkdownInline(parent, source) {
  const pattern = /(\[[^\]]+\]\((?:https?:\/\/|mailto:)[^)]+\)|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|`[^`]+`|\*[^*\n]+\*|_[^_\n]+_)/g;
  const parts = String(source || "").split(pattern);

  parts.forEach(part => {
    if (!part) return;
    const link = part.match(/^\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^)]+)\)$/);
    if (link) {
      const anchor = document.createElement("a");
      anchor.href = link[2];
      anchor.textContent = link[1];
      if (/^https?:\/\//i.test(link[2])) {
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
      }
      parent.appendChild(anchor);
      return;
    }

    const formats = [
      [/^\*\*(.+)\*\*$/, "strong", 1],
      [/^__(.+)__$/, "strong", 1],
      [/^~~(.+)~~$/, "del", 2],
      [/^`(.+)`$/, "code", 1],
      [/^\*(.+)\*$/, "em", 1],
      [/^_(.+)_$/, "em", 1]
    ];
    const format = formats.find(([regex]) => regex.test(part));
    if (!format) {
      parent.appendChild(document.createTextNode(part));
      return;
    }
    const [, tag, capture] = format;
    const element = document.createElement(tag);
    element.textContent = part.match(format[0])[capture];
    parent.appendChild(element);
  });
}

function renderMarkdownUnsafe(target, source, inlineOnly = false) {
  if (!target) return;
  target.replaceChildren();
  const text = String(source || "").replace(/\r\n?/g, "\n");
  if (inlineOnly) {
    renderMarkdownInline(target, text);
    return;
  }

  const lines = text.split("\n");
  let paragraph = [];
  let list = null;
  let quote = [];
  let code = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const p = document.createElement("p");
    paragraph.forEach((line, index) => {
      if (index) p.appendChild(document.createElement("br"));
      renderMarkdownInline(p, line);
    });
    target.appendChild(p);
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    const ul = document.createElement(list.ordered ? "ol" : "ul");
    list.items.forEach(item => {
      const li = document.createElement("li");
      renderMarkdownInline(li, item);
      ul.appendChild(li);
    });
    target.appendChild(ul);
    list = null;
  };
  const flushQuote = () => {
    if (!quote.length) return;
    const blockquote = document.createElement("blockquote");
    const p = document.createElement("p");
    quote.forEach((line, index) => {
      if (index) p.appendChild(document.createElement("br"));
      renderMarkdownInline(p, line);
    });
    blockquote.appendChild(p);
    target.appendChild(blockquote);
    quote = [];
  };

  lines.forEach(line => {
    if (code) {
      if (/^\s*```/.test(line)) {
        const pre = document.createElement("pre");
        const codeEl = document.createElement("code");
        codeEl.textContent = code.join("\n");
        pre.appendChild(codeEl);
        target.appendChild(pre);
        code = null;
      } else {
        code.push(line);
      }
      return;
    }
    if (/^\s*```/.test(line)) {
      flushParagraph(); flushList(); flushQuote();
      code = [];
      return;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (!line.trim()) {
      flushParagraph(); flushList(); flushQuote();
      return;
    }
    if (heading) {
      flushParagraph(); flushList(); flushQuote();
      const h = document.createElement("h" + heading[1].length);
      renderMarkdownInline(h, heading[2]);
      target.appendChild(h);
      return;
    }
    if (/^\s*(---+|___+|\*\*\*+)\s*$/.test(line)) {
      flushParagraph(); flushList(); flushQuote();
      target.appendChild(document.createElement("hr"));
      return;
    }
    if (bullet || ordered) {
      flushParagraph(); flushQuote();
      const isOrdered = Boolean(ordered);
      if (list && list.ordered !== isOrdered) flushList();
      if (!list) list = { ordered: isOrdered, items: [] };
      list.items.push((bullet || ordered)[1]);
      return;
    }
    if (/^\s*&gt;\s?/.test(line) || /^\s*>\s?/.test(line)) {
      flushParagraph(); flushList();
      quote.push(line.replace(/^\s*>\s?/, ""));
      return;
    }
    flushList(); flushQuote();
    paragraph.push(line);
  });

  if (code) {
    const pre = document.createElement("pre");
    const codeEl = document.createElement("code");
    codeEl.textContent = code.join("\n");
    pre.appendChild(codeEl);
    target.appendChild(pre);
  }
  flushParagraph(); flushList(); flushQuote();
}

function renderMarkdown(target, source, inlineOnly = false) {
  try {
    renderMarkdownUnsafe(target, source, inlineOnly);
  } catch (errore) {
    if (target) target.textContent = String(source || "");
    console.error("Errore nel rendering Markdown; mostrato il testo semplice.", errore);
  }
}

// Inline page scripts (Stage, CV, Extra and Gioco) use the same renderer.
window.renderMarkdown = renderMarkdown;

// ============================================================
// SIDEBAR, FOOTER E NAVIGAZIONE CONDIVISA
// ============================================================

function creaIconaNav(tipo) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "nav-icona");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const percorsi = {
    home: ["M3 10.5L12 3l9 7.5", "M5 9.5V20h14V9.5"],
    cv: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M8 13h8", "M8 17h5"],
    stage: ["M2 7h20v14H2z", "M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"],
    extra: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M3 14h7v7H3z", "M14 14h7v7h-7z"],
    gioco: ["M6 4l14 8-14 8V4z"]
  };

  (percorsi[tipo] || percorsi.home).forEach(d => {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  });

  return svg;
}

function costruisciHeader() {
  const header = document.getElementById("site-header");
  if (!header) {
    return;
  }

  const percorso = window.location.pathname.split("/").pop() || "index.html";

  const barra = document.createElement("div");
  barra.className = "barra-laterale";

  const testa = document.createElement("div");
  testa.className = "sidebar-testa";

  // Marchio con monogramma in alto nella sidebar
  const marchio = document.createElement("a");
  marchio.className = "marchio";
  marchio.href = "index.html";

  const monogramma = document.createElement("span");
  monogramma.className = "marchio-monogramma";
  monogramma.setAttribute("aria-hidden", "true");
  monogramma.textContent = (CONFIG_SITO.titoloHeader || "A").charAt(0).toUpperCase();

  const testiMarchio = document.createElement("span");
  testiMarchio.className = "marchio-testo";

  const nome = document.createElement("span");
  nome.className = "marchio-nome";
  nome.textContent = CONFIG_SITO.titoloHeader;

  const ruolo = document.createElement("span");
  ruolo.className = "marchio-ruolo";
  ruolo.textContent = CONFIG_SITO.sottotitoloSidebar;

  testiMarchio.append(nome, ruolo);
  marchio.append(monogramma, testiMarchio);

  // Navigazione verticale (desktop) / dock inferiore (mobile)
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Menu principale");

  CONFIG_SITO.vociMenu.forEach((voce, indice) => {
    const link = document.createElement("a");
    link.href = voce.href;
    if (percorso === voce.href) {
      link.setAttribute("aria-current", "page");
    }

    const sx = document.createElement("span");
    sx.className = "nav-voce-sx";
    sx.appendChild(creaIconaNav(voce.icona));

    const etichetta = document.createElement("span");
    etichetta.textContent = voce.testo;
    sx.appendChild(etichetta);

    const tasto = document.createElement("span");
    tasto.className = "nav-tasto";
    tasto.textContent = String(indice + 1);

    link.append(sx, tasto);
    nav.appendChild(link);
  });

  testa.append(marchio, nav);

  const piede = document.createElement("div");
  piede.className = "sidebar-piede";
  piede.textContent = "Premi i tasti 1–5 per cambiare sezione velocemente.";

  barra.append(testa, piede);
  header.replaceChildren(barra);
}

function costruisciFooter() {
  const footer = document.getElementById("site-footer");
  if (!footer) {
    return;
  }

  const interno = document.createElement("div");
  interno.className = "footer-interno";

  const contatti = document.createElement("div");
  contatti.className = "footer-contatti";

  CONFIG_SITO.contattiFooter.forEach(riga => {
    const p = document.createElement("p");
    p.textContent = riga;
    contatti.appendChild(p);
  });

  const logo = document.createElement("img");
  logo.src = CONFIG_SITO.logoFooter;
  logo.alt = CONFIG_SITO.logoAlt;
  logo.addEventListener("error", () => {
    logo.hidden = true;
  });

  interno.append(contatti, logo);
  footer.replaceChildren(interno);
}

// Naviga verso una pagina interna con animazione fluida di uscita (funziona anche su Live Server)
function vaiAllaPagina(destinazione) {
  const corrente = window.location.pathname.split("/").pop() || "index.html";
  if (!destinazione || destinazione === corrente) {
    return;
  }

  const riduciMoto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const main = document.querySelector("main");
  if (!main || riduciMoto) {
    window.location.href = destinazione;
    return;
  }

  main.classList.add("pagina-esce");
  setTimeout(() => {
    window.location.href = destinazione;
  }, 160);
}

// Intercetta i link interni (.html) per animare il cambio pagina
function attivaTransizioniPagina() {
  document.addEventListener("click", evento => {
    if (evento.defaultPrevented || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) {
      return;
    }
    const link = evento.target.closest("a[href]");
    if (!link || link.target === "_blank") {
      return;
    }
    const href = link.getAttribute("href") || "";
    if (!href.endsWith(".html")) {
      return;
    }
    evento.preventDefault();
    vaiAllaPagina(href);
  });

  // Ripristina la visibilità se l'utente usa il tasto Indietro del browser
  window.addEventListener("pageshow", () => {
    const main = document.querySelector("main");
    if (main) {
      main.classList.remove("pagina-esce");
    }
  });
}

// Scorciatoie rapide da tastiera (tasti 1-5 per spostarsi tra le pagine)
function attivaScorciatoie() {
  document.addEventListener("keydown", evento => {
    if (evento.ctrlKey || evento.altKey || evento.metaKey) {
      return;
    }
    const tag = (evento.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea") {
      return;
    }
    const indice = Number(evento.key) - 1;
    if (indice >= 0 && indice < CONFIG_SITO.vociMenu.length) {
      vaiAllaPagina(CONFIG_SITO.vociMenu[indice].href);
    }
  });
}

// ============================================================
// FUNZIONI RIUTILIZZABILI PER GOOGLE FOGLI (CON PAPAPARSE)
// ============================================================

function urlTab(nomeTab) {
  if (!ID_FOGLIO) {
    return nomeTab === "Home" ? URL_HOME : "";
  }
  return "https://docs.google.com/spreadsheets/d/" + ID_FOGLIO
    + "/gviz/tq?tqx=out:csv&headers=1&sheet=" + encodeURIComponent(nomeTab);
}

// Parser CSV di riserva (usato solo se PapaParse non è raggiungibile offline)
function csvInMatrice(testo) {
  const righe = [];
  let riga = [];
  let cella = "";
  let traVirgolette = false;

  for (let i = 0; i < testo.length; i++) {
    const c = testo[i];
    if (c === '"') {
      if (traVirgolette && testo[i + 1] === '"') {
        cella += '"';
        i++;
      } else {
        traVirgolette = !traVirgolette;
      }
    } else if (c === "," && !traVirgolette) {
      riga.push(cella);
      cella = "";
    } else if (c === "\n" && !traVirgolette) {
      riga.push(cella);
      righe.push(riga);
      riga = [];
      cella = "";
    } else if (c !== "\r") {
      cella += c;
    }
  }

  if (cella !== "" || riga.length > 0) {
    riga.push(cella);
    righe.push(riga);
  }
  return righe;
}

// Legge un tab con intestazioni (Home, CV, Stage, Extra, Gioco)
async function leggiFoglio(url) {
  if (window.location.protocol === "file:") {
    throw new Error("FILE_PROTOCOL");
  }
  if (!url) {
    throw new Error("NO_SHEET_ID");
  }

  const risposta = await fetch(url);
  if (!risposta.ok) {
    throw new Error("Errore nel download: " + risposta.status);
  }
  const testo = await risposta.text();

  if (typeof Papa !== "undefined") {
    const risultato = Papa.parse(testo, {
      header: true,
      skipEmptyLines: true
    });
    return risultato.data.map(riga => {
      const pulita = {};
      Object.keys(riga).forEach(chiave => {
        pulita[chiave.trim()] = (riga[chiave] || "").trim();
      });
      return pulita;
    });
  }

  const righe = csvInMatrice(testo);
  if (righe.length === 0) {
    return [];
  }
  const intestazioni = righe[0].map(nome => nome.trim());
  const oggetti = [];
  for (let i = 1; i < righe.length; i++) {
    const obj = {};
    let almenoUno = false;
    intestazioni.forEach((nome, pos) => {
      const val = (righe[i][pos] || "").trim();
      obj[nome] = val;
      if (val !== "") {
        almenoUno = true;
      }
    });
    if (almenoUno) {
      oggetti.push(obj);
    }
  }
  return oggetti;
}

// Legge un tab senza intestazioni come matrice (tab "Livello" del gioco)
async function leggiGriglia(url) {
  if (window.location.protocol === "file:") {
    throw new Error("FILE_PROTOCOL");
  }
  if (!url) {
    throw new Error("NO_SHEET_ID");
  }

  const risposta = await fetch(url);
  if (!risposta.ok) {
    throw new Error("Errore nel download: " + risposta.status);
  }
  const testo = await risposta.text();

  if (typeof Papa !== "undefined") {
    const risultato = Papa.parse(testo, {
      header: false,
      skipEmptyLines: false
    });
    return risultato.data;
  }

  return csvInMatrice(testo);
}

function mostraErrore(messaggio) {
  const box = document.getElementById("messaggio-errore");
  if (!box) {
    return;
  }
  if (window.location.protocol === "file:") {
    box.textContent = "Hai aperto il file con doppio clic (file://): il browser blocca Google Fogli per sicurezza. Apri il sito con Live Server in VS Code (tasto destro su index.html -> Open with Live Server).";
  } else {
    box.textContent = messaggio;
  }
  box.hidden = false;
}

function creaImmagine(nomeFile, testoAlternativo) {
  const img = document.createElement("img");
  img.src = "img/" + nomeFile;
  img.alt = testoAlternativo || "";
  img.addEventListener("error", () => {
    img.hidden = true;
    const contenitore = img.parentElement;
    if (
      contenitore &&
      (contenitore.classList.contains("card-media") ||
        contenitore.classList.contains("stage-media"))
    ) {
      contenitore.hidden = true;
      if (contenitore.parentElement) {
        contenitore.parentElement.classList.add("senza-media");
      }
    }
  });
  return img;
}

// ============================================================
// RENDERING DELLA HOME (QUADRANTI CIRCOLARI + FASCE EDITORIALI)
// ============================================================

function creaQuadranteCompetenza(titolo, livello, indice) {
  const scheda = document.createElement("div");
  scheda.className = "quadrante-competenza";

  const wrap = document.createElement("div");
  wrap.className = "anello-wrap";
  wrap.setAttribute("role", "img");
  wrap.setAttribute("aria-label", titolo + ": " + livello + " su 100");

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "anello-svg");
  svg.setAttribute("viewBox", "0 0 100 100");

  const raggio = 42;
  const circonferenza = 2 * Math.PI * raggio;

  const traccia = document.createElementNS(ns, "circle");
  traccia.setAttribute("class", "anello-traccia");
  traccia.setAttribute("cx", "50");
  traccia.setAttribute("cy", "50");
  traccia.setAttribute("r", String(raggio));

  const progresso = document.createElementNS(ns, "circle");
  progresso.setAttribute("class", "anello-progresso");
  progresso.setAttribute("cx", "50");
  progresso.setAttribute("cy", "50");
  progresso.setAttribute("r", String(raggio));
  progresso.setAttribute("stroke-dasharray", String(circonferenza));
  progresso.setAttribute("stroke-dashoffset", String(circonferenza));

  svg.append(traccia, progresso);

  const valore = document.createElement("span");
  valore.className = "anello-valore";
  valore.textContent = livello + "%";

  wrap.append(svg, valore);

  const nome = document.createElement("span");
  nome.className = "quadrante-nome";
  renderMarkdown(nome, titolo, true);

  scheda.append(wrap, nome);

  // Animazione fluida dell'arco SVG
  const offsetFinale = circonferenza * (1 - livello / 100);
  setTimeout(() => {
    progresso.style.strokeDashoffset = String(offsetFinale);
  }, 80 + indice * 80);

  return scheda;
}

function mostraHome(dati) {
  const pres = dati.find(r => r.sezione === "presentazione");
  if (pres) {
    renderMarkdown(document.getElementById("nome"), pres.titolo || "", true);
    renderMarkdown(document.getElementById("qualifica"), pres.sottotitolo || "", true);
    renderMarkdown(document.getElementById("testo"), pres.testo || "");

    const foto = document.getElementById("foto");
    const sezionePres = document.getElementById("presentazione");
    if (pres.immagine) {
      foto.src = "img/" + pres.immagine;
      foto.hidden = false;
      foto.addEventListener("error", () => {
        foto.hidden = true;
        sezionePres.classList.add("senza-foto");
      });
    } else {
      foto.hidden = true;
      sezionePres.classList.add("senza-foto");
    }
  }

  // Competenze: quadranti circolari SVG
  const righeCompetenze = dati.filter(r => r.sezione === "competenza");
  const contenitoreCompetenze = document.getElementById("lista-competenze");
  const conteggioCompetenze = document.getElementById("conteggio-competenze");
  if (conteggioCompetenze) {
    conteggioCompetenze.textContent = righeCompetenze.length + " voci";
  }

  righeCompetenze.forEach((c, indice) => {
    const livello = Math.max(0, Math.min(100, Number(c.livello) || 0));
    contenitoreCompetenze.appendChild(
      creaQuadranteCompetenza(c.titolo || "", livello, indice)
    );
  });

  // Passioni: fasce editoriali orizzontali alternate
  const righePassioni = dati.filter(r => r.sezione === "passione");
  const contenitorePassioni = document.getElementById("lista-passioni");
  const conteggioPassioni = document.getElementById("conteggio-passioni");
  if (conteggioPassioni) {
    conteggioPassioni.textContent = righePassioni.length + " voci";
  }

  righePassioni.forEach(p => {
    const fascia = document.createElement("article");
    fascia.className = "passione-fascia";

    if (p.immagine) {
      const cornice = document.createElement("div");
      cornice.className = "card-media";
      cornice.appendChild(creaImmagine(p.immagine, p.titolo));
      fascia.appendChild(cornice);
    } else {
      fascia.classList.add("senza-media");
    }

    const contenuto = document.createElement("div");
    contenuto.className = "passione-contenuto";

    if (p.titolo) {
      const titolo = document.createElement("h3");
      renderMarkdown(titolo, p.titolo, true);
      contenuto.appendChild(titolo);
    }

    if (p.testo) {
      const descrizione = document.createElement("div");
      renderMarkdown(descrizione, p.testo);
      contenuto.appendChild(descrizione);
    }

    fascia.appendChild(contenuto);
    contenitorePassioni.appendChild(fascia);
  });
}

async function avviaHome() {
  if (!document.getElementById("presentazione")) {
    return;
  }
  try {
    const dati = await leggiFoglio(urlTab("Home"));
    mostraHome(dati);
  } catch (errore) {
    mostraErrore("Non riesco a caricare i contenuti della Home. Controlla che il foglio Google sia condiviso.");
    console.error(errore);
  }
}

costruisciHeader();
costruisciFooter();
attivaTransizioniPagina();
attivaScorciatoie();
avviaHome();
