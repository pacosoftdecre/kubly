'use strict'
// Kubly: dove ho messo le cose. Si lavora sul telefono (IndexedDB); la copia online è in cloud.js.

const TIPI = { spazio: ['Spazio', '🏠'], stanza: ['Stanza', '🛋️'], mobile: ['Mobile', '🗄️'], ripiano: ['Ripiano', '📚'], scatola: ['Scatola', '📦'] }
const CATEGORIE = ['Utensili', 'Elettronica e cavi', 'Collezioni', 'Casa e cucina', 'Abbigliamento', 'Documenti', 'Sport e tempo libero', 'Preziosi', 'Altro']
const PREFISSO = 'kubly:v1:'
const SOTTO = {
  Utensili: ['Chiavi esagonali', 'Chiavi inglesi', 'Cacciaviti', 'Pinze', 'Martelli', 'Seghe e lame', 'Lime e raspe', 'Scalpelli e sgorbie', 'Pialle', 'Trapani e punte', 'Strumenti di misura'],
  'Elettronica e cavi': ['Cavi audio', 'Connettori audio', 'Cavi computer', 'Adattatori computer', 'Cavi video', 'Alimentatori e caricatori'],
}
// Proposta dal nome: la conferma sempre chi usa l’app.
const INDIZI = {
  Utensili: [[/esagonal|brugol/, 'Chiavi esagonali'], [/cacciavit|giravit/, 'Cacciaviti'], [/pinz|tronches/, 'Pinze'], [/martell|mazzuol/, 'Martelli'], [/\bseg(a|he|hett)|saracc|serracoll|\blam[ae]\b/, 'Seghe e lame'], [/\blim[ae]\b|rasp/, 'Lime e raspe'], [/scalpell|sgorbi/, 'Scalpelli e sgorbie'], [/piall/, 'Pialle'], [/trapan|\bpunt[ae]\b/, 'Trapani e punte'], [/\bchiav/, 'Chiavi inglesi'], [/\bmetro\b|calibro|\blivella/, 'Strumenti di misura']],
  'Elettronica e cavi': [[/^cavo.*(jack|xlr|rca|audio|microfon)/, 'Cavi audio'], [/jack|xlr|rca|audio/, 'Connettori audio'], [/bnc|hdmi|vga|video/, 'Cavi video'], [/^cavo.*(usb|ethernet|lan|rete)/, 'Cavi computer'], [/usb|ethernet|thunderbolt|lan\b/, 'Adattatori computer'], [/alimentat|caricat/, 'Alimentatori e caricatori']],
}

let db
let luoghi = []
let oggetti = []
let cestino = [] // cose eliminate, per eliminarle anche dalla copia online
let sbloccato = false
let scegliendoFile = false
let bozza = null // inserimento a 3 passi
let fotocamera = null

// ---------- archivio ----------
const promessa = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error) })

async function apri() {
  const req = indexedDB.open('kubly', 2)
  req.onupgradeneeded = () => {
    for (const nome of ['luoghi', 'oggetti', 'cestino']) {
      if (!req.result.objectStoreNames.contains(nome)) req.result.createObjectStore(nome, { keyPath: 'id' })
    }
  }
  db = await promessa(req)
  luoghi = await promessa(db.transaction('luoghi').objectStore('luoghi').getAll())
  oggetti = await promessa(db.transaction('oggetti').objectStore('oggetti').getAll())
  cestino = await promessa(db.transaction('cestino').objectStore('cestino').getAll())
}

function scrivi(tabella, azione) {
  return new Promise((ok, no) => {
    const t = db.transaction(tabella, 'readwrite')
    azione(t.objectStore(tabella))
    t.oncomplete = () => ok()
    t.onabort = t.onerror = () => { avvisa('Salvataggio non riuscito: memoria del telefono piena?'); no(t.error) }
  })
}

async function metti(tabella, lista, record) {
  await scrivi(tabella, (s) => s.put(record))
  const i = lista.findIndex((x) => x.id === record.id)
  if (i < 0) lista.push(record)
  else lista[i] = record
}

async function togli(tabella, lista, id) {
  await scrivi(tabella, (s) => s.delete(id))
  const i = lista.findIndex((x) => x.id === id)
  if (i >= 0) lista.splice(i, 1)
}

// salva/elimina sono le modifiche fatte qui: datate, e poi copiate online.
async function salva(tabella, lista, record) {
  await metti(tabella, lista, { ...record, mod: Date.now() })
  await togli('cestino', cestino, record.id)
  nuvola.presto()
}

async function elimina(tabella, lista, id) {
  await togli(tabella, lista, id)
  await metti('cestino', cestino, { id, mod: Date.now() })
  nuvola.presto()
}

// Una riga arrivata dalla copia online (se qui nel frattempo non è cambiata).
async function ricevi(r) {
  const qui = luogo(r.id) || oggetto(r.id) || cestino.find((c) => c.id === r.id)
  if (qui && (qui.mod || 0) >= r.aggiornato) return
  if (r.tipo === 'eliminato') {
    await togli('luoghi', luoghi, r.id)
    await togli('oggetti', oggetti, r.id)
    return metti('cestino', cestino, { id: r.id, mod: r.aggiornato })
  }
  await togli('cestino', cestino, r.id)
  await metti(r.tipo, r.tipo === 'luoghi' ? luoghi : oggetti, { ...r.dati, mod: r.aggiornato })
}

// Non ridisegnare sotto le dita di chi sta compilando.
function ridisegnaSeLibero() {
  const pagina = location.hash.split('/')[1] || ''
  if (['', 'altro', 'categorie', 'luogo', 'usi', 'oggetto'].includes(pagina) && !document.activeElement?.matches('input, textarea, select')) disegna()
}

const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

// ---------- dati ----------
const luogo = (id) => luoghi.find((l) => l.id === id)
const oggetto = (id) => oggetti.find((o) => o.id === id)
const percorso = (id) => {
  const giro = []
  for (let l = luogo(id); l && !giro.includes(l); l = luogo(l.genitore)) giro.unshift(l)
  return giro
}
const dove = (id) => percorso(id).map((l) => l.nome).join(' › ') || 'Senza posto'
const figli = (id) => luoghi.filter((l) => (l.genitore || null) === id).sort((a, b) => a.nome.localeCompare(b.nome))
const palesi = () => oggetti.filter((o) => !o.segreto).sort((a, b) => b.creato - a.creato)
const titolo = (o) => (o.quantita > 1 ? `${o.nome} × ${o.quantita}` : o.nome)
const piano = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const stessoNome = (nome, segreto) => oggetti.find((o) => o.segreto === segreto && piano(o.nome) === piano(nome.trim()))
const visibili = () => oggetti.filter((o) => sbloccato || !o.segreto)
const unici = (lista) => [...new Set(lista.filter(Boolean))]
const categorie = () => unici([...CATEGORIE, ...visibili().map((o) => o.categoria)])
const sottocategorie = (c) => unici([...(SOTTO[c] || []), ...visibili().filter((o) => o.categoria === c).map((o) => o.sottocategoria)])
const indizio = (o) => INDIZI[o.categoria]?.find(([re]) => re.test(piano(o.nome)))?.[1] || ''
const separa = (testo) => [...new Set(testo.split(',').map((t) => t.trim()).filter(Boolean))]

