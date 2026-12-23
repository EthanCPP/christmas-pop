// Tiny typed event bus. Rules emit; audio, particles and tree listen.
// Rules never import drawing or audio.

export type PoppedEvent = {
  type: 'popped';
  objectId: number;
  objectType: string;
  x: number;
  y: number;
  radius: number;
  variant: number; // used to pick colours/styles
  combo: number; // 1-based combo count at pop time
};

export type EmptyTapEvent = {
  type: 'emptyTap';
  x: number;
  y: number;
};

export type LightLandedEvent = {
  type: 'lightLanded';
  bulb: number; // index of the bulb that just lit
};

export type PartyStartedEvent = {
  type: 'partyStarted';
};

export type PartyEndedEvent = {
  type: 'partyEnded';
};

export type SceneChangedEvent = {
  type: 'sceneChanged';
  scene: number;
};

export type SpawnedEvent = {
  type: 'spawned';
  objectType: string;
  x: number;
  y: number;
};

export type SproutLaunchedEvent = {
  type: 'sproutLaunched';
  x: number;
  y: number;
};

export type SproutBoostedEvent = {
  type: 'sproutBoosted';
  x: number;
  y: number;
};

export type SnowmanHatEvent = {
  type: 'snowmanHat';
  x: number;
  y: number;
};

export type SleighDroppedEvent = {
  type: 'sleighDropped';
  x: number;
  y: number;
  presents: number; // 0 when the sky was too crowded (sparkles instead)
};

export type WindDownStartedEvent = {
  type: 'windDownStarted';
};

export type WindDownEndedEvent = {
  type: 'windDownEnded';
};

export type GameEvent =
  | PoppedEvent
  | EmptyTapEvent
  | LightLandedEvent
  | PartyStartedEvent
  | PartyEndedEvent
  | SceneChangedEvent
  | SpawnedEvent
  | SproutLaunchedEvent
  | SproutBoostedEvent
  | SnowmanHatEvent
  | SleighDroppedEvent
  | WindDownStartedEvent
  | WindDownEndedEvent;

export type Listener = (event: GameEvent) => void;

export class EventBus {
  private listeners: Listener[] = [];

  on(listener: Listener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  emit(event: GameEvent): void {
    for (const l of this.listeners) l(event);
  }
}