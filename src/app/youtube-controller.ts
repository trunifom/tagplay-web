import type { ActionExecutorRegistry, ExecutionContext } from '../domain/actions/registry';
import type {
  YouTubeMusicTrackAction,
  YouTubePlaylistAction,
  YouTubeVideoAction,
} from '../domain/actions/tag-action';
import type { TagMapping } from '../domain/backup/types';
import type { EffectiveConfig } from '../domain/config/types';
import { createError } from '../domain/errors';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { buildEmbedUrl, validateEmbedSize } from '../domain/youtube/embed';
import { buildYouTubeLink, targetFromAction } from '../domain/youtube/intent';
import type { YouTubeTarget } from '../domain/youtube/intent';
import type { YouTubeService } from '../domain/youtube/url-parser';

/** What the YouTube card needs to render. */
export interface YouTubeCard {
  title: string;
  service: YouTubeService;
  /** What the primary button opens: the intent link on Android, the https link elsewhere. */
  href: string;
  httpsUrl: string;
  intentUri: string;
  /** The setting "open automatically" tried to open a browser tab and the browser blocked it. */
  autoOpenBlocked: boolean;
  /** Present when the card shows an embedded player. */
  embed: { url: string; widthPx: number; heightPx: number } | null;
}

export type YouTubeCardListener = (card: YouTubeCard | null) => void;

/** Live settings the controller reads. */
export interface YouTubeSettings {
  ui: Pick<EffectiveConfig['ui'], 'mode'>;
  kids: Pick<EffectiveConfig['kids'], 'blockExternalLinks'>;
  media: Pick<EffectiveConfig['media'], 'youtubeOpenMode'>;
  features: Pick<EffectiveConfig['features'], 'enableEmbeddedYouTubePlayer'>;
  pwa: { youtube: EffectiveConfig['pwa']['youtube'] };
}

export interface YouTubeControllerDeps {
  mappings: { getByTagKey(tagKey: string): Promise<Result<TagMapping | null>> };
  /** Local playback is paused while a YouTube card is shown (only one thing plays at a time). */
  playback: { pause(): Promise<Result<void>> };
  getSettings: () => YouTubeSettings;
  /** True on Android Chrome, where intent:// links can open the YouTube app. */
  isAndroid: () => boolean;
  /** Opens a link in a new browser tab; false when the browser blocked it (no fresh tap). Optional. */
  openLink?: (url: string) => boolean;
}

type YouTubeAction = YouTubeVideoAction | YouTubeMusicTrackAction | YouTubePlaylistAction;

const FALLBACK_TITLE: Record<YouTubeService, string> = {
  youtube: 'YouTube',
  youtube_music: 'YouTube Music',
};

/**
 * Presents YouTube / YouTube Music actions as a 1-tap card. Chrome only starts external apps from a fresh
 * touch gesture, so a tag scan cannot open the app by itself: it shows a card whose big button is an
 * `intent://` link. Without the app installed Android falls back to the browser URL.
 *
 * Policy (Pflichtenheft 1.3 / 8.1): an embedded player is always visible and at least 200x200 px; there is no
 * audio-only extraction. In the simple (kids) mode links to YouTube can be blocked completely
 * (`kids.blockExternalLinks`).
 */
export class YouTubeController {
  private readonly deps: YouTubeControllerDeps;
  private readonly listeners = new Set<YouTubeCardListener>();
  private card: YouTubeCard | null = null;

  constructor(deps: YouTubeControllerDeps) {
    this.deps = deps;
  }

  /** The card that is currently shown, or null. */
  current(): YouTubeCard | null {
    return this.card;
  }

  onCard(listener: YouTubeCardListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Closes the card (and unloads an embedded player). */
  dismiss(): void {
    this.setCard(null);
  }

  registerExecutors(registry: ActionExecutorRegistry): Result<void> {
    const results = (['youtube_video', 'youtube_music_track', 'youtube_playlist'] as const).map(
      (type) => registry.register(type, (action, context) => this.present(action, context)),
    );
    return results.find((result) => !result.ok) ?? ok(undefined);
  }

  /** Builds and shows the card for an action. Never opens anything by itself. */
  async present(action: YouTubeAction, context: ExecutionContext): Promise<Result<void>> {
    const settings = this.deps.getSettings();
    if (settings.ui.mode === 'simple' && settings.kids.blockExternalLinks) {
      return err(
        createError('ERR_YT_BLOCKED_IN_KIDS_MODE', 'external links are blocked in kids mode'),
      );
    }

    const target = targetFromAction(action);
    const youtube = settings.pwa.youtube;
    const link = buildYouTubeLink(target, { withBrowserFallback: youtube.openInBrowserFallback });
    if (!link.ok) return link;

    // The visible player is on when the web setting asks for it (the default) or, as before, when the shared
    // setting / the tag asks for it and the shared feature switch is on. "Button only" turns the web setting off.
    const legacyEmbed =
      (action.type === 'youtube_video' ? action.openMode : settings.media.youtubeOpenMode) ===
        'embedded_iframe' && settings.features.enableEmbeddedYouTubePlayer;
    const wantsEmbed = youtube.playerMode === 'embedded' || legacyEmbed;
    const embed = wantsEmbed ? this.embedFor(target, settings) : ok(null);
    if (!embed.ok) return embed;

    const paused = await this.deps.playback.pause();
    if (!paused.ok) return paused;

    // Optional: try to open the https link at once. Browsers only allow that right after a tap, so a scan often
    // gets blocked; the card with its buttons is always shown as the reliable way.
    const opened = youtube.autoOpenBrowser && this.deps.openLink?.(link.value.httpsUrl) === false;

    const mapping = await this.deps.mappings.getByTagKey(context.tagKey);
    const label = mapping.ok ? mapping.value?.label : undefined;
    this.setCard({
      title: label ?? FALLBACK_TITLE[target.service],
      service: target.service,
      href:
        this.deps.isAndroid() && youtube.useIntentLinks
          ? link.value.intentUri
          : link.value.httpsUrl,
      httpsUrl: link.value.httpsUrl,
      intentUri: link.value.intentUri,
      autoOpenBlocked: opened,
      embed: embed.value,
    });
    return ok(undefined);
  }

  private embedFor(
    target: YouTubeTarget,
    settings: YouTubeSettings,
  ): Result<{ url: string; widthPx: number; heightPx: number }> {
    const { embedWidthPx, embedHeightPx, embedAutoplay, embedPrivacyMode } = settings.pwa.youtube;
    const size = validateEmbedSize(embedWidthPx, embedHeightPx);
    if (!size.ok) return size;
    const url = buildEmbedUrl(target, { autoplay: embedAutoplay, privacyMode: embedPrivacyMode });
    if (!url.ok) return url;
    return ok({ url: url.value, widthPx: size.value.width, heightPx: size.value.height });
  }

  private setCard(card: YouTubeCard | null): void {
    this.card = card;
    for (const listener of [...this.listeners]) listener(card);
  }
}