// ---------- pagina ----------
function h(tag, attributi, ...dentro) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attributi || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k in el && k !== 'list') el[k] = v
    else el.setAttribute(k, v)
  }
  el.append(...dentro.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false))
  return el
}

const $ = (id) => document.getElementById(id)
const vai = (rotta) => { location.hash = rotta }

function avvisa(testo) {
  const a = $('avviso')
  a.textContent = testo
  a.hidden = false
  clearTimeout(a.timer)
  a.timer = setTimeout(() => { a.hidden = true }, 3000)
}

function mostra(intestazione, contenuto, { indietro = true, azioni = [] } = {}) {
  $('testa').replaceChildren(
    ...[indietro && h('button', { className: 'icona', ariaLabel: 'Indietro', onclick: () => history.back() }, '←'),
      h('h1', null, intestazione), ...azioni].filter(Boolean))
  $('vista').replaceChildren(...[contenuto].flat(Infinity).filter(Boolean))
}

const campo = (nome, controllo) => h('label', null, nome, controllo)
const spunta = (nome, attivo, cambia) => h('label', { className: 'spunta' }, h('input', { type: 'checkbox', checked: attivo, onchange: (e) => cambia(e.target.checked) }), nome)
const scelta = (valori, attuale, cambia) => {
  const s = h('select', { onchange: (e) => cambia(e.target.value) }, valori.map(([v, t]) => h('option', { value: v }, t)))
  s.value = attuale
  return s
}
const tuttiILuoghi = () => [['', 'Senza posto'], ...luoghi.map((l) => [l.id, dove(l.id)]).sort((a, b) => a[1].localeCompare(b[1]))]
const miniatura = (foto, segno) => (foto ? h('img', { className: 'mini', src: foto, alt: '' }) : h('span', { className: 'mini' }, segno))
const ingrandisci = (foto) => h('img', {
  className: 'foto', src: foto, alt: 'Foto, tocca per ingrandire',
  onclick: () => {
    const grande = h('img', { className: 'intero', src: foto, alt: '', onclick: () => grande.remove() })
    document.body.append(grande)
  },
})

const rigaOggetto = (o) => h('a', { className: 'scheda', href: `#/oggetto/${o.id}` },
  miniatura(o.foto, '🔹'), h('div', null, h('b', null, titolo(o)), h('small', null, dove(o.posto))), o.preferito && h('span', null, '★'))

const rigaLuogo = (l) => {
  const n = palesi().filter((o) => percorso(o.posto).includes(l)).reduce((t, o) => t + o.quantita, 0)
  return h('a', { className: 'scheda', href: `#/luogo/${l.id}` },
    miniatura(l.foto, TIPI[l.tipo][1]), h('div', null, h('b', null, l.nome), h('small', null, `${TIPI[l.tipo][0]} · ${n} ${n === 1 ? 'pezzo' : 'pezzi'}`)), '›')
}

// Due tendine legate: cambiando categoria cambiano le sottocategorie.
function scegliCategoria(d) {
  const box = h('div')
  const NUOVA = '+'
  const chiedi = (cosa) => prompt(`Nome della nuova ${cosa}`)?.trim() || ''
  const ridisegna = () => {
    const cat = unici([...categorie(), d.categoria])
    const sotto = unici([...sottocategorie(d.categoria), d.sottocategoria])
    box.replaceChildren(
      campo('Categoria', scelta([...cat.map((c) => [c, c]), [NUOVA, '+ Nuova categoria…']], d.categoria, (v) => {
        const nuova = v === NUOVA ? chiedi('categoria') : v
        if (nuova && nuova !== d.categoria) { d.categoria = nuova; d.sottocategoria = '' }
        ridisegna()
      })),
      campo('Sottocategoria', scelta([['', 'Nessuna'], ...sotto.map((c) => [c, c]), [NUOVA, '+ Nuova sottocategoria…']], d.sottocategoria || '', (v) => {
        d.sottocategoria = v === NUOVA ? chiedi('sottocategoria') : v
        ridisegna()
      })))
  }
  ridisegna()
  return box
}

const campiUso = (d) => [
  campo('A cosa serve, in che occasione', h('textarea', { value: d.uso || '', rows: 3, placeholder: 'es. Tagliare tubi e barre di metallo', oninput: (e) => { d.uso = e.target.value } })),
  campo('Perché l’ho preso', h('textarea', { value: d.motivo || '', rows: 2, placeholder: 'es. Comprato per montare le mensole', oninput: (e) => { d.motivo = e.target.value } })),
]

// ---------- foto ----------
async function riduci(file) {
  const immagine = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, 1400 / Math.max(immagine.width, immagine.height))
  const tela = h('canvas', { width: Math.round(immagine.width * k), height: Math.round(immagine.height * k) })
  const c = tela.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, tela.width, tela.height)
  c.drawImage(immagine, 0, 0, tela.width, tela.height)
  return tela.toDataURL('image/jpeg', 0.82)
}

function tastoFoto(testo, usa, { macchina = false, molte = false } = {}) {
  const input = h('input', {
    type: 'file', accept: 'image/*', multiple: molte, hidden: true,
    onchange: async (e) => {
      scegliendoFile = false
      const foto = []
      for (const f of e.target.files) {
        try { foto.push(await riduci(f)) } catch { avvisa('Una foto non si apre: salto.') }
      }
      e.target.value = ''
      if (foto.length) usa(foto)
    },
  })
  if (macchina) input.setAttribute('capture', 'environment')
  return h('button', { type: 'button', onclick: () => { scegliendoFile = true; input.click() } }, testo, input)
}

