import type { BarcodeDetectorLike } from './qr-barcode-adapter';
import type { NdefReaderLike } from './web-nfc-adapter';

/** Constructor shapes of the experimental browser APIs (not in lib.dom). */
interface NdefReaderConstructor {
  new (): NdefReaderLike;
}
interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

/** The window properties this module looks at; everything optional because browsers differ. */
export interface CapabilityWindow {
  NDEFReader?: NdefReaderConstructor;
  BarcodeDetector?: BarcodeDetectorConstructor;
  isSecureContext?: boolean;
  navigator?: { mediaDevices?: unknown };
}

export interface BrowserCapabilities {
  createNdefReader: (() => NdefReaderLike) | undefined;
  createBarcodeDetector: ((formats: readonly string[]) => BarcodeDetectorLike) | undefined;
  hasCamera: boolean;
  isSecureContext: boolean;
}

/**
 * Feature detection for the tag input sources. Pure (takes the window as a parameter) so it can be
 * tested with plain objects; main.ts passes the real `window`.
 */
export function detectBrowserCapabilities(win: CapabilityWindow): BrowserCapabilities {
  const NdefReader = win.NDEFReader;
  const Detector = win.BarcodeDetector;
  return {
    createNdefReader: NdefReader === undefined ? undefined : () => new NdefReader(),
    createBarcodeDetector:
      Detector === undefined ? undefined : (formats) => new Detector({ formats: [...formats] }),
    hasCamera: win.navigator?.mediaDevices !== undefined,
    isSecureContext: win.isSecureContext === true,
  };
}
