// Debug: replay the phase-6 stress run for one seed and print the tail.
import { CONFIG } from '../src/config';
import { EventBus } from '../src/events';
import { Fx } from '../src/fx';
import { Game } from '../src/game';
import { mulberry32 } from '../src/rng';
import { Tree } from '../src/tree';

const STEP = 1 / CONFIG.sim.hz;
const seed = Number(process.argv[2] ?? 1225);
const W = 390;
const H = 844;
const bus = new EventBus();
const fx = new Fx({ bus, rng: mulberry32(seed ^ 0x9e3779b9), width: W, height: H, reducedMotion: () => false });
const game = new Game({ width: W, height: H, seed, bus, fx });
const tree = new Tree({ bus, fx, rng: mulberry32(seed ^ 0x7f4a7c15), width: W, height: H });
const tapRng = mulberry32(seed ^ 0x51ed270b);

const rows: string[] = [];
const steps = 10 * 60 * 60;
for (let i = 0; i < steps; i += 1) {
  game.step(STEP);
  fx.step(STEP);
  tree.step(STEP);
  if (tapRng() < 0.08) {
    const alive = game.objects.filter((o) => !o.gone);
    if (alive.length > 0 && tapRng() < 0.7) {
      const o = alive[Math.floor(tapRng() * alive.length)];
      game.tapAt(o.x, o.y);
    } else {
      game.tapAt(tapRng() * W, tapRng() * H);
    }
  }
  if (i > steps - 60 * 60 * 3) {
    const alive = game.objects.filter((o) => !o.gone);
    rows.push(
      `t=${game.time.toFixed(2)} n=${alive.length} belowMinFor=${game.belowMinFor.toFixed(2)} [${alive.map((o) => o.type).join(',')}]`,
    );
  }
}
// Print only rows where the count changed or dipped below 6.
let prev = -1;
for (const r of rows) {
  const n = Number(r.match(/n=(\d+)/)![1]);
  if (n !== prev || n < 6) console.log(r);
  prev = n;
}
console.log('final count:', game.objects.filter((o) => !o.gone).length, 'totalPops:', game.totalPops);