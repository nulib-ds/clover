/**
 * Whether a content resource's id and format are an MPEG-DASH manifest (an MPD): a `.mpd`
 * path, its query or fragment set aside (a tokenized `…/manifest.mpd?token=…`), or DASH's
 * MIME type, `application/dash+xml`, as Europeana writes a stream's `format`, read
 * without regard to case and with any parameters after it.
 */
export const isDash = (id?: string, format?: string): boolean =>
  Boolean(id && /\.mpd$/i.test(id.split(/[?#]/)[0])) ||
  Boolean(format && /^application\/dash\+xml\b/i.test(format));

/**
 * Whether this browser can play DASH through Clover's player
 * (`Canvas/media/dash/player.ts`): it needs Media Source Extensions, or Safari's managed
 * ones, which an iPhone has from iOS 17.1. No browser plays DASH by itself.
 */
export const playsDash = (): boolean => {
  const scope = globalThis as {
    MediaSource?: unknown;
    ManagedMediaSource?: unknown;
  };
  return Boolean(scope.MediaSource || scope.ManagedMediaSource);
};
