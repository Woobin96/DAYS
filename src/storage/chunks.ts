type Store = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};
// Publish a new generation only after every UTF-8 chunk is durable.
export function chunkStore(store: Store) {
  let queue = Promise.resolve();
  function serial<T>(operation: () => Promise<T>) {
    const job = queue.then(operation);
    queue = job.then(
      () => {},
      () => {},
    );
    return job;
  }
  async function manifest(key: string) {
    const raw = await store.getItem(key);
    if (!raw) return [];
    const [slot, count] = JSON.parse(raw);
    if (
      !["a", "b"].includes(slot) ||
      !Number.isSafeInteger(count) ||
      count < 1 ||
      count > 10000
    )
      throw Error("storage");
    return Array.from({ length: count }, (_, i) => key + "." + slot + "." + i);
  }
  async function erase(keys: string[]) {
    for (const k of keys) await store.removeItem(k);
  }
  return {
    getItem: (key: string) =>
      serial(async () => {
        const keys = await manifest(key);
        if (!keys.length) return null;
        let value = "";
        for (const k of keys) {
          const part = await store.getItem(k);
          if (part === null) throw Error("storage");
          value += part;
        }
        return value;
      }),
    setItem: (key: string, value: string) =>
      serial(async () => {
        const old = await manifest(key);
        const slot = old[0]?.startsWith(key + ".a.") ? "b" : "a";
        const keys: string[] = [];
        const parts = value.match(/.{1,450}/gsu) ?? [""];
        try {
          for (const part of parts) {
            const k = key + "." + slot + "." + keys.length;
            keys.push(k);
            await store.setItem(k, part);
          }
          await store.setItem(key, JSON.stringify([slot, keys.length]));
        } catch (error) {
          await erase(keys);
          throw error;
        }
        await erase(old);
      }),
    removeItem: (key: string) =>
      serial(async () => {
        const keys = await manifest(key);
        await store.removeItem(key);
        await erase(keys);
      }),
  };
}
