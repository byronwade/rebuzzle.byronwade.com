import { clickSoftSound } from "@/lib/click-soft";
import { error002Sound } from "@/lib/error-002";
import { notificationPopSound } from "@/lib/notification-pop";
import { question001Sound } from "@/lib/question-001";
import type { SoundAsset } from "@/lib/sound-types";
import { successChimeSound } from "@/lib/success-chime";
import { switchOffSound } from "@/lib/switch-off";
import { switchOnSound } from "@/lib/switch-on";
import type { InterfaceSoundCue } from "./interface-sounds";

interface CueDefinition {
  asset: SoundAsset;
  volume: number;
  playbackRate?: number;
}

export const CUES: Record<InterfaceSoundCue, CueDefinition> = {
  submit: { asset: clickSoftSound, volume: 0.22 },
  success: { asset: successChimeSound, volume: 0.42 },
  "near-miss": { asset: notificationPopSound, volume: 0.26, playbackRate: 1.06 },
  incorrect: { asset: error002Sound, volume: 0.2 },
  failure: { asset: error002Sound, volume: 0.28, playbackRate: 0.88 },
  hint: { asset: question001Sound, volume: 0.28 },
  notification: { asset: notificationPopSound, volume: 0.24 },
  "sound-on": { asset: switchOnSound, volume: 0.24 },
  "sound-off": { asset: switchOffSound, volume: 0.2 },
};
