/**
 * Texts of the kids mode, the parental gate and the parent settings (single place for later translation).
 * The kids view uses symbols first; the few words are short and optional (aria labels keep it accessible).
 */
export const SIMPLE_TEXT = {
  appName: 'TagPlay',
  lockLabel: 'Eltern-Bereich',
  startScan: 'Tag scannen starten',
  scanHint: 'Halte einen Tag an das Handy',
  scanUnsupported: 'Dieses Handy kann hier keine Tags lesen.',
  scanFailed: 'Das Lesen hat nicht geklappt. Bitte Eltern fragen.',
  tilesTitle: 'Meine Lieblinge',
  noTiles: 'Noch nichts da. Bitte Eltern fragen.',
  progress: 'Fortschritt',
  nothingPlaying: 'Es spielt gerade nichts',
  play: 'Abspielen',
  pause: 'Pause',
  stop: 'Stopp',
  next: 'Weiter',
  previous: 'Zurück',
  buttonsLocked: 'Die Tasten sind gesperrt. Tags funktionieren weiter.',
  tileFailed: 'Das hat nicht geklappt.',
  feedback: {
    success: 'Los geht’s!',
    pause: 'Pause',
    unknown: 'Den kenne ich noch nicht.',
    problem: 'Das hat nicht geklappt. Versuche es noch einmal.',
    blocked: 'Das ist gesperrt.',
    rest: 'Jetzt ist Pause. Bis später!',
  },
} as const;

export const GATE_TEXT = {
  title: 'Nur für Eltern',
  mathPrompt: (question: string): string => `Was ergibt ${question}?`,
  mathLabel: 'Antwort',
  pinPrompt: 'Eltern-PIN eingeben',
  pinLabel: 'PIN',
  holdPrompt: 'Halte den Knopf gedrückt',
  holdButton: 'Gedrückt halten',
  holdProgress: 'Fortschritt',
  submit: 'Bestätigen',
  cancel: 'Abbrechen',
  wrong: (left: number): string =>
    left > 0 ? `Leider falsch. Noch ${left} Versuch${left === 1 ? '' : 'e'}.` : 'Leider falsch.',
  locked: (seconds: number): string => `Zu viele Versuche. Bitte ${seconds} Sekunden warten.`,
  failed: 'Das hat nicht geklappt. Bitte erneut versuchen.',
  holdTooShort: 'Zu kurz. Bitte länger halten.',
} as const;

export const PARENT_TEXT = {
  title: 'Kindersicherung',
  playTimeTitle: 'Spielzeit heute',
  playTimeUsed: (minutes: number): string => `Heute ${minutes} min gespielt.`,
  playTimeLeft: (minutes: number): string => `Noch ${minutes} min übrig.`,
  playTimeNoLimit: 'Kein Tageslimit eingestellt.',
  playTimeQuiet: 'Gerade ist Ruhezeit: Im Kindermodus startet nichts.',
  playTimeUsedUp: 'Das Tageslimit ist erreicht.',
  playTimeReset: 'Spielzeit zurücksetzen',
  playTimeResetDone: 'Die Spielzeit für heute wurde zurückgesetzt.',
  playTimeHint:
    'Limit und Ruhezeit stellst du in den Einstellungen unter „Web-App“ ein. Gezählt wird nur lokale Wiedergabe im Kindermodus; YouTube läuft außerhalb der App.',
  intro:
    'Der Kindermodus zeigt große Kacheln und blendet Einstellungen aus. Hier legst du fest, wie Eltern ihn verlassen.',
  startKids: 'Kindermodus starten',
  gateType: 'Elternsperre',
  gateTypes: {
    none: 'Keine (nur auf eigenem Gerät empfohlen)',
    hold_3s: 'Knopf gedrückt halten',
    math_challenge: 'Rechenaufgabe',
    pin: '4-stellige PIN',
  },
  pinTitle: 'Eltern-PIN',
  pinHas: 'Eine PIN ist gesetzt.',
  pinNone: 'Es ist noch keine PIN gesetzt.',
  pinNew: 'Neue PIN (4 Ziffern)',
  pinSet: 'PIN speichern',
  pinClear: 'PIN entfernen',
  pinSaved: 'Die PIN wurde gespeichert.',
  pinCleared: 'Die PIN wurde entfernt.',
  options: 'Weitere Optionen',
  blockLinks: 'Externe Links (YouTube) im Kindermodus sperren',
  quickTiles: 'Kacheln auch ohne Tag antippen',
  lockButtons: 'Krabblermodus: Tasten sperren, Tags funktionieren weiter',
  volume: 'Maximale Lautstärke',
  saved: 'Gespeichert.',
  hint: 'Tipp: Mit einem Admin-Tag (Steuerkarte) wechselst du ohne Rechenaufgabe zurück.',
} as const;

/** Kids-view variant of the media access notice: short, with a big button (a parent confirms the browser prompt). */
export const KIDS_ACCESS_TEXT = {
  message: 'Die Musik braucht einmal „Erlauben“.',
  button: '🔓 Freigeben',
  done: 'Alles bereit!',
  failed: 'Das hat nicht geklappt. Bitte Eltern fragen.',
} as const;
