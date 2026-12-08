// For platforms that run the installation's own code (runtime/ts/platform/intent.tools.ts runs the
// compiler's parser, which needs `Math.random` to load and to work). In a test an app's own
// randomness throws (norandom.ts); the guard keeps the host's function under a symbol, and a platform
// takes it for its own code only: while its modules load (this module first, hostrandom-end.ts last)
// and inside `asHost`. Outside a test there is no guard and nothing changes.
const host = (globalThis as Record<symbol, unknown>)[Symbol.for("intent.host.random")] as (() => number) | undefined;
let guard: (() => number) | undefined;

function on(): boolean {
  if (!host || Math.random === host) return false;
  guard = Math.random;
  Math.random = host;
  return true;
}

export function off(): void {
  if (guard) Math.random = guard;
  guard = undefined;
}

/** Run the installation's code with the host's randomness; what it gives must not depend on it. */
export function asHost<T>(f: () => T): T {
  const mine = on();
  try {
    return f();
  } finally {
    if (mine) off();
  }
}

on();
