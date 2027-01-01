export function logoSequence() {
  let count = 0,
    last = 0;
  return {
    reset() {
      count = 0;
    },
    tap(now: number) {
      if (now - last > 1500) count = 0;
      last = now;
      return ++count;
    },
  };
}
