import { readAppSettings } from "@/lib/app-settings";
import { playSound, unlockAudio } from "@/lib/sound-engine";

export type InterfaceSoundCue =
  | "submit"
  | "success"
  | "near-miss"
  | "incorrect"
  | "failure"
  | "hint"
  | "notification"
  | "sound-on"
  | "sound-off";

interface PlayInterfaceSoundOptions {
  /** Used only by the sound preference control so users can hear the setting change. */
  ignorePreference?: boolean;
  /** Override cue pitch — used for graded incorrect feedback. */
  playbackRate?: number;
}

export async function playInterfaceSound(
  cue: InterfaceSoundCue,
  options: PlayInterfaceSoundOptions = {}
): Promise<boolean> {
  if (!options.ignorePreference && !readAppSettings().sound) {
    return false;
  }

  try {
    // Resume within the tap gesture, then fetch the optional audio bank once.
    unlockAudio();
    const { CUES } = await import("./game-cues");
    if (!options.ignorePreference && !readAppSettings().sound) return false;
    const definition = CUES[cue];
    await playSound(definition.asset.dataUri, {
      volume: definition.volume,
      playbackRate: options.playbackRate ?? definition.playbackRate,
    });
    return true;
  } catch (error) {
    // Audio feedback is progressive enhancement and must never interrupt gameplay.
    if (process.env.NODE_ENV === "development") {
      console.debug(`Unable to play interface sound: ${cue}`, error);
    }
    return false;
  }
}