// ---------- viste ----------
function home() {
  const elenco = h('div')
  const cerca = (testo) => {
    const vuote = ['dove', 'ho', 'messo', 'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'una']
    const parole = piano(testo).split(/[\s?]+/).filter((p) => p && !vuote.includes(p))
    if (!parole.length) {
      const preferiti = palesi().filter((o) => o.preferito)
      elenco.replaceChildren(...[
        preferiti.length && [h('h3', null, 'Preferiti'), preferiti.map(rigaOggetto)],
        h('h3', null, 'I miei spazi'), figli(null).map(rigaLuogo),
        h('button', { className: 'testo', onclick: () => vai('#/luogo-nuovo') }, '+ Nuovo spazio'),
        h('h3', null, 'Aggiunti di recente'), palesi().slice(0, 10).map(rigaOggetto),
        !palesi().length && h('p', null, 'Ancora nessun oggetto. Tocca + per aggiungere i primi.'),
      ].flat(Infinity).filter(Boolean))
      return
    }
    const trovati = palesi().filter((o) => {
      const t = piano([o.nome, o.dettagli, o.categoria, o.sottocategoria, o.uso, o.motivo, o.etichette.join(' '), dove(o.posto)].join(' '))
      return parole.every((p) => t.includes(p))
    })
    elenco.replaceChildren(h('h3', null, `${trovati.length} risultati`), ...trovati.map(rigaOggetto))
  }
  cerca('')
  mostra('Kubly', [avvisoCopia(), h('input', { type: 'search', placeholder: 'Dove ho messo il trapano?', ariaLabel: 'Cerca', oninput: (e) => cerca(e.target.value) }),
    h('button', { className: 'testo', onclick: () => vai('#/usi') }, '💡 Cerca per utilizzo'), elenco],
    { indietro: false, azioni: [h('button', { className: 'testo', onclick: () => vai('#/scansiona') }, 'Scansiona QR')] })
}

function vistaLuogo(id) {
  const l = luogo(id)
  if (!l) return vai('#/')
  const dentro = palesi().filter((o) => o.posto === id)
  const altri = palesi().filter((o) => o.posto !== id)
  const vuoto = !figli(id).length && !oggetti.some((o) => o.posto === id)
  mostra(l.nome, [
    avvisoCopia(),
    l.foto && ingrandisci(l.foto),
    h('p', null, `${TIPI[l.tipo][0]} · ${dove(id)}`),
    figli(id).length > 0 && [h('h3', null, 'Dentro ci sono'), figli(id).map(rigaLuogo)],
    h('h3', null, 'Oggetti'), dentro.map(rigaOggetto), !dentro.length && h('p', null, 'Nessun oggetto direttamente qui.'),
    h('div', { className: 'fila' },
      h('button', { className: 'pieno', onclick: () => { bozza = null; vai(`#/aggiungi/${id}`) } }, '+ Oggetti qui'),
      h('button', { onclick: () => vai(`#/luogo-nuovo/${id}`) }, '+ Posto qui dentro')),
    altri.length > 0 && campo('Metti qui un oggetto già salvato', scelta(
      [['', 'Scegli…'], ...altri.map((o) => [o.id, `${titolo(o)} (${dove(o.posto)})`])], '',
      async (v) => { if (v) { await salva('oggetti', oggetti, { ...oggetto(v), posto: id }); disegna() } })),
    vuoto && h('button', {
      className: 'testo pericolo', onclick: async () => {
        if (!confirm(`Eliminare «${l.nome}»?`)) return
        await elimina('luoghi', luoghi, id)
        vai(l.genitore ? `#/luogo/${l.genitore}` : '#/')
      },
    }, 'Elimina'),
  ], { azioni: [
    h('button', { className: 'testo', onclick: () => vai(`#/luogo-modifica/${id}`) }, 'Modifica'),
    h('button', { className: 'testo', onclick: () => vai(`#/qr/${id}`) }, 'QR'),
  ] })
}

function moduloLuogo(id, genitore) {
  const esistente = id && luogo(id)
  const predefinito = !genitore ? 'spazio' : ({ spazio: 'stanza', stanza: 'mobile', mobile: 'ripiano' }[luogo(genitore)?.tipo] || 'scatola')
  const d = esistente ? { ...esistente } : { id: nuovoId(), nome: '', tipo: predefinito, genitore: genitore || null, foto: null }
  // un posto non può finire dentro se stesso
  const possibili = tuttiILuoghi().filter(([v]) => !v || !percorso(v).some((l) => l.id === d.id))
  possibili[0] = ['', 'Nessuno (è uno spazio)']
  const anteprima = h('div', null, d.foto && h('img', { className: 'foto', src: d.foto, alt: '' }))
  const usa = ([f]) => { d.foto = f; anteprima.replaceChildren(h('img', { className: 'foto', src: f, alt: '' })) }
  mostra(esistente ? 'Modifica posto' : 'Nuovo posto', h('form', {
    onsubmit: async (e) => {
      e.preventDefault()
      d.nome = d.nome.trim()
      if (!d.nome) return
      await salva('luoghi', luoghi, d)
      history.back()
    },
  },
  campo('Nome', h('input', { value: d.nome, required: true, placeholder: 'es. Armadio camera', oninput: (e) => { d.nome = e.target.value } })),
  campo('Tipo', scelta(Object.entries(TIPI).map(([k, v]) => [k, v[0]]), d.tipo, (v) => { d.tipo = v })),
  campo('Si trova in', scelta(possibili, d.genitore || '', (v) => { d.genitore = v || null })),
  anteprima,
  h('div', { className: 'fila' }, tastoFoto('Scatta foto', usa, { macchina: true }), tastoFoto('Dalla galleria', usa)),
  h('div', { className: 'fila' }, h('button', { className: 'pieno' }, 'Salva'))))
}

// ---------- AI ----------
// La foto parte solo quando si tocca il tasto, e le proposte restano da controllare.
async function riduciPerAi(foto) {
  const immagine = await createImageBitmap(await (await fetch(foto)).blob())
  const k = Math.min(1, 1000 / Math.max(immagine.width, immagine.height))
  const tela = h('canvas', { width: Math.round(immagine.width * k), height: Math.round(immagine.height * k) })
  tela.getContext('2d').drawImage(immagine, 0, 0, tela.width, tela.height)
  return tela.toDataURL('image/jpeg', 0.8)
}

async function compilaConAi(righe) {
  const codice = localStorage.getItem('kubly-codice-ai') || prompt('Codice AI di Kubly')?.trim()
  if (!codice) return
  let fatte = 0
  for (const r of righe) {
    try {
      const risposta = await fetch('api/riconosci', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-kubly-codice': encodeURIComponent(codice) },
        body: JSON.stringify({ foto: r.foto ? await riduciPerAi(r.foto) : undefined, nome: r.nome, nota: r.dettagli }),
      })
      const dati = await risposta.json().catch(() => ({}))
      if (!risposta.ok) {
        if (risposta.status === 401) localStorage.removeItem('kubly-codice-ai')
        return avvisa(dati.errore || 'AI non disponibile')
      }
      localStorage.setItem('kubly-codice-ai', codice)
      r.nome ||= dati.nome
      if (r.categoria === 'Altro') { r.categoria = dati.categoria; r.sottocategoria = dati.sottocategoria || '' }
      r.etichette ||= dati.etichette.join(', ')
      r.dettagli ||= dati.dettagli
      r.uso ||= dati.uso || ''
      fatte++
    } catch { return avvisa('Serve la connessione per usare l’AI') }
  }
  avvisa(`Compilati: ${fatte}. Controlla i nomi.`)
}

