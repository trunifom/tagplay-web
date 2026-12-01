/** What the QR adapter needs from a camera. */
export interface CameraLike {
  /** Opens the camera and starts the preview. Rejects with the browser's DOMException (NotAllowedError, ...). */
  start(): Promise<void>;
  /** Stops all tracks and clears the preview (idempotent). */
  stop(): void;
  /** The element frames are read from (a `<video>`), passed to the detector. */
  readonly source: unknown;
}

export interface MediaDevicesLike {
  getUserMedia(constraints: {
    video: { facingMode: string };
    audio: false;
  }): Promise<MediaStreamLike>;
}

export interface MediaStreamLike {
  getTracks(): Array<{ stop(): void }>;
}

export interface VideoLike {
  srcObject: MediaStreamLike | null;
  play(): Promise<void>;
}

/** Preferred camera: the one facing away from the user (rear camera on phones). */
const REAR_CAMERA = 'environment';

/**
 * Camera for the QR fallback. Video only (no audio is ever requested). The stream is always released
 * in `stop()`, also when `start()` fails halfway, so the camera indicator never stays on.
 */
export function createCamera(video: VideoLike, mediaDevices: MediaDevicesLike): CameraLike {
  let stream: MediaStreamLike | null = null;
  const release = (): void => {
    stream?.getTracks().forEach((track) => {
      track.stop();
    });
    stream = null;
    video.srcObject = null;
  };
  return {
    source: video,
    async start() {
      release(); // a second start must not leave the first stream (and the camera light) running
      stream = await mediaDevices.getUserMedia({
        video: { facingMode: REAR_CAMERA },
        audio: false,
      });
      video.srcObject = stream;
      try {
        await video.play();
      } catch (error) {
        release();
        throw error;
      }
    },
    stop: release,
  };
}
