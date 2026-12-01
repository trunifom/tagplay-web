import type { TagAction } from '../actions/tag-action';

/**
 * The link a YouTube action was made from (for pre-filling the assign dialog when a tag is reprogrammed), or
 * `null` for actions that are not YouTube. The IDs inside actions are validated when they are stored, so they are
 * safe to put into a link.
 */
export function youtubeUrlOf(action: TagAction): string | null {
  switch (action.type) {
    case 'youtube_video': {
      const start =
        action.startSeconds === undefined || action.startSeconds === null
          ? ''
          : `&t=${action.startSeconds}`;
      return `https://www.youtube.com/watch?v=${action.videoId}${start}`;
    }
    case 'youtube_music_track': {
      const list = action.playlistId ? `&list=${action.playlistId}` : '';
      return `https://music.youtube.com/watch?v=${action.videoId}${list}`;
    }
    case 'youtube_playlist': {
      const host =
        action.targetService === 'youtube_music' ? 'music.youtube.com' : 'www.youtube.com';
      return action.firstVideoId
        ? `https://${host}/watch?v=${action.firstVideoId}&list=${action.playlistId}`
        : `https://${host}/playlist?list=${action.playlistId}`;
    }
    default:
      return null;
  }
}
