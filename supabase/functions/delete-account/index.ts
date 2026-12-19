import { leased, revoke } from "../_shared/gc-security.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { removeAccount } from "./flow.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, result: string) =>
  Response.json({ result }, { status, headers });
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });
  if (request.method !== "POST") return reply(405, "invalid");
  const bearer = request.headers.get("authorization") ?? "";
  if (!/^Bearer [^\s]+$/i.test(bearer)) return reply(401, "unauthorized");
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key = Deno.env.get("SUPABASE_ANON_KEY")!;
    const auth = {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    };
    const user = createClient(url, key, {
      auth,
      global: { headers: { Authorization: bearer } },
    });
    const proof = createClient(url, key, { auth });
    const admin = createClient(
      url,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth },
    );
    const body = await request.json();
    const caller = await user.auth.getUser(bearer.slice(7));
    if (caller.error || !caller.data.user) return reply(401, "unauthorized");
    const result = await leased(admin, caller.data.user.id, async (commit) =>
      removeAccount(body, {
        async unlink(id) {
          await revoke(admin, id, commit);
        },
        async current() {
          const { data, error } = await user.auth.getUser(bearer.slice(7));
          if (error || !data.user.email_confirmed_at || !data.user.email)
            throw Error("auth");
          const { data: profile, error: denied } = await user
            .from("profiles")
            .select("id")
            .eq("id", data.user.id)
            .single();
          if (denied || profile.id !== data.user.id) throw Error("session");
          return { id: data.user.id, email: data.user.email };
        },
        async send(email) {
          const { error } = await proof.auth.signInWithOtp({
            email,
            options: { shouldCreateUser: false },
          });
          if (error) throw Error("mail");
        },
        async verify(email, token) {
          const { data, error } = await proof.auth.verifyOtp({
            email,
            token,
            type: "email",
          });
          if (error || !data.user || !data.session) throw Error("proof");
          const { error: failed } = await proof.auth.signOut({
            scope: "local",
          });
          if (failed) throw Error("proof");
          return data.user.id;
        },
        async files(owner_id) {
          const { data, error } = await admin.rpc("days_removal_files", {
            owner_id,
          });
          if (error || !Array.isArray(data)) throw Error("files");
          return data.map((row: { path: string }) => row.path);
        },
        async remove(paths) {
          const { error } = await admin.storage
            .from("dday-images")
            .remove(paths);
          if (error) throw Error("storage");
        },
        async destroy(id) {
          const { data, error } = await admin.auth.admin.deleteUser(id, false);
          if (error || data.user?.id !== id) throw Error("account");
        },
      }),
    );
    return reply(200, result);
  } catch {
    return reply(400, "not_completed");
  }
});
