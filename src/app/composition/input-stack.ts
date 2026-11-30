import { detectBrowserCapabilities } from '../../adapters/browser-capabilities';
import { createCamera } from '../../adapters/camera';
import type { VideoLike } from '../../adapters/camera';
import { QrBarcodeAdapter } from '../../adapters/qr-barcode-adapter';
import { TagSimulatorAdapter } from '../../adapters/tag-simulator-adapter';
import { WebNfcAdapter } from '../../adapters/web-nfc-adapter';
import type { AppContext } from './context';

/** Tag input sources: Web NFC, the QR fallback with its camera preview, and the developer simulator. */
export function createInputStack(ctx: AppContext) {
  const { config, logger, reportIssue } = ctx;
  const capabilities = detectBrowserCapabilities(window);

  const nfc = new WebNfcAdapter({
    createReader: capabilities.createNdefReader,
    isSecureContext: capabilities.isSecureContext,
    onIssue: reportIssue,
  });

  const qrVideo = document.createElement('video');
  qrVideo.setAttribute('playsinline', ''); // keep the preview inline on iOS-like browsers
  qrVideo.muted = true;
  const qr = new QrBarcodeAdapter({
    createDetector: capabilities.createBarcodeDetector,
    camera: capabilities.hasCamera
      ? createCamera(qrVideo as unknown as VideoLike, navigator.mediaDevices)
      : undefined,
    getSettings: () => config().pwa.input,
    // Only the length is logged: a foreign QR code may contain personal data.
    onIgnored: (raw) => {
      logger.debug('Ignored a QR code that is not a TagPlay tag', { length: raw.length });
    },
    onIssue: reportIssue,
  });

  const simulator = new TagSimulatorAdapter({
    getSettings: () => ({
      enabled: config().features.enableTagSimulator,
      removeDelayMs: config().pwa.input.simulatorRemoveDelayMs,
      doubleTapGapMs: config().pwa.input.simulatorDoubleTapGapMs,
    }),
    onIssue: reportIssue,
  });

  return { capabilities, nfc, qr, qrVideo, simulator };
}

export type InputStack = ReturnType<typeof createInputStack>;
