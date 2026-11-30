# Error-Handling und Sicherheit (TagPlay Web)

## Fehlerkonzept
- Jede fehlbare Operation liefert `Result<T, TagPlayError>`. Es gibt keine stummen `catch {}`-Bloecke (ESLint `no-empty` ohne Ausnahme); jeder `catch` gibt einen typisierten Fehler zurueck oder protokolliert.
- `TagPlayError` (code, category, recoverable, userMessageKey, technicalDetail) ist deckungsgleich mit errors.v1.schema.json (Vertragstest).
- **ErrorMapper** (`mapDomError`) uebersetzt DOMException-/Dexie-/Netzwerk-Fehler je Kontext (nfc, media, youtube, storage, config) auf Codes. Quota-Fehler werden kontextuebergreifend erkannt (auch in Dexie-`inner`).
- Die UI waehlt je Modus die Darstellung anhand `userMessageKey`/`recoverable` (Kind: Symbol-Feedback ohne Fachjargon; Erwachsene: Ursache + Loesung, Pflichtenheft 9.2).

```mermaid
flowchart LR
  A["Adapter / Executor<br/>(werfen oder Result)"] --> B["ActionExecutorRegistry<br/>try/catch"]
  B -->|"Exception"| C["mapDomError(context)"]
  C --> D["TagPlayError"]
  B -->|"Result.err"| D
  D --> E["DiagnosticLogger<br/>(Ringpuffer 500)"]
  D --> F["UI-Feedback<br/>Simple vs. Advanced"]
```

## Sicherheitsregeln im Domaenenkern
| Risiko | Gegenmassnahme | Nachweis |
| --- | --- | --- |
| EMV-Karte wird als Tag gelernt | `isRandomUid` (4 Byte + `08`, aus nfc.profiles.json) und `admitTag` -> `ERR_NFC_RANDOM_UID`; die Domaene liest ausschliesslich die UID, es gibt keinen APDU-Code | normalizer.test.ts |
| Schreibzugriff auf Bestands-Tags | Kein Schreib-API im Domaenenkern; Adapter (P1-04) lesen nur | Architekturregel |
| Offene Weiterleitung / Schema-Missbrauch bei Links | Allowlist fuer Schemata (`allowedUrlSchemes`) und Hosts, `canonicalUrl` wird neu aufgebaut, Zugangsdaten in URLs abgelehnt | youtube-url-parser.test.ts |
| Secrets in Backups/Aktionen | Webhooks nur `https` ohne userinfo, `credentialRef` statt Secret | tag-action.test.ts |
| Preisgabe sensibler Daten im Log | Schluessel-Schwaerzung (pin, password, token, card, content, ...), Kartennummer-Muster, Kuerzung; UIDs bleiben lesbar | diagnostic-logger.test.ts |
| Eingeschleuster Code ueber Namen aus Tags, Dateien oder Links | Alle Texte per textContent (nie innerHTML); im Produktions-Build zusaetzlich eine Content Security Policy (src/pwa/csp.ts): nur eigene Skripte, kein eval, Frames nur YouTube-Embed-Hosts, object-src none | csp.test.ts, tests/e2e-prod (keine CSP-Verletzungen) |
| Prototype Pollution ueber JSON | verbotene Schluessel in Merge, Pfaden, Repository und Sanitizer | P1-01-Tests |

## Webhooks und Content Security Policy
Webhook-Tags (`webhook_http`) sind die einzige Stelle, an der die App einen vom Nutzer frei gewaehlten Server anspricht. Deshalb gilt:
- **Nur mit Absicht aktiv:** `features.enableWebhooks` ist standardmaessig aus; im Kindermodus sind Webhooks gesperrt (`pwa.webhooks.allowInKidsMode`).
- **Minimale Anfrage:** nur https, keine Zugangsdaten in der Adresse, nur GET/POST, kein Body, keine Header, keine Cookies, kein Referrer, Zeitlimit (`maxTimeoutMs`).
- **Kontrolle:** Rueckfrage mit Server und Methode; optionale Server-Liste (`allowedHosts`).
- **CSP-Kompromiss:** `connect-src` muss `https:` erlauben, weil die Ziele erst zur Laufzeit bekannt sind. Skripte bleiben auf `'self'` beschraenkt (kein Inline-/eval-Code), sodass eingeschleuster Text keinen Code ausfuehren und Daten nicht ueber Skripte abfliessen koennen. Die Haltung ist als Risiko R-18 dokumentiert.
- **Keine Secrets im Export:** Das Feld `credentialRef` bleibt ungenutzt; die Adresse selbst steht im Backup (Nutzerhinweis in der Doku).

## Datenschutz in der App
Die App ist local-first: Daten liegen in IndexedDB/OPFS auf dem Geraet, es gibt kein Konto und keine Telemetrie. Netzwerkzugriffe entstehen nur durch fuenf schaltbare Funktionen (YouTube-Player und dessen Datenschutz-Modus, oEmbed-Titel, YouTube-Vorschaubilder, Webhooks); jede ist in der Datenschutz-Karte mit Live-Zustand und Zielserver aufgefuehrt, und die CSP (siehe oben) erlaubt nichts ausserhalb davon ausser dem https-Ziel der Webhooks. Betroffene koennen alle lokalen Daten mit einer Rueckfrage selbst loeschen (`StorageServices.erase`). Es werden keine Cookies gesetzt; localStorage haelt nur die Sprachspiegelung.

## Randbedingungen
- Die Domaene nutzt keine Zeit-/Zufalls-Globals direkt (Uhr per Parameter/Injektion) und ist deterministisch testbar.
- Debounce-Zustand liegt im Speicher; er ueberlebt keinen App-Neustart (gewollt).
