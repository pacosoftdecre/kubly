// Riconosce l'oggetto di una foto. La chiave Anthropic sta solo qui, su Vercel.
import Anthropic from '@anthropic-ai/sdk'
import { createHash, timingSafeEqual } from 'node:crypto'

const CATEGORIE = ['Utensili', 'Elettronica e cavi', 'Collezioni', 'Casa e cucina', 'Abbigliamento', 'Documenti', 'Sport e tempo libero', 'Preziosi', 'Altro']

const SCHEMA = {
  type: 'object',
  properties: {
    nome: { type: 'string', description: 'Nome breve in italiano, es. «Trapano a batteria»' },
    categoria: { type: 'string', enum: CATEGORIE },
    sottocategoria: { type: 'string', description: 'Per Utensili: Chiavi esagonali, Chiavi inglesi, Cacciaviti, Pinze, Martelli, Seghe e lame, Lime e raspe, Scalpelli e sgorbie, Pialle, Trapani e punte, Strumenti di misura. Per Elettronica e cavi: Cavi audio, Connettori audio, Cavi computer, Adattatori computer, Cavi video, Alimentatori e caricatori. Stringa vuota se nessuna è adatta.' },
    etichette: { type: 'array', items: { type: 'string' }, description: 'Da una a tre parole utili per cercarlo' },
    dettagli: { type: 'string', description: 'Una frase: colore, marca se leggibile, segni particolari' },
    uso: { type: 'string', description: 'A cosa serve e in quali occasioni si usa: due o tre frasi semplici, con i verbi che userebbe chi lo cerca (tagliare, avvitare, collegare…) e i materiali o apparecchi. Stringa vuota se l’oggetto non è riconoscibile.' },
  },
  required: ['nome', 'categoria', 'sottocategoria', 'etichette', 'dettagli', 'uso'],
  additionalProperties: false,
}

const uguali = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())

export default async function handler(req, res) {
  const no = (stato, errore) => res.status(stato).json({ errore })
  if (req.method !== 'POST') return no(405, 'Metodo non ammesso')
  const codice = process.env.KUBLY_CODICE
  if (!codice || !process.env.ANTHROPIC_API_KEY) return no(503, 'AI non ancora configurata su Vercel')
  // L'indirizzo è pubblico: senza codice chiunque spenderebbe i crediti.
  if (!uguali(String(req.headers['x-kubly-codice'] || ''), encodeURIComponent(codice))) return no(401, 'Codice AI sbagliato')
  const foto = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(req.body?.foto || '')
  if (!foto || foto[1].length > 2_000_000) return no(400, 'Foto non valida')

  try {
    const risposta = await new Anthropic().beta.messages.create({
      model: 'claude-opus-5-6',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: foto[1] } },
          { type: 'text', text: 'Cataloga l’oggetto principale di questa foto per un inventario di casa, in italiano. Non inventare marche o dati che non si vedono. Se sono documenti, non trascrivere nomi, numeri o date.' },
        ],
      }],
    })
    if (risposta.stop_reason !== 'end_turn') return no(502, 'L’AI non ha saputo rispondere per questa foto')
    const testo = risposta.content.find((b) => b.type === 'text')
    return res.status(200).json(JSON.parse(testo.text))
  } catch (errore) {
    console.error(errore?.status, errore?.message)
    if (errore instanceof Anthropic.RateLimitError) return no(429, 'Troppe richieste: riprova tra poco')
    return no(502, 'L’AI non risponde')
  }
}
