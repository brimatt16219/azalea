/**
 * True while the Controls screen waits for a key or a button to bind (12).
 * Menu navigation with a pad rests meanwhile, so the button pressed is the
 * new binding and not a move of the focus.
 */
let capturing = false;

export function isCapturing(): boolean {
  return capturing;
}

export function setCapturing(next: boolean): void {
  capturing = next;
}