// ---------- inserimento in 3 passi ----------
const rigaBozza = (foto = null) => ({ id: nuovoId(), nome: '', foto, quantita: 1, categoria: 'Altro', sottocategoria: '', etichette: '', dettagli: '', uso: '', motivo: '', preferito: false, somma: false, posto: undefined })

function aggiungi(postoIniziale, segreto) {
  bozza ||= { passo: 1, righe: [], posto: postoIniziale || '', segreto }
  const b = bozza
  const testa = (n, nome) => [
    h('div', { className: 'passi' }, [1, 2, 3].map((i) => h('i', { className: i <= n ? 'fatto' : '' }))),
    h('small', null, `Passo ${n} di 3 · ${nome}`)]
  const passo = (n) => { b.passo = n; disegna(); scrollTo(0, 0) }

  if (b.passo === 1) {
    const avanti = h('button', { className: 'pieno', onclick: () => passo(2) }, 'Avanti')
    const controlla = () => { avanti.disabled = !b.righe.length || b.righe.some((r) => !r.nome.trim()) }
    const conFoto = (foto) => { b.righe.push(...foto.map((f) => rigaBozza(f))); disegna() }
    controlla()
    mostra('Nuovi oggetti', [
      testa(1, 'Oggetti'), h('h2', null, 'Prepara i tuoi oggetti'), h('p', null, 'Aggiungi le foto, o parti da un nome. Il posto lo scegli dopo.'),
      h('div', { className: 'fila' }, tastoFoto('📷 Scatta', conFoto, { macchina: true }), tastoFoto('🖼 Galleria', conFoto, { molte: true })),
      h('button', { className: 'testo', onclick: () => { b.righe.push(rigaBozza()); disegna() } }, '+ Solo il nome'),
      !b.segreto && b.righe.some((r) => (r.foto || r.nome) && !r.uso) && [
        h('div', { className: 'fila' }, h('button', {
          onclick: async (e) => {
            e.target.disabled = true
            e.target.textContent = 'Un momento…'
            await compilaConAi(b.righe.filter((r) => (r.foto || r.nome) && !r.uso))
            if (bozza === b && b.passo === 1) disegna()
          },
        }, '✨ Compila con l’AI')),
        h('small', null, 'Foto e nomi vengono inviati ad Anthropic per catalogare gli oggetti.')],
      b.righe.length > 0 && h('h3', null, `${b.righe.length} da salvare`),
      b.righe.map((r) => h('div', { className: 'scheda' }, miniatura(r.foto, '🔹'),
        h('div', null, h('input', { value: r.nome, placeholder: 'Nome oggetto', ariaLabel: 'Nome oggetto', oninput: (e) => { r.nome = e.target.value; controlla() } })),
        h('button', { className: 'icona', ariaLabel: 'Togli', onclick: () => { b.righe.splice(b.righe.indexOf(r), 1); disegna() } }, '✕'))),
      h('div', { className: 'fila' }, avanti),
    ])
  } else if (b.passo === 2) {
    const titoloPasso = [testa(2, 'Posto'), h('h2', null, b.nuovo ? 'Nuovo contenitore' : 'Dove li metti?')]
    if (b.nuovo) {
      const n = b.nuovo
      mostra('Nuovi oggetti', [titoloPasso, h('form', {
        onsubmit: async (e) => {
          e.preventDefault()
          if (!n.nome.trim()) return
          e.submitter.disabled = true
          const l = { id: nuovoId(), nome: n.nome.trim(), tipo: n.tipo, genitore: n.genitore || null, foto: null }
          await salva('luoghi', luoghi, l)
          b.posto = l.id
          b.nuovo = null
          disegna()
        },
      },
      campo('Come si chiama', h('input', { value: n.nome, required: true, placeholder: 'es. Cassetta elettronica', ariaLabel: 'Nome del contenitore', oninput: (e) => { n.nome = e.target.value } })),
      campo('Che cos’è', scelta(Object.entries(TIPI).map(([k, v]) => [k, v[0]]), n.tipo, (v) => { n.tipo = v })),
      campo('Dove si trova', scelta([['', 'Da nessuna parte (è uno spazio)'], ...tuttiILuoghi().slice(1)], n.genitore, (v) => { n.genitore = v })),
      h('div', { className: 'fila' }, h('button', { type: 'button', onclick: () => { b.nuovo = null; disegna() } }, 'Annulla'),
        h('button', { className: 'pieno' }, 'Crea e scegli')))], { indietro: false })
      return
    }
    const voce = (id, segno, nome, sotto) => h('button', {
      className: `scheda${b.posto === id ? ' scelta' : ''}`, ariaPressed: String(b.posto === id),
      onclick: () => { const y = scrollY; b.posto = id; disegna(); scrollTo(0, y) },
    }, segno, h('div', null, h('b', null, nome), sotto && h('small', null, sotto)), h('span', null, b.posto === id ? '✓' : ''))
    mostra('Nuovi oggetti', [
      titoloPasso, h('p', null, 'Tocca il contenitore giusto, poi Avanti.'),
      h('button', {
        className: 'testo',
        onclick: () => {
          const spazio = percorso(b.posto)[0]?.id || figli(null)[0]?.id || ''
          b.nuovo = { nome: '', tipo: 'scatola', genitore: spazio }
          disegna()
          scrollTo(0, 0)
        },
      }, '+ Nuovo contenitore'),
      [...luoghi].sort((x, y) => dove(x.id).localeCompare(dove(y.id))).map((l) => voce(l.id, miniatura(l.foto, TIPI[l.tipo][1]), l.nome,
        percorso(l.genitore).length ? `in ${dove(l.genitore)}` : TIPI[l.tipo][0])),
      voce('', miniatura(null, '❔'), 'Senza posto', 'Lo decido dopo'),
      h('div', { className: 'fila' }, h('button', { onclick: () => passo(1) }, 'Indietro'),
        h('button', { className: 'pieno', onclick: () => passo(3) }, 'Avanti')),
    ], { indietro: false })
  } else {
    mostra('Nuovi oggetti', [
      testa(3, 'Riepilogo'), h('h2', null, 'Controlla e salva'),
      b.righe.map((r) => {
        const doppio = stessoNome(r.nome, b.segreto)
        return h('div', { className: 'scheda' }, h('div', null,
          r.foto && ingrandisci(r.foto),
          campo('Nome', h('input', { value: r.nome, oninput: (e) => { r.nome = e.target.value } })),
          doppio && spunta(`«${doppio.nome}» c’è già (${dove(doppio.posto)}): somma la quantità a quello`, r.somma, (v) => { r.somma = v }),
          campo('Posto', scelta(tuttiILuoghi(), r.posto ?? b.posto, (v) => { r.posto = v })),
          campo('Quantità', h('input', { type: 'number', min: 1, inputMode: 'numeric', value: r.quantita, oninput: (e) => { r.quantita = e.target.value } })),
          scegliCategoria(r),
          campo('Etichette, separate da virgola', h('input', { value: r.etichette, placeholder: 'Documenti, Viaggio', oninput: (e) => { r.etichette = e.target.value } })),
          campo('Descrizione', h('textarea', { value: r.dettagli, rows: 2, oninput: (e) => { r.dettagli = e.target.value } })),
          campiUso(r),
          spunta('★ Preferito', r.preferito, (v) => { r.preferito = v })))
      }),
      spunta('🔒 Sono preziosi (nascosti dietro il PIN)', b.segreto, (v) => { b.segreto = v; disegna() }),
      h('div', { className: 'fila' }, h('button', { onclick: () => passo(2) }, 'Indietro'),
        h('button', {
          className: 'pieno', onclick: async (e) => {
            if (b.righe.some((r) => !r.nome.trim())) return avvisa('Manca il nome di un oggetto.')
            e.target.disabled = true
            for (const r of b.righe) {
              const quantita = Math.max(1, Math.round(Number(r.quantita)) || 1)
              const doppio = r.somma && stessoNome(r.nome, b.segreto)
              await salva('oggetti', oggetti, doppio
                ? { ...doppio, quantita: doppio.quantita + quantita }
                : { id: r.id, nome: r.nome.trim(), foto: r.foto, quantita, categoria: r.categoria, sottocategoria: r.sottocategoria || indizio(r), etichette: separa(r.etichette), dettagli: r.dettagli, uso: r.uso, motivo: r.motivo, preferito: r.preferito, segreto: b.segreto, posto: r.posto ?? b.posto, creato: Date.now() })
            }
            avvisa(`Salvati: ${b.righe.length}`)
            const meta = b.segreto ? '#/preziosi' : b.posto ? `#/luogo/${b.posto}` : '#/'
            bozza = null
            location.replace(meta)
          },
        }, 'Salva tutto')),
    ], { indietro: false })
  }
}

