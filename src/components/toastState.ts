export type Kind = "success" | "error" | "warning" | "info";
export type Notice = {
  id: number;
  kind: Kind;
  message: string;
  leaving: boolean;
};
export const enterMs = 180,
  exitMs = 150;

export function createToast(publish: (notice?: Notice) => void) {
  let active: Notice | undefined;
  let sequence = 0;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function dismiss(id?: number) {
    if (!active || active.id !== id) return;
    clearTimeout(timer);
    active = undefined;
    publish();
  }

  function show(kind: Kind, message: string) {
    if (disposed) return;
    if (active?.kind === kind && active.message === message && !active.leaving)
      return active.id;
    clearTimeout(timer);
    const id = ++sequence;
    active = { kind, message, id, leaving: false };
    publish(active);
    timer = setTimeout(
      () => {
        if (active?.id !== id) return;
        active = { ...active, leaving: true };
        publish(active);
        timer = setTimeout(() => dismiss(id), exitMs);
      },
      enterMs + (kind === "error" ? 3000 : 2000),
    );
    return id;
  }

  return {
    api: {
      success: (message: string) => show("success", message),
      error: (message: string) => show("error", message),
      warning: (message: string) => show("warning", message),
      info: (message: string) => show("info", message),
      dismiss,
    },
    mount() {
      disposed = false;
      return () => {
        disposed = true;
        clearTimeout(timer);
        active = undefined;
      };
    },
  };
}
