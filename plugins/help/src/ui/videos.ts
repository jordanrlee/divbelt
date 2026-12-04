// how-to videos ship with the app; a file name is the id of its guide
const FILES = import.meta.glob<string>('../../videos/*.{mp4,webm}', {
  query: '?url',
  import: 'default',
  eager: true,
});

/** The video URL of each guide that has one, keyed by guide id. */
export const GUIDE_VIDEOS: Record<string, string> = Object.fromEntries(
  Object.entries(FILES).map(([path, url]) => [path.replace(/^.*[\\/]/, '').replace(/\.\w+$/, ''), url]),
);
