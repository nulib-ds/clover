/**
 * A recording's element that has loaded, which jsdom's never does: one a part may seek at
 * once (`readyState`), where one still loading is left to the Root, which opens it at the
 * time asked for.
 */
export function loadedVideo(): HTMLVideoElement {
  const video = document.createElement("video");
  Object.defineProperty(video, "readyState", { value: 4 });
  return video;
}
