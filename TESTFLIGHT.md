# Kubly sull'iPhone con TestFlight, senza Mac

Password, codici e la chiave Apple non vanno mai scritti in chat né nel codice.

## 1. Iscriviti al programma Apple (99 USD l'anno)
Scarica sull'iPhone l'app **Apple Developer**, accedi con il tuo Apple ID (serve
la verifica in due passaggi) > Account > Iscriviti ora > Individuale.
Se l'iscrizione dall'app non è disponibile: https://developer.apple.com/programs/enroll/
L'attivazione può richiedere qualche giorno.

## 2. Registra l'identificativo dell'app
https://developer.apple.com/account/resources/identifiers/list > + > App IDs > App.
Description: Kubly. Bundle ID (Explicit): `it.pacosoftdecre.kubly`

## 3. Crea l'app
https://appstoreconnect.apple.com > App > + > Nuova app. iOS, lingua italiana,
Bundle ID quello di sopra, SKU: kubly. Se il nome "Kubly" è già preso,
usa per esempio "Kubly - Dove l'ho messo".

## 4. Crea la chiave
App Store Connect > Utenti e accessi > Integrazioni > API di App Store Connect >
chiavi del team > + . Nome: GitHub, accesso: **Admin**.
Scarica il file `.p8` (si può scaricare una volta sola) e annota Key ID e Issuer ID.

## 5. Metti i quattro segreti su GitHub
https://github.com/pacosoftdecre/kubly/settings/secrets/actions > New repository secret

| Nome | Valore |
|---|---|
| `APPLE_TEAM_ID` | Team ID, da developer.apple.com > Account > Membership details |
| `ASC_KEY_ID` | Key ID della chiave |
| `ASC_ISSUER_ID` | Issuer ID |
| `ASC_KEY_P8` | tutto il testo del file `.p8`, comprese le righe BEGIN ed END |

## 6. Carica
https://github.com/pacosoftdecre/kubly/actions/workflows/testflight.yml > Run workflow.

## 7. Installa
Dopo qualche minuto la build compare in App Store Connect > TestFlight. In
"Test interno" crea un gruppo e aggiungi te stesso. Sull'iPhone scarica l'app
**TestFlight** e accetta l'invito. Ogni build dura 90 giorni.
