/** Ignition timing, shared by the orchestrator and the WebGL scene without pulling three.js into the page bundle. */
export const IGNITION = {
  detonate: 1.8,
  assemble: 2.2,
  lock: 3.52,
  reveal: 3.70,
  revealDuration: 0.08,
  enter: 4.30,
  enterDuration: 0.85,
} as const;
