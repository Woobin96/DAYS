// Keep the deletion decision independent of the HTTP adapter. Target IDs come only from Auth.
export type Identity = { id: string; email: string };
type Removal = {
  current: () => Promise<Identity>;
  send: (email: string) => Promise<void>;
  verify: (email: string, code: string) => Promise<string>;
  unlink: (id: string) => Promise<void>;
  files: (id: string) => Promise<string[]>;
  remove: (paths: string[]) => Promise<void>;
  destroy: (id: string) => Promise<void>;
};
export async function removeAccount(body: unknown, api: Removal) {
  const { id, email } = await api.current();
  if (!id || !email || !body || typeof body !== "object")
    throw Error("invalid");
  if ("action" in body && body.action === "send") {
    await api.send(email);
    return "sent";
  }
  if (!(
    "action" in body &&
    body.action === "delete" &&
    "confirm" in body &&
    body.confirm === "회원 탈퇴" &&
    "code" in body &&
    typeof body.code === "string" &&
    /^\d{6,10}$/.test(body.code)
  ))
    throw Error("confirm");
  if ((await api.verify(email, body.code)) !== id) throw Error("identity");
  const stillActive = async () => {
    const session = await api.current();
    if (session.id !== id || session.email !== email) throw Error("session");
  };
  await stillActive();
  await api.unlink(id);
  // Re-read page one after each batch. Never skip keys after a partial removal.
  for (let i = 0; i <= 50; i++) {
    const paths = await api.files(id);
    if (!paths.length) {
      await stillActive();
      await api.destroy(id);
      return "deleted";
    }
    if (
      i === 50 ||
      paths.some(
        (p) =>
          !p.startsWith(id + "/") ||
          !/^([0-9a-f-]{36}\/){2}[0-9a-f-]{36}\.jpg$/.test(p),
      )
    )
      throw Error("storage");
    await api.remove(paths);
  }
  throw Error("retry");
}
