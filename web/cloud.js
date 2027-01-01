'use strict'
// Accesso e copia online (Supabase, via REST). Il telefono resta la copia di lavoro:
// senza rete si continua, e al ritorno vince la modifica più recente.
const nuvola = (() => {
  const conf = window.KUBLY_CLOUD || {}
  const attiva = Boolean(conf.url && conf.chiave)
  const leggiSessione = () => JSON.parse(localStorage.getItem('kubly-sessione') || 'null')
  const tieni = (s) => localStorage.setItem('kubly-sessione', JSON.stringify(s))
  let stato = ''
  let inCorso = null
  let attesa = null

  async function chiedi(percorso, { corpo, token, intestazioni, metodo } = {}) {
    const r = await fetch(conf.url + percorso, {
      method: metodo || (corpo ? 'POST' : 'GET'),
      headers: { apikey: conf.chiave, ...(token && { authorization: `Bearer ${token}` }), 'content-type': 'application/json', ...intestazioni },
      body: corpo && JSON.stringify(corpo),
    })
    const testo = await r.text()
    const dati = testo ? JSON.parse(testo) : null
    if (!r.ok) throw Object.assign(new Error(dati?.msg || dati?.error_description || dati?.message || `Errore ${r.status}`), { stato: r.status })
    return dati
  }

  const sessioneDa = (d) => ({ access: d.access_token, refresh: d.refresh_token, scade: Date.now() + d.expires_in * 1000, id: d.user.id, email: d.user.email })

  async function token() {
    let s = leggiSessione()
    if (!s) return null
    if (Date.now() > s.scade - 60000) {
      try {
        s = sessioneDa(await chiedi('/auth/v1/token?grant_type=refresh_token', { corpo: { refresh_token: s.refresh } }))
        tieni(s)
      } catch (e) {
        if (e.stato === 400 || e.stato === 401) localStorage.removeItem('kubly-sessione')
        throw e
      }
    }
    return s
  }

  async function entra(email, password) {
    const s = sessioneDa(await chiedi('/auth/v1/token?grant_type=password', { corpo: { email, password } }))
    const prima = localStorage.getItem('kubly-proprietario')
    if (prima && prima !== s.id && !confirm(`Su questo telefono ci sono i dati di un altro account. Aggiungerli a ${s.email}?`)) return false
    localStorage.setItem('kubly-proprietario', s.id)
    tieni(s)
    await allinea()
    return true
  }

  // Vero se serve confermare l'email prima di entrare.
  async function registra(email, password) {
    const d = await chiedi('/auth/v1/signup', { corpo: { email, password } })
    if (!d.access_token) return true
    await entra(email, password)
    return false
  }

  const esci = () => { localStorage.removeItem('kubly-sessione'); stato = '' }

  const locali = () => new Map([
    ...luoghi.map((l) => [l.id, { tipo: 'luoghi', mod: l.mod || 0, dati: l }]),
    ...oggetti.map((o) => [o.id, { tipo: 'oggetti', mod: o.mod || 0, dati: o }]),
    ...cestino.map((c) => [c.id, { tipo: 'eliminato', mod: c.mod, dati: null }]),
  ])

  async function scambia() {
    const s = await token()
    if (!s) return
    const remote = new Map()
    for (let da = 0; ; da += 1000) {
      const pagina = await chiedi(`/rest/v1/kubly?select=id,tipo,aggiornato&order=id&limit=1000&offset=${da}`, { token: s.access })
      pagina.forEach((r) => remote.set(r.id, r))
      if (pagina.length < 1000) break
    }
    // Lo spazio vuoto creato al primo avvio non va aggiunto a un account che ha già i suoi.
    const casa = luogo('casamia')
    if (casa && !casa.mod && !remote.has('casamia') && [...remote.values()].some((r) => r.tipo === 'luoghi') &&
      !oggetti.some((o) => o.posto === 'casamia') && !figli('casamia').length) await togli('luoghi', luoghi, 'casamia')

    const qui = locali()
    const su = [...qui].filter(([id, l]) => !remote.has(id) || l.mod > remote.get(id).aggiornato)
    const giu = [...remote.values()].filter((r) => !qui.has(r.id) || r.aggiornato > qui.get(r.id).mod).map((r) => r.id)

    for (let i = 0; i < su.length; i += 10) { // a piccoli gruppi: le foto pesano
      await chiedi('/rest/v1/kubly?on_conflict=user_id,id', {
        token: s.access,
        intestazioni: { prefer: 'resolution=merge-duplicates,return=minimal' },
        corpo: su.slice(i, i + 10).map(([id, l]) => ({ user_id: s.id, id, tipo: l.tipo, aggiornato: l.mod, dati: l.dati })),
      })
    }
    for (let i = 0; i < giu.length; i += 20) {
      const righe = await chiedi(`/rest/v1/kubly?select=id,tipo,aggiornato,dati&id=in.(${giu.slice(i, i + 20).map(encodeURIComponent).join(',')})`, { token: s.access })
      for (const r of righe) await ricevi(r)
    }
    return giu.length
  }

  function allinea() {
    if (!attiva || !leggiSessione()) return Promise.resolve()
    inCorso ||= scambia().then((arrivati) => {
      stato = `Copia online aggiornata alle ${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`
      if (arrivati) ridisegnaSeLibero()
    }).catch((e) => {
      stato = navigator.onLine ? `Copia online non riuscita: ${e.message}` : 'Senza rete: la copia online si aggiorna appena torna'
    }).finally(() => { inCorso = null })
    return inCorso
  }

  const presto = () => { clearTimeout(attesa); attesa = setTimeout(allinea, 2000) }

  addEventListener('online', allinea)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) allinea() })

  return { attiva, entra, registra, esci, allinea, presto, chi: () => leggiSessione()?.email || '', stato: () => stato }
})()
