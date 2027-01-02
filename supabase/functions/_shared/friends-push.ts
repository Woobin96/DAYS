type Profile = {
  id: string;
  character_id: unknown;
  character_enabled: boolean;
};
type ReadProfile = (
  recipient: string,
  signal: AbortSignal,
) => Promise<Profile | null>;
export type Artwork = { richContent: { image: string }; mutableContent: true };

export const bundledOrigin =
  "https://raw.githubusercontent.com/Woobin96/DAYS/beadf866e0d35da1bb963d55488d438d3ca9484c/public";

// Only packaged, versioned public images. The registry parity test covers hidden friends.
const packaged = new Set([
  "momo",
  "dubu",
  "bini",
  "bam",
  "pipi",
  "peng",
  "foxy",
  "mung",
  "bit",
  "phoenix",
  "draco",
  "ghosty",
]);

export async function friendArtwork(
  recipient: string,
  enabled: boolean | undefined,
  origin: string | undefined,
  read: ReadProfile,
): Promise<Artwork | undefined> {
  // Missing column on older databases, disabled display or absent CDN => original packet.
  if (
    enabled !== true ||
    !origin ||
    (origin !== bundledOrigin && !/^https:\/\/[a-z0-9.-]{1,150}$/i.test(origin))
  )
    return;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        resolve(null);
        controller.abort();
      }, 300);
    });
    const profile = await Promise.race([
      read(recipient, controller.signal),
      timeout,
    ]);
    if (
      !profile ||
      profile.id !== recipient ||
      profile.character_enabled !== true
    )
      return;
    const id = profile.character_id;
    if (typeof id !== "string" || !packaged.has(id)) return;
    const image = new URL("friends-push/v1/" + id + ".png", origin + "/").href;
    return { richContent: { image }, mutableContent: true };
  } catch {
    return;
  } finally {
    clearTimeout(timer);
  }
}