// ---------- categorie ----------
const conta = (lista) => { const n = lista.reduce((t, o) => t + o.quantita, 0); return `${n} ${n === 1 ? 'pezzo' : 'pezzi'}` }

function vistaCategorie() {
  const piene = categorie().filter((c) => palesi().some((o) => o.categoria === c))
  mostra('Categorie', [
    !piene.length && h('p', null, 'Ancora nessun oggetto.'),
    piene.map((c) => {
      const lista = palesi().filter((o) => o.categoria === c)
      const sotto = unici(lista.map((o) => o.sottocategoria))
      return h('a', { className: 'scheda', href: `#/categorie/${encodeURIComponent(c)}` },
        h('div', null, h('b', null, c), h('small', null, unici([conta(lista), sotto.join(', ')]).join(' · '))), '›')
    }),
  ], { indietro: false })
}

function vistaCategoria(c) {
  const lista = palesi().filter((o) => o.categoria === c)
  const libere = lista.filter((o) => !o.sottocategoria)
  const scelte = new Map(libere.map((o) => [o.id, indizio(o)]))
  mostra(c, [
    unici(lista.map((o) => o.sottocategoria)).sort().map((s) => {
      const dentro = lista.filter((o) => o.sottocategoria === s)
      return [h('h3', null, `${s} · ${conta(dentro)}`), dentro.map(rigaOggetto)]
    }),
    libere.length > 0 && [
      h('h3', null, 'Da sistemare'),
      h('p', null, 'Controlla la sottocategoria proposta, poi salva.'),
      libere.map((o) => [rigaOggetto(o), scelta([['', 'Nessuna'], ...sottocategorie(c).map((s) => [s, s])], scelte.get(o.id), (v) => scelte.set(o.id, v))]),
      h('div', { className: 'fila' }, h('button', {
        className: 'pieno', onclick: async () => {
          for (const [id, s] of scelte) if (s) await salva('oggetti', oggetti, { ...oggetto(id), sottocategoria: s })
          disegna()
        },
      }, 'Salva sottocategorie')),
    ],
    !lista.length && h('p', null, 'Nessun oggetto in questa categoria.'),
  ])
}

// ---------- cerca per utilizzo ----------
function vistaUsi() {
  const vuote = ['devo', 'voglio', 'vorrei', 'posso', 'serve', 'cosa', 'qualcosa', 'per', 'con', 'che', 'una', 'uno', 'gli', 'del', 'della', 'dei', 'fare', 'come', 'quando', 'nel', 'nella', 'nei', 'sul', 'sulla', 'dal', 'dalla', 'alla', 'sono', 'mio', 'mia']
  const elenco = h('div')
  const simili = { ferro: 'metal', accia: 'metal' }
  const trova = (t, p) => t.includes(p) || (simili[p] && t.includes(simili[p]))
  const cerca = (testo) => {
    // Le prime lettere bastano: «tagliare» trova anche «taglio».
    const parole = piano(testo).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !vuote.includes(p)).map((p) => p.slice(0, 5))
    const testi = palesi().map((o) => [o, piano([o.uso, o.motivo, o.nome, o.sottocategoria, o.etichette.join(' ')].join(' '))])
    let trovati = testi.filter(([o, t]) => (parole.length ? parole.every((p) => trova(t, p)) : o.uso || o.motivo))
    const parziali = parole.length > 1 && !trovati.length
    if (parziali) trovati = testi.filter(([, t]) => parole.some((p) => trova(t, p)))
    const senza = palesi().filter((o) => !o.uso && !o.motivo)
    elenco.replaceChildren(...[
      h('h3', null, parole.length ? `${trovati.length} ${trovati.length === 1 ? 'risultato' : 'risultati'}${parziali ? ' (solo in parte)' : ''}` : 'Con un utilizzo scritto'),
      trovati.map(([o]) => [rigaOggetto(o), (o.uso || o.motivo) && h('p', null, o.uso || o.motivo)]),
      !parole.length && senza.length > 0 && [h('h3', null, `Da completare · ${senza.length}`), h('p', null, 'L’AI può scriverlo per te; per gli oggetti particolari apri Modifica e aiutala.'),
        h('div', { className: 'fila' }, h('button', {
          onclick: async (e) => {
            e.target.disabled = true
            e.target.textContent = 'Un momento…'
            const righe = senza.map((o) => ({ id: o.id, foto: o.foto, nome: o.nome, dettagli: o.dettagli, categoria: o.categoria, etichette: o.etichette.join(', '), uso: '' }))
            await compilaConAi(righe)
            for (const r of righe) if (r.uso) await salva('oggetti', oggetti, { ...oggetto(r.id), uso: r.uso })
            disegna()
          },
        }, '✨ Completa con l’AI')),
        senza.map(rigaOggetto)],
    ].flat(Infinity).filter(Boolean))
  }
  cerca('')
  mostra('A cosa ti serve?', [h('input', { type: 'search', placeholder: 'es. tagliare il ferro', ariaLabel: 'Cerca per utilizzo', oninput: (e) => cerca(e.target.value) }), elenco])
}

