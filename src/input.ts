// Pointer input. Pop on pointerdown, never on release. Each finger is tracked
// by pointerId so a resting palm never blocks others. A finger only starts to
// swipe once it has really moved, so a wobbly tap stays a tap. Scrolling, zooming,
// text selection and long-press menus are blocked.
import type { AudioEngine } from './audio';
import { CONFIG } from './config';
import type { Game } from './game';

interface TrackedPointer {
  x: number;
  y: number;
  swiping: boolean;
  dry: number; // px swiped over empty sky since the last pop or sparkle
}

export class Input {
  private pointers = new Map<number, TrackedPointer>();

  constructor(
    private canvas: HTMLCanvasElement,
    private game: Game,
    private audio: AudioEngine,
  ) {
    canvas.addEventListener('pointerdown', this.onDown, { passive: false });
    canvas.addEventListener('pointermove', this.onMove, { passive: false });
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    // Phones may refuse the first audio start; try on touchend too.
    window.addEventListener('touchend', this.onTouchEnd, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pageshow', this.onVisibility);
    // Block long-press menus and text selection.
    canvas.addEventListener('contextmenu', this.prevent);
    document.addEventListener('selectstart', this.prevent);
    document.addEventListener('gesturestart', this.prevent as EventListener);
    document.addEventListener('dragstart', this.prevent);
  }

  private prevent = (e: Event) => {
    e.preventDefault();
  };

  private localXY(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private onDown = (e: PointerEvent) => {
    e.preventDefault();
    this.audio.unlock();
    const { x, y } = this.localXY(e);
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Capture is best-effort.
    }
    this.pointers.set(e.pointerId, { x, y, swiping: false, dry: 0 });
    this.game.tapAt(x, y);
  };

  private onMove = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return; // only tracked (pressed) fingers swipe
    e.preventDefault();
    const { x, y } = this.localXY(e);
    const moved = Math.hypot(x - prev.x, y - prev.y);
    if (!prev.swiping && moved < CONFIG.touch.swipeSlopPx) return;
    prev.swiping = true;
    prev.dry += moved;
    const sparkle = prev.dry >= CONFIG.touch.swipeSparklePx;
    // Pop everything along the line between the last two positions.
    const hit = this.game.swipeAlong(prev.x, prev.y, x, y, sparkle);
    if (sparkle || hit.length > 0) prev.dry = 0;
    prev.x = x;
    prev.y = y;
  };

  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
  };

  private onTouchEnd = () => {
    this.audio.unlock();
  };

  private onVisibility = () => {
    // Resume after calls, locking or switching apps; stay silent meanwhile.
    if (document.visibilityState === 'visible') this.audio.unlock();
    else this.audio.sleep();
  };
}