type Open = (data: { history: string }) => void;
let waiting: string | undefined;
let handler: Open | undefined;
export function queueHistory(history: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(history)) return;
  if (handler) handler({ history });
  else waiting = history;
}
export function onHistory(open: Open) {
  handler = open;
  if (waiting) open({ history: waiting });
  waiting = undefined;
  return () => {
    if (handler === open) handler = undefined;
  };
}
