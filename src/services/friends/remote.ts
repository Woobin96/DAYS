import { supabase } from "../auth/client";
import { columns } from "./preferences";
import type { Remote } from "./sync";
export const remote: Remote = {
  async read(owner) {
    const { data, error } = await supabase()
      .from("profiles")
      .select(columns)
      .eq("id", owner)
      .single();
    if (error) throw Error("read");
    return data;
  },
  async write(owner, revision, p) {
    const { data, error } = await supabase()
      .from("profiles")
      .update(p)
      .eq("id", owner)
      .eq("character_revision", revision)
      .select(columns)
      .single();
    if (error) throw Error("write");
    return data;
  },
};

export async function readCollection(
  owner: string,
  first?: string,
  keep = false,
) {
  const { data, error } = await supabase().rpc("days_friend_attend", {
    p_first: first ?? null,
    p_keep: keep,
    p_owner: owner,
  });
  if (error || !data) throw Error(error?.code ?? "empty");
  return data;
}
export async function markSeen(owner: string, id: string) {
  const { data, error } = await supabase().rpc("days_friend_seen", {
    p_owner: owner,
    p_character: id,
  });
  if (error || data !== true) throw Error("seen");
}
