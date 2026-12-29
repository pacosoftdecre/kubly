# Provare Kubly sul telefono (web app, cartella `web/`)

## Metterla online con Vercel (una volta sola)
1. https://vercel.com > Add New > Project > importa `pacosoftdecre/kubly`.
2. **Root Directory: `web`**. Framework Preset: Other. Nessun comando di build.
3. Deploy. Vercel dà un indirizzo https: è quello da aprire sul telefono.

Le modifiche salvate su `main` si pubblicano poi da sole.

## Sul telefono
- iPhone (Safari): Condividi > «Aggiungi alla schermata Home».
- Android (Chrome): menu ⋮ > «Installa app».

Apri Kubly sempre dall'icona: su iPhone i dati inseriti in Safari e quelli
dell'app sulla Home sono separati.

## Accendere l'AI (la fa Sergio)
1. Crea una chiave API su https://platform.claude.com (è a pagamento, a consumo).
2. Vercel > progetto kubly > Settings > Environment Variables, aggiungi:
   - `ANTHROPIC_API_KEY`: la chiave;
   - `KUBLY_CODICE`: un codice lungo scelto da voi, che Kubly chiede la prima volta.
3. Deployments > ultimo > Redeploy.

La chiave non va scritta in chat né nel codice. Conviene mettere un limite di
spesa nella console. Ogni foto costa indicativamente 1-2 centesimi di dollaro.
Anthropic conserva le richieste per 30 giorni.

## Cose da sapere
- I dati restano in quel telefono: ogni tanto Altro > Salva copia.
- Il PIN dei Preziosi nasconde, non cifra: per la prova non metterci cose riservate.
- Rispetto all'app iOS non c'è lo scontorno automatico delle foto.
