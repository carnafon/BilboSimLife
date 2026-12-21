/**
 * Lightweight 60fps imperative bridge between on-screen TouchControls and WorldEngine.
 * Avoids React re-renders during continuous analog joystick / hold-button camera motion.
 */
export interface TouchInputState {
  /** Normalized virtual joystick X (-1 left .. +1 right) */
  joyX: number;
  /** Normalized virtual joystick Y (-1 up/forward .. +1 down/back) */
  joyY: number;
  /** Whether the virtual joystick pans the 3D camera or walks the active Baski */
  joyTarget: 'camera' | 'baski';
  /** Continuous zoom button hold: -1 zoom in, 0 idle, +1 zoom out */
  zoomDir: -1 | 0 | 1;
  /** Continuous 3D orbit button hold: -1 left, 0 idle, +1 right */
  orbitDir: -1 | 0 | 1;
  /** Incremented whenever user taps the camera tilt preset button */
  tiltPresetRequest: number;
  /** Incremented whenever user taps reset camera framing */
  resetCameraRequest: number;
}

export const touchInput: TouchInputState = {
  joyX: 0,
  joyY: 0,
  joyTarget: 'camera',
  zoomDir: 0,
  orbitDir: 0,
  tiltPresetRequest: 0,
  resetCameraRequest: 0,
};

export function resetTouchContinuousInputs() {
  touchInput.joyX = 0;
  touchInput.joyY = 0;
  touchInput.zoomDir = 0;
  touchInput.orbitDir = 0;
}