// ---------- scheda oggetto ----------
function vistaOggetto(id) {
  const o = oggetto(id)
  if (!o) return vai('#/')
  if (o.segreto && !sbloccato) return serratura()
  mostra('Dettagli', [
    o.foto && ingrandisci(o.foto),
    h('div', { className: 'fila' }, h('h2', null, titolo(o)),
      h('button', {
        className: 'icona', style: 'flex:none', ariaLabel: 'Preferito', ariaPressed: String(o.preferito),
        onclick: async () => { await salva('oggetti', oggetti, { ...o, preferito: !o.preferito }); disegna() },
      }, o.preferito ? '★' : '☆')),
    h('a', { className: 'scheda', href: o.posto ? `#/luogo/${o.posto}` : `#/modifica/${id}` }, h('div', null, h('small', null, 'Dove si trova'), dove(o.posto)), '›'),
    o.etichette.length > 0 && h('div', { className: 'scheda' }, h('div', null, h('small', null, 'Etichette'), h('div', { className: 'pillole' }, o.etichette.map((t) => h('span', null, t))))),
    h('div', { className: 'scheda' }, h('div', null, h('small', null, unici([o.categoria, o.sottocategoria]).join(' › ')), o.dettagli || 'Nessuna descrizione')),
    h('div', { className: 'scheda' }, h('div', null, h('small', null, 'A cosa serve'), o.uso || 'Non ancora scritto: tocca Modifica')),
    o.motivo && h('div', { className: 'scheda' }, h('div', null, h('small', null, 'Perché l’ho preso'), o.motivo)),
    h('button', {
      className: 'testo pericolo', onclick: async () => {
        if (!confirm(`Eliminare «${o.nome}»?`)) return
        await elimina('oggetti', oggetti, id)
        history.back()
      },
    }, 'Elimina oggetto'),
  ], { azioni: [
    h('button', { className: 'testo', onclick: () => vai(`#/modifica/${id}`) }, 'Modifica'),
    h('button', { className: 'testo', onclick: () => vai(`#/qr-oggetto/${id}`) }, 'QR'),
  ] })
}

function modificaOggetto(id) {
  if (!oggetto(id)) return vai('#/')
  if (oggetto(id).segreto && !sbloccato) return serratura()
  const d = { ...oggetto(id), testo: oggetto(id).etichette.join(', ') }
  const anteprima = h('div', null, d.foto && h('img', { className: 'foto', src: d.foto, alt: '' }))
  const usa = ([f]) => { d.foto = f; anteprima.replaceChildren(h('img', { className: 'foto', src: f, alt: '' })) }
  const usoAi = h('div', null, campiUso(d))
  mostra('Modifica', h('form', {
    onsubmit: async (e) => {
      e.preventDefault()
      const { testo, ...o } = d
      if (!o.nome.trim()) return
      await salva('oggetti', oggetti, { ...o, nome: o.nome.trim(), etichette: separa(testo), quantita: Math.max(1, Math.round(Number(o.quantita)) || 1) })
      history.back()
    },
  },
  anteprima,
  h('div', { className: 'fila' }, tastoFoto('Scatta foto', usa, { macchina: true }), tastoFoto('Dalla galleria', usa)),
  campo('Nome', h('input', { value: d.nome, required: true, oninput: (e) => { d.nome = e.target.value } })),
  campo('Posto', scelta(tuttiILuoghi(), d.posto, (v) => { d.posto = v })),
  campo('Quantità', h('input', { type: 'number', min: 1, value: d.quantita, oninput: (e) => { d.quantita = e.target.value } })),
  scegliCategoria(d),
  campo('Etichette, separate da virgola', h('input', { value: d.testo, oninput: (e) => { d.testo = e.target.value } })),
  campo('Descrizione', h('textarea', { value: d.dettagli, rows: 3, oninput: (e) => { d.dettagli = e.target.value } })),
  usoAi,
  h('button', {
    type: 'button', onclick: async () => {
      // L'AI riempie solo i campi vuoti: quello che hai scritto tu resta.
      const r = { foto: d.foto, nome: d.nome, categoria: d.categoria, sottocategoria: d.sottocategoria, etichette: d.testo, dettagli: d.dettagli, uso: d.uso }
      await compilaConAi([r])
      d.uso = r.uso
      usoAi.replaceChildren(...campiUso(d))
    },
  }, '✨ Chiedi all’AI a cosa serve'),
  h('small', null, 'Se è un oggetto particolare, scrivi prima nella Descrizione che cos’è.'),
  spunta('🔒 Oggetto prezioso', d.segreto, (v) => { d.segreto = v }),
  h('div', { className: 'fila' }, h('button', { className: 'pieno' }, 'Salva'))))
}

// ---------- QR: prima l'anteprima, si corregge, poi parte ----------
function disegnaEtichetta(codice, nome) {
  const qr = qrcode(0, 'M')
  qr.addData(codice)
  qr.make()
  const tela = h('canvas', { width: 600, height: 720 })
  const c = tela.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 600, 720)
  c.fillStyle = '#000'
  const n = qr.getModuleCount()
  const passo = Math.floor(520 / n)
  const x0 = (600 - passo * n) / 2
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) c.fillRect(x0 + k * passo, 40 + r * passo, passo, passo)
  c.textAlign = 'center'
  let corpo = 56
  do { c.font = `bold ${corpo}px system-ui, sans-serif`; corpo -= 2 } while (c.measureText(nome).width > 560 && corpo > 28)
  c.fillText(nome, 300, 630, 560)
  c.font = '30px system-ui, sans-serif'
  c.fillText('Kubly', 300, 686)
  return tela.toDataURL('image/png')
}

