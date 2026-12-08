import { supabase } from "../lib/supabase";
import { getPasswordChecks, isPasswordStrong, isValidEmail } from "../auth";
import { normalizeHandle, normalizePlayerName } from "../community";

export { getPasswordChecks, isPasswordStrong, isValidEmail };

export type AuthRegisterResult =
  | { ok: true; needsEmailConfirmation: boolean; email: string }
  | { ok: false; error: string };

export type AuthLoginResult =
  | { ok: true }
  | { ok: false; error: string };

export async function validateRemoteIdentity(
  displayName: string,
  username: string,
): Promise<
  { ok: true; cleanName: string; cleanUsername: string } | { ok: false; error: string }
> {
  const cleanName = displayName.trim().replace(/\s+/g, " ").slice(0, 42);
  if (cleanName.length < 2) {
    return { ok: false, error: "O nome do jogador deve ter pelo menos 2 caracteres." };
  }

  const normalizedName = normalizePlayerName(cleanName);
  if (normalizedName.length < 2) {
    return { ok: false, error: "O nome do jogador deve ter pelo menos 2 caracteres válidos." };
  }

  const desiredHandle = normalizeHandle(username || cleanName, "");
  if (!desiredHandle || desiredHandle.length < 3) {
    return {
      ok: false,
      error: "Informe um nome de usuário único com pelo menos 2 caracteres válidos.",
    };
  }

  const { data, error } = await supabase.rpc("check_identity_available", {
    p_display_name: cleanName,
    p_username: desiredHandle,
  });

  if (error || !data || typeof data !== "object") {
    return {
      ok: false,
      error: "Não foi possível validar a disponibilidade do nome no servidor.",
    };
  }

  const res = data as {
    available?: boolean;
    display_name_taken?: boolean;
    username_taken?: boolean;
    normalized_username?: string;
  };

  if (res.display_name_taken) {
    return {
      ok: false,
      error: `Não é possível usar "${cleanName}": já existe um jogador registrado com esse nome.`,
    };
  }

  if (res.username_taken) {
    return {
      ok: false,
      error: `O identificador ${desiredHandle} já pertence a outro jogador.`,
    };
  }

  if (!res.available) {
    return {
      ok: false,
      error: "Informe um nome e @usuário válidos e exclusivos.",
    };
  }

  return {
    ok: true,
    cleanName,
    cleanUsername: res.normalized_username || desiredHandle,
  };
}

export async function loginWithIdentifier(
  identifier: string,
  password: string,
): Promise<AuthLoginResult> {
  const clean = identifier.trim();
  if (!clean || !password) {
    return { ok: false, error: "Preencha seu e-mail ou nome de usuário e a senha." };
  }

  if (isValidEmail(clean)) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: clean.toLowerCase(),
      password,
    });

    if (error || !data.session) {
      const msg = error?.message?.toLowerCase() ?? "";
      if (msg.includes("email not confirmed")) {
        return {
          ok: false,
          error: "Confirme seu e-mail pelo link enviado antes de entrar no sistema.",
        };
      }
      return { ok: false, error: "Credenciais inválidas." };
    }

    return { ok: true };
  }

  const cleanHandle = normalizeHandle(clean, "");
  if (!cleanHandle || cleanHandle.length < 3) {
    return { ok: false, error: "Credenciais inválidas." };
  }

  const { data, error } = await supabase.functions.invoke<{
    session?: {
      access_token: string;
      refresh_token: string;
    };
    error?: string;
  }>("login-with-identifier", {
    body: {
      identifier: cleanHandle,
      password,
    },
  });

  if (error) {
    let message = "Credenciais inválidas.";
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try {
        const body = (await ctx.json()) as { error?: string };
        if (body?.error) message = body.error;
      } catch {
        /* ignore parse error */
      }
    }
    return { ok: false, error: message };
  }

  if (!data?.session?.access_token || !data.session.refresh_token) {
    return { ok: false, error: data?.error || "Credenciais inválidas." };
  }

  const { error: sessionError } = await supabase.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });

  if (sessionError) {
    return { ok: false, error: "Não foi possível estabelecer a sessão autenticada." };
  }

  return { ok: true };
}

export async function registerCloudAccount({
  displayName,
  username,
  email,
  password,
  confirmPassword,
  acceptedTerms,
}: {
  displayName: string;
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}): Promise<AuthRegisterResult> {
  const cleanEmail = email.trim().toLowerCase();

  const identity = await validateRemoteIdentity(displayName, username);
  if (!identity.ok) {
    return identity;
  }

  if (!isValidEmail(cleanEmail)) {
    return { ok: false, error: "Informe um endereço de e-mail válido." };
  }

  if (!isPasswordStrong(password)) {
    return {
      ok: false,
      error: "A senha deve conter no mínimo 8 caracteres, letra maiúscula, minúscula e número.",
    };
  }

  if (password !== confirmPassword) {
    return { ok: false, error: "As senhas informadas não coincidem." };
  }

  if (!acceptedTerms) {
    return {
      ok: false,
      error: "É necessário aceitar os Termos de Uso e a Política de Privacidade.",
    };
  }

  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}${import.meta.env.BASE_URL || "/"}`
      : undefined;

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        display_name: identity.cleanName,
        username: identity.cleanUsername,
      },
    },
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("already registered") || msg.includes("already exists")) {
      return { ok: false, error: "Este e-mail já está vinculado a uma conta cadastrada." };
    }
    if (msg.includes("database error saving new user") || msg.includes("duplicate")) {
      return {
        ok: false,
        error: "Nome de jogador ou @usuário já está em uso. Escolha outro identificador.",
      };
    }
    return { ok: false, error: "Não foi possível concluir o cadastro. Verifique os dados." };
  }

  return {
    ok: true,
    needsEmailConfirmation: !data.session,
    email: cleanEmail,
  };
}

export async function requestPasswordRecovery(
  email: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    return { ok: false, error: "Informe um endereço de e-mail válido." };
  }

  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}${import.meta.env.BASE_URL || "/"}`
      : undefined;

  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo,
  });

  if (error) {
    return {
      ok: false,
      error: "Não foi possível enviar o e-mail de recuperação agora. Tente novamente.",
    };
  }

  return { ok: true };
}

export async function completePasswordRecovery(
  newPassword: string,
  confirmPassword: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isPasswordStrong(newPassword)) {
    return {
      ok: false,
      error: "A nova senha deve ter no mínimo 8 caracteres, letra maiúscula, minúscula e número.",
    };
  }

  if (newPassword !== confirmPassword) {
    return { ok: false, error: "As senhas informadas não coincidem." };
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return { ok: false, error: "Não foi possível atualizar a senha. Solicite um novo link." };
  }

  return { ok: true };
}

export async function logoutCloudSession(): Promise<void> {
  await supabase.auth.signOut();
}

export async function deleteCloudAccount(): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
    "delete-account",
    { method: "POST" },
  );

  if (error || !data?.ok) {
    return {
      ok: false,
      error: data?.error || "Não foi possível excluir a conta no servidor.",
    };
  }

  await supabase.auth.signOut();
  return { ok: true };
}
