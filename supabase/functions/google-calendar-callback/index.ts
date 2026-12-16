import {
  adminClient,
  hash,
  random,
  seal,
  unseal,
} from "../_shared/gc-security.ts";
// Google's browser redirect is public. Only a short-lived ticket is sent back.
// The original authenticated session AND the app's proof are required for exchange.
Deno.serve(async (req) => {
  const headers = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  };
  try {
    const params = new URL(req.url).searchParams,
      state = params.get("state");
    if (req.method !== "GET" || !state || params.getAll("state").length !== 1)
      throw Error();
    const db = adminClient();
    const { data: r, error } = await db
      .from("google_calendar_oauth")
      .delete()
      .eq("digest", await hash(state))
      .eq("stage", "start")
      .gt("expires", new Date().toISOString())
      .select()
      .single();
    if (error || !r) throw Error();
    const url = new URL(r.target);
    const code = params.get("code");
    if (!code || params.getAll("code").length !== 1 || params.has("error"))
      url.searchParams.set("gc", "denied");
    else {
      const ticket = random(),
        context = r.user_id + ":oauth";
      const verifier = await unseal(context, r.cipher);
      const saved = await db.from("google_calendar_oauth").insert({
        ...r,
        stage: "finish",
        digest: await hash(ticket),
        cipher: await seal(context, { code, verifier }),
        expires: new Date(Date.now() + 180000).toISOString(),
      });
      if (saved.error) throw Error();
      url.searchParams.set("gc", ticket);
    }
    return new Response(null, {
      status: 302,
      headers: { ...headers, Location: url.toString() },
    });
  } catch {
    return new Response("DAYS: Request expired. Return to MY and try again.", {
      status: 400,
      headers,
    });
  }
});