function vistaQr(tipo, id) {
  const cosa = tipo === 'o' ? oggetto(id) : luogo(id)
  if (!cosa) return vai('#/')
  if (cosa.segreto && !sbloccato) return serratura()
  const codice = `${PREFISSO}${tipo}:${id}`
  let testo = cosa.nome
  const immagine = h('img', { className: 'etichetta', src: disegnaEtichetta(codice, testo), alt: 'Anteprima etichetta' })
  mostra('Etichetta QR', [
    immagine,
    campo('Testo sull’etichetta', h('input', { value: testo, oninput: (e) => { testo = e.target.value; immagine.src = disegnaEtichetta(codice, testo) } })),
    h('div', { className: 'codice' }, codice),
    h('div', { className: 'fila' },
      h('button', { onclick: async () => { try { await navigator.clipboard.writeText(codice); avvisa('Codice copiato') } catch { avvisa('Copia non riuscita') } } }, 'Copia codice'),
      h('button', {
        className: 'pieno', onclick: async () => {
          const file = new File([await (await fetch(immagine.src)).blob()], 'etichetta.png', { type: 'image/png' })
          if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file] }).catch(() => {})
          else h('a', { href: immagine.src, download: 'etichetta.png' }).click()
        },
      }, 'Condividi')),
    h('div', { className: 'fila' }, h('button', { onclick: () => print() }, 'Stampa'), h('button', { onclick: () => history.back() }, 'Ho finito')),
  ])
}

function apriCodice(codice) {
  const m = codice.trim().match(/^kubly:v1:([lo]):([a-z0-9]+)$/)
  if (!m || !(m[1] === 'o' ? oggetto(m[2]) : luogo(m[2]))) return avvisa('Codice non riconosciuto su questo telefono.')
  location.replace(m[1] === 'o' ? `#/oggetto/${m[2]}` : `#/luogo/${m[2]}`)
}

function spegni() {
  fotocamera?.getTracks().forEach((t) => t.stop())
  fotocamera = null
}

async function scansiona() {
  const video = h('video', { muted: true, autoplay: true, playsInline: true })
  const stato = h('p', null, 'Inquadra il QR di un’etichetta Kubly.')
  const scritto = h('input', { placeholder: 'kubly:v1:…', ariaLabel: 'Codice' })
  mostra('Scansiona', [video, stato, campo('Oppure incolla il codice', scritto), h('button', { onclick: () => apriCodice(scritto.value) }, 'Apri')])
  try {
    const flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    if (location.hash !== '#/scansiona') return flusso.getTracks().forEach((t) => t.stop())
    fotocamera = flusso
    video.srcObject = flusso
  } catch {
    stato.textContent = 'Fotocamera non disponibile: consenti l’accesso, o incolla il codice.'
    return
  }
  const tela = h('canvas')
  const leggi = () => {
    if (!fotocamera || !video.isConnected) return
    if (video.videoWidth) {
      tela.width = video.videoWidth
      tela.height = video.videoHeight
      const c = tela.getContext('2d', { willReadFrequently: true })
      c.drawImage(video, 0, 0)
      const letto = jsQR(c.getImageData(0, 0, tela.width, tela.height).data, tela.width, tela.height)
      if (letto?.data.startsWith(PREFISSO)) { spegni(); return apriCodice(letto.data) }
    }
    setTimeout(leggi, 200)
  }
  leggi()
}

// ---------- preziosi ----------
async function impronta(pin) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`kubly:${pin}`))
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
}

function serratura() {
  const salvato = localStorage.getItem('kubly-pin')
  const pin = h('input', { type: 'password', inputMode: 'numeric', autocomplete: 'off', placeholder: 'PIN', ariaLabel: 'PIN', minLength: 4, required: true })
  mostra('Preziosi', h('form', {
    onsubmit: async (e) => {
      e.preventDefault()
      const x = await impronta(pin.value)
      if (salvato && x !== salvato) { pin.value = ''; return avvisa('PIN sbagliato') }
      if (!salvato) localStorage.setItem('kubly-pin', x)
      sbloccato = true
      disegna()
    },
  },
  h('p', null, salvato ? 'Scrivi il PIN per vedere gli oggetti preziosi.' : 'Scegli un PIN di almeno 4 cifre.'),
  pin, h('div', { className: 'fila' }, h('button', { className: 'pieno' }, salvato ? 'Sblocca' : 'Crea PIN')),
  h('p', null, 'Il PIN nasconde gli oggetti nell’app, non li cifra.')), { indietro: false })
}

function preziosi() {
  if (!sbloccato) return serratura()
  const lista = oggetti.filter((o) => o.segreto)
  mostra('Preziosi', [
    lista.map(rigaOggetto), !lista.length && h('p', null, 'Nessun oggetto prezioso.'),
    h('div', { className: 'fila' }, h('button', { className: 'pieno', onclick: () => { bozza = null; vai('#/aggiungi-prezioso') } }, '+ Aggiungi'),
      h('button', { onclick: () => { sbloccato = false; disegna() } }, 'Blocca')),
  ], { indietro: false })
}

// ---------- copia di sicurezza ----------
function altro() {
  const carica = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async (e) => {
      scegliendoFile = false
      try {
        const copia = JSON.parse(await e.target.files[0].text())
        const buoni = (l) => Array.isArray(l) && l.every((x) => typeof x.id === 'string' && typeof x.nome === 'string')
        if (!buoni(copia.luoghi) || !buoni(copia.oggetti) || !copia.luoghi.every((l) => TIPI[l.tipo]) || !copia.oggetti.every((o) => Array.isArray(o.etichette))) throw new Error('formato')
        if (copia.usi) {
          // File di soli utilizzi: riempie i campi vuoti e non tocca altro.
          const da = oggetti.filter((o) => !o.uso && typeof copia.usi[o.id] === 'string')
          if (!da.length) return avvisa('Nessun oggetto da completare.')
          if (!confirm(`Scrivere a cosa servono ${da.length} oggetti?`)) return
          for (const o of da) await salva('oggetti', oggetti, { ...o, uso: copia.usi[o.id] })
          avvisa(`Completati: ${da.length}`)
          return disegna()
        }
        if (!confirm(`Importare ${copia.oggetti.length} oggetti e ${copia.luoghi.length} posti? Quelli con lo stesso codice vengono sostituiti.`)) return
        for (const l of copia.luoghi) await salva('luoghi', luoghi, l)
        for (const o of copia.oggetti) await salva('oggetti', oggetti, o)
        avvisa('Copia importata')
      } catch { avvisa('File non valido') }
      e.target.value = ''
    },
  })
  mostra('Altro', [
    h('h3', null, 'Copia su file'),
    h('p', null, ultimaCopia() ? `Ultima copia: ${new Date(ultimaCopia()).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}` : 'Non hai ancora salvato nessuna copia.'),
    h('p', null, nuvola.chi() ? 'Una copia in più, da tenere dove vuoi. Contiene anche i preziosi, in chiaro.' : 'I dati stanno solo in questo telefono. Se togli l’icona, cancelli i dati del browser o cambi telefono si perdono: salva ogni tanto una copia. La copia contiene anche i preziosi, in chiaro.'),
    h('div', { className: 'fila' },
      h('button', { className: 'pieno', onclick: salvaCopia }, 'Salva copia'),
      h('button', { onclick: () => { scegliendoFile = true; carica.click() } }, 'Importa', carica)),
    sezioneAccount(),
    h('h3', null, 'Metti Kubly sulla schermata Home'),
    h('p', null, 'Prima di togliere l’icona salva sempre una copia: togliendola si cancellano i dati.'),
    h('p', null, 'iPhone (Safari): Condividi → «Aggiungi alla schermata Home». Android (Chrome): menu ⋮ → «Installa app».'),
  ], { indietro: false })
}

