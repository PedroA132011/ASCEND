import { useEffect, useState, type FormEvent } from "react";
import { Emblem, SystemWindow } from "./SystemWindows";
import { normalizeHandle } from "./community";
import {
  completePasswordRecovery,
  getPasswordChecks,
  loginWithIdentifier,
  registerCloudAccount,
  requestPasswordRecovery,
} from "./services/authService";

type AuthMode = "login" | "register" | "recovery";

export function AuthGateway({
  passwordRecoveryPending = false,
  onClearPasswordRecovery,
  onAuthenticated,
}: {
  passwordRecoveryPending?: boolean;
  onClearPasswordRecovery?: () => void;
  onAuthenticated: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>(passwordRecoveryPending ? "recovery" : "login");

  // Login fields
  const [identifier, setIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [remember, setRemember] = useState(true);

  // Register fields
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [email, setEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showRegPass, setShowRegPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Password recovery fields
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryEmailSent, setRecoveryEmailSent] = useState(false);
  const [recoveryNewPass, setRecoveryNewPass] = useState("");
  const [recoveryConfirmPass, setRecoveryConfirmPass] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (passwordRecoveryPending) {
      setMode("recovery");
      setError("");
      setSuccess("Link de recuperação validado. Defina sua nova senha abaixo.");
    }
  }, [passwordRecoveryPending]);

  const passChecks = getPasswordChecks(regPassword);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setSuccess("");
    if (next !== "recovery") {
      setRecoveryEmailSent(false);
      setRecoveryNewPass("");
      setRecoveryConfirmPass("");
      onClearPasswordRecovery?.();
    }
  }

  async function handleLoginSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const result = await loginWithIdentifier(identifier, loginPassword);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (!remember) {
        try {
          sessionStorage.setItem("ascend.ephemeralSession", "1");
        } catch {
          /* ignore */
        }
      } else {
        try {
          sessionStorage.removeItem("ascend.ephemeralSession");
        } catch {
          /* ignore */
        }
      }
      setSuccess("Acesso autorizado. Inicializando sistema sincronizado...");
      onAuthenticated();
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const result = await registerCloudAccount({
        displayName,
        username: username || normalizeHandle(displayName, ""),
        email,
        password: regPassword,
        confirmPassword,
        acceptedTerms,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.needsEmailConfirmation) {
        setSuccess(
          `Conta registrada para ${result.email}! Confirme o link enviado ao seu e-mail para entrar.`,
        );
        setIdentifier(result.email);
        setMode("login");
        return;
      }
      setSuccess("Conta registrada! Preparando terminal sincronizado...");
      onAuthenticated();
    } finally {
      setLoading(false);
    }
  }

  async function handleRecoveryRequest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const result = await requestPasswordRecovery(recoveryEmail);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setRecoveryEmailSent(true);
      setSuccess(
        "Se houver uma conta associada a este e-mail, enviaremos um link seguro de redefinição.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleRecoveryReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const result = await completePasswordRecovery(recoveryNewPass, recoveryConfirmPass);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setRecoveryNewPass("");
      setRecoveryConfirmPass("");
      onClearPasswordRecovery?.();
      setSuccess("Senha atualizada com sucesso! Inicializando seu terminal...");
      onAuthenticated();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="particle-field auth-particles" aria-hidden="true">
        <svg viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice">
          {Array.from({ length: 48 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 173 + 41) % 1200}
              cy={(i * 97 + 28) % 720}
              r={i % 6 === 0 ? 2.2 : 1.1}
            />
          ))}
        </svg>
      </div>

      <main id="conteudo" className="auth-main">
        <section className="auth-hero">
          <div className="auth-brand-row">
            <Emblem />
            <div>
              <div className="eyebrow">ASCEND SYSTEM // PORTAL DE ACESSO</div>
              <h1 className="auth-logo-title">ASCEND</h1>
            </div>
          </div>
          <p className="auth-slogan tech">SEU POTENCIAL AINDA NÃO FOI ALCANÇADO</p>
          <p className="auth-subtitle">Comece sua jornada de evolução sincronizada.</p>
          <div className="auth-status-row">
            <span className="badge">
              <span className="signal" /> SISTEMA CONECTADO À NUVEM
            </span>
          </div>
        </section>

        <section
          className="panel auth-card"
          aria-label={
            mode === "login"
              ? "Área de login do ASCEND"
              : mode === "register"
                ? "Criação de conta no ASCEND"
                : "Recuperação de senha"
          }
        >
          <div className="window-kicker eyebrow">
            {mode === "login"
              ? "// AUTENTICAÇÃO DO JOGADOR"
              : mode === "register"
                ? "// REGISTRO DE NOVO JOGADOR"
                : "// RECUPERAÇÃO DE ACESSO"}
          </div>

          {mode !== "recovery" && (
            <div className="auth-mode-tabs" role="tablist" aria-label="Modo de acesso">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={mode === "login" ? "cta" : "secondary"}
                onClick={() => switchMode("login")}
              >
                Entrar
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                className={mode === "register" ? "cta" : "secondary"}
                onClick={() => switchMode("register")}
              >
                Criar conta
              </button>
            </div>
          )}

          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          {success && (
            <p className="auth-success" role="status">
              {success}
            </p>
          )}

          {mode === "login" && (
            <form onSubmit={handleLoginSubmit} className="operation-form">
              <label className="field">
                <span>E-mail ou nome de usuário</span>
                <input
                  type="text"
                  name="identifier"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="seu@email.com ou @usuario"
                />
              </label>

              <label className="field">
                <span>Senha</span>
                <div className="password-input-wrap">
                  <input
                    type={showLoginPass ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Digite sua senha"
                  />
                  <button
                    type="button"
                    className="secondary password-toggle"
                    aria-pressed={showLoginPass}
                    onClick={() => setShowLoginPass((s) => !s)}
                  >
                    {showLoginPass ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
              </label>

              <div className="auth-form-row">
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  Lembrar sessão
                </label>
                <button
                  type="button"
                  className="auth-text-link"
                  onClick={() => switchMode("recovery")}
                >
                  Esqueceu sua senha?
                </button>
              </div>

              <button type="submit" className="cta auth-submit" disabled={loading}>
                {loading ? "Validando acesso..." : "Entrar"}
              </button>

              <p className="auth-switch-hint">
                Ainda não possui conta no sistema?{" "}
                <button
                  type="button"
                  className="auth-text-link"
                  onClick={() => switchMode("register")}
                >
                  Criar conta
                </button>
              </p>
            </form>
          )}

          {mode === "register" && (
            <form onSubmit={handleRegisterSubmit} className="operation-form">
              <label className="field">
                <span>Nome do jogador (único)</span>
                <input
                  type="text"
                  name="displayName"
                  required
                  maxLength={42}
                  value={displayName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDisplayName(val);
                    if (!usernameTouched) {
                      setUsername(normalizeHandle(val, ""));
                    }
                    if (error) setError("");
                  }}
                  placeholder="Ex.: Sung Jin-Woo"
                />
              </label>

              <label className="field">
                <span>Nome de usuário único</span>
                <input
                  type="text"
                  name="username"
                  required
                  maxLength={25}
                  value={username}
                  onChange={(e) => {
                    setUsernameTouched(true);
                    setUsername(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="@usuario"
                />
              </label>
              <p className="auth-hint-note">
                Condição de unicidade: não é permitido cadastrar dois jogadores com o mesmo nome ou
                @usuário.
              </p>

              <label className="field">
                <span>E-mail</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="voce@exemplo.com"
                />
              </label>

              <label className="field">
                <span>Senha</span>
                <div className="password-input-wrap">
                  <input
                    type={showRegPass ? "text" : "password"}
                    name="password"
                    autoComplete="new-password"
                    required
                    value={regPassword}
                    onChange={(e) => {
                      setRegPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Crie uma senha forte"
                  />
                  <button
                    type="button"
                    className="secondary password-toggle"
                    aria-pressed={showRegPass}
                    onClick={() => setShowRegPass((s) => !s)}
                  >
                    {showRegPass ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
              </label>

              <ul className="password-rules" aria-label="Requisitos da senha">
                <li className={passChecks.minLength ? "valid" : ""}>Mínimo de 8 caracteres</li>
                <li className={passChecks.hasUpper ? "valid" : ""}>Uma letra maiúscula</li>
                <li className={passChecks.hasLower ? "valid" : ""}>Uma letra minúscula</li>
                <li className={passChecks.hasNumber ? "valid" : ""}>Pelo menos um número</li>
              </ul>

              <label className="field">
                <span>Confirmar senha</span>
                <div className="password-input-wrap">
                  <input
                    type={showConfirmPass ? "text" : "password"}
                    name="confirmPassword"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="Repita a senha"
                  />
                  <button
                    type="button"
                    className="secondary password-toggle"
                    aria-pressed={showConfirmPass}
                    onClick={() => setShowConfirmPass((s) => !s)}
                  >
                    {showConfirmPass ? "Ocultar" : "Mostrar"}
                  </button>
                </div>
              </label>

              <div className="auth-terms-row">
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                  />
                  Aceito os Termos de Uso e a Política de Privacidade
                </label>
                <button
                  type="button"
                  className="auth-text-link"
                  onClick={() => setShowTermsModal(true)}
                >
                  Ler termos
                </button>
              </div>

              <button type="submit" className="cta auth-submit" disabled={loading}>
                {loading ? "Registrando jogador..." : "Criar minha conta"}
              </button>

              <p className="auth-switch-hint">
                Já possui uma conta?{" "}
                <button
                  type="button"
                  className="auth-text-link"
                  onClick={() => switchMode("login")}
                >
                  Entrar
                </button>
              </p>
            </form>
          )}

          {mode === "recovery" && (
            <div className="operation-form">
              {passwordRecoveryPending ? (
                <form onSubmit={handleRecoveryReset} className="operation-form">
                  <label className="field">
                    <span>Nova senha</span>
                    <input
                      type="password"
                      required
                      value={recoveryNewPass}
                      onChange={(e) => setRecoveryNewPass(e.target.value)}
                      placeholder="Mínimo 8 caracteres, maiúscula, minúscula e número"
                    />
                  </label>
                  <label className="field">
                    <span>Confirmar nova senha</span>
                    <input
                      type="password"
                      required
                      value={recoveryConfirmPass}
                      onChange={(e) => setRecoveryConfirmPass(e.target.value)}
                      placeholder="Repita a nova senha"
                    />
                  </label>
                  <button type="submit" className="cta auth-submit" disabled={loading}>
                    {loading ? "Atualizando..." : "Redefinir senha"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRecoveryRequest} className="operation-form">
                  <p>
                    Informe o e-mail cadastrado na sua conta para receber um link seguro de
                    redefinição de senha.
                  </p>
                  <label className="field">
                    <span>E-mail cadastrado</span>
                    <input
                      type="email"
                      required
                      value={recoveryEmail}
                      onChange={(e) => {
                        setRecoveryEmail(e.target.value);
                        if (error) setError("");
                      }}
                      placeholder="voce@exemplo.com"
                    />
                  </label>
                  <button
                    type="submit"
                    className="cta auth-submit"
                    disabled={loading || recoveryEmailSent}
                  >
                    {loading
                      ? "Enviando..."
                      : recoveryEmailSent
                        ? "Link enviado"
                        : "Enviar e-mail de recuperação"}
                  </button>
                </form>
              )}

              <button type="button" className="secondary" onClick={() => switchMode("login")}>
                Voltar para o login
              </button>
            </div>
          )}
        </section>
      </main>

      {showTermsModal && (
        <SystemWindow
          title="Termos de Uso e Política de Privacidade"
          kicker="// PROTOCOLO DO TERMINAL ASCEND"
          close={() => setShowTermsModal(false)}
        >
          <p>
            <strong>Sincronização em nuvem:</strong> Suas contas, progresso, missões, hábitos e
            mensagens são armazenados com segurança no Supabase com isolamento por usuário (RLS)
            para permitir acesso e sincronização em tempo real entre dispositivos.
          </p>
          <p>
            <strong>Identidade única na comunidade:</strong> Cada conta registrada possui nome de
            jogador e @usuário exclusivos. Seu e-mail e credenciais nunca são expostos em perfis
            públicos ou no ranking.
          </p>
          <div className="action-row">
            <button
              type="button"
              autoFocus
              className="cta"
              onClick={() => {
                setAcceptedTerms(true);
                setShowTermsModal(false);
              }}
            >
              Entendi e aceitar
            </button>
          </div>
        </SystemWindow>
      )}
    </div>
  );
}
