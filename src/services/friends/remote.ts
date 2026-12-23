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
