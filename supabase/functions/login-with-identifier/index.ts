import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeHandle(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  return clean ? `@${clean}` : "";
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function clientIpFrom(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "unknown";
  return fwd.split(",")[0].trim().slice(0, 64) || "unknown";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método não permitido." }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? serviceRoleKey;

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return jsonResponse({ error: "Configuração do servidor indisponível." }, 500);
  }

  let payload: { identifier?: unknown; password?: unknown };
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: "Requisição inválida." }, 400);
  }

  const rawIdentifier = typeof payload.identifier === "string" ? payload.identifier.trim() : "";
  const password = typeof payload.password === "string" ? payload.password : "";

  if (!rawIdentifier || !password || rawIdentifier.length > 160 || password.length > 256) {
    return jsonResponse({ error: "Credenciais inválidas." }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const ip = clientIpFrom(req);
  const ipKey = `ip:${ip}`;
  const isEmail = EMAIL_REGEX.test(rawIdentifier);
  const normalizedTarget = isEmail ? rawIdentifier.toLowerCase() : normalizeHandle(rawIdentifier);
  const targetKey = `id:${normalizedTarget || "invalid"}`;

  const [{ data: ipAllowed }, { data: targetAllowed }] = await Promise.all([
    adminClient.rpc("check_login_rate_limit", { p_key: ipKey, p_action: "check" }),
    adminClient.rpc("check_login_rate_limit", { p_key: targetKey, p_action: "check" }),
  ]);

  if (ipAllowed === false || targetAllowed === false) {
    return jsonResponse(
      { error: "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente." },
      429,
    );
  }

  let resolvedEmail: string | null = isEmail ? rawIdentifier.toLowerCase() : null;

  if (!resolvedEmail) {
    if (!normalizedTarget || normalizedTarget.length < 3) {
      await Promise.all([
        adminClient.rpc("check_login_rate_limit", { p_key: ipKey, p_action: "fail" }),
        adminClient.rpc("check_login_rate_limit", { p_key: targetKey, p_action: "fail" }),
      ]);
      return jsonResponse({ error: "Credenciais inválidas." }, 401);
    }

    const { data: profileRow } = await adminClient
      .from("profiles")
      .select("id")
      .ilike("username", normalizedTarget)
      .maybeSingle();

    if (profileRow?.id) {
      const { data: userRes } = await adminClient.auth.admin.getUserById(profileRow.id);
      resolvedEmail = userRes.user?.email ?? null;
    }
  }

  if (!resolvedEmail) {
    await Promise.all([
      adminClient.rpc("check_login_rate_limit", { p_key: ipKey, p_action: "fail" }),
      adminClient.rpc("check_login_rate_limit", { p_key: targetKey, p_action: "fail" }),
    ]);
    return jsonResponse({ error: "Credenciais inválidas." }, 401);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
    email: resolvedEmail,
    password,
  });

  if (authError || !authData.session) {
    await Promise.all([
      adminClient.rpc("check_login_rate_limit", { p_key: ipKey, p_action: "fail" }),
      adminClient.rpc("check_login_rate_limit", { p_key: targetKey, p_action: "fail" }),
    ]);
    return jsonResponse({ error: "Credenciais inválidas." }, 401);
  }

  await Promise.all([
    adminClient.rpc("check_login_rate_limit", { p_key: ipKey, p_action: "reset" }),
    adminClient.rpc("check_login_rate_limit", { p_key: targetKey, p_action: "reset" }),
  ]);

  return jsonResponse({
    session: {
      access_token: authData.session.access_token,
      refresh_token: authData.session.refresh_token,
      expires_in: authData.session.expires_in,
      expires_at: authData.session.expires_at,
      token_type: authData.session.token_type,
    },
  });
});