// ---------- salvataggio su file ----------
const ultimaCopia = () => Number(localStorage.getItem('kubly-copia')) || 0
const daSalvare = () => oggetti.length > 0 && (!ultimaCopia() || [...luoghi, ...oggetti, ...cestino].some((x) => (x.mod || 0) > ultimaCopia()))

async function salvaCopia() {
  if (oggetti.some((o) => o.segreto) && !sbloccato) { avvisa('Prima sblocca i Preziosi, poi salva la copia.'); return vai('#/preziosi') }
  const quando = Date.now()
  const d = new Date()
  const due = (n) => String(n).padStart(2, '0')
  const nome = `kubly-${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}-${due(d.getHours())}${due(d.getMinutes())}.json`
  const file = new File([JSON.stringify({ luoghi, oggetti })], nome, { type: 'application/json' })
  // Sull'iPhone si passa dal foglio «Condividi → Salva su File»; altrove si scarica.
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }) } catch (e) {
      if (e.name !== 'AbortError') avvisa('Salvataggio non riuscito')
      return
    }
  } else {
    const url = URL.createObjectURL(file)
    h('a', { href: url, download: nome }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  localStorage.setItem('kubly-copia', String(quando))
  disegna()
}

const avvisoCopia = () => daSalvare() && h('div', { className: 'scheda' }, h('div', null,
  h('b', null, 'Modifiche non salvate'), h('small', null, 'Salva la copia e scegli «Salva su File».')),
  h('button', { className: 'pieno', style: 'flex:none', onclick: salvaCopia }, 'Salva'))

// ---------- account e copia online ----------
function sezioneAccount() {
  const titolo = h('h3', null, 'Account e copia online')
  if (!nuvola.attiva) return [titolo, h('p', null, 'Non ancora attiva: va collegato il database di Kubly.')]
  if (nuvola.chi()) {
    return [titolo, h('p', null, `Sei entrato come ${nuvola.chi()}. ${nuvola.stato()}`),
      h('div', { className: 'fila' },
        h('button', { className: 'pieno', onclick: async () => { await nuvola.allinea(); disegna() } }, 'Aggiorna ora'),
        h('button', { onclick: () => { if (confirm('Uscire? I dati restano su questo telefono.')) { nuvola.esci(); disegna() } } }, 'Esci'))]
  }
  const email = h('input', { type: 'email', required: true, autocomplete: 'username' })
  const password = h('input', { type: 'password', required: true, minLength: 8, autocomplete: 'current-password' })
  return [titolo, h('p', null, 'Entra per avere una copia online e ritrovare tutto su un altro telefono. La copia comprende anche i preziosi.'),
    h('form', {
      onsubmit: async (e) => {
        e.preventDefault()
        const nuovo = e.submitter.value === 'nuovo'
        e.submitter.disabled = true
        try {
          if (nuovo) {
            if (await nuvola.registra(email.value.trim(), password.value)) avvisa('Apri l’email che ti è arrivata, conferma, poi tocca Entra.')
            else disegna()
          } else if (await nuvola.entra(email.value.trim(), password.value)) disegna()
        } catch (errore) { avvisa(navigator.onLine ? errore.message : 'Serve la connessione') }
        e.submitter.disabled = false
      },
    }, campo('Email', email), campo('Password (almeno 8 caratteri)', password),
    h('div', { className: 'fila' }, h('button', { className: 'pieno', value: 'entra' }, 'Entra'), h('button', { value: 'nuovo' }, 'Crea account')))]
}

// ---------- navigazione ----------
const SCHEDE = [['#/', '🏠', 'Home'], ['#/aggiungi', '➕', 'Aggiungi'], ['#/categorie', '🗂️', 'Categorie'], ['#/preziosi', '🔒', 'Preziosi'], ['#/altro', '⚙️', 'Altro']]

function disegna() {
  spegni()
  document.querySelector('.intero')?.remove()
  const [, pagina = '', id] = location.hash.split('/')
  if (!pagina.startsWith('aggiungi')) bozza = null
  $('barra').replaceChildren(...SCHEDE.map(([href, segno, nome]) => {
    const a = h('a', { href }, h('b', null, segno), nome)
    if ((href.split('/')[1] || '') === pagina) a.setAttribute('aria-current', 'page')
    return a
  }))
  const rotte = {
    '': home,
    luogo: () => vistaLuogo(id),
    'luogo-nuovo': () => moduloLuogo(null, id),
    'luogo-modifica': () => (luogo(id) ? moduloLuogo(id) : vai('#/')),
    aggiungi: () => aggiungi(id, false),
    'aggiungi-prezioso': () => (sbloccato || bozza ? aggiungi('', true) : serratura()),
    oggetto: () => vistaOggetto(id),
    modifica: () => modificaOggetto(id),
    qr: () => vistaQr('l', id),
    'qr-oggetto': () => vistaQr('o', id),
    scansiona,
    categorie: () => (id ? vistaCategoria(decodeURIComponent(id)) : vistaCategorie()),
    usi: vistaUsi,
    preziosi,
    altro,
  }
  ;(rotte[pagina] || home)()
}

addEventListener('hashchange', () => { disegna(); scrollTo(0, 0) })
// Uscendo dall'app i preziosi si richiudono (non mentre si scatta una foto).
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { scegliendoFile = false; return }
  if (scegliendoFile || !sbloccato) return
  sbloccato = false
  const [, pagina, id] = location.hash.split('/')
  if (pagina === 'preziosi' || oggetto(id)?.segreto) disegna()
})

apri().then(async () => {
  if (!luoghi.length) await metti('luoghi', luoghi, { id: 'casamia', nome: 'Casa mia', tipo: 'spazio', genitore: null, foto: null })
  navigator.storage?.persist?.()
  disegna()
  nuvola.allinea()
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js')
}).catch(() => mostra('Kubly', h('p', null, 'Non riesco ad aprire l’archivio. Sei in navigazione privata?'), { indietro: false }))
