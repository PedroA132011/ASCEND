import { useState, type FormEvent } from "react";
import { Emblem, SystemWindow } from "./SystemWindows";
import {
  findAccountByEmail,
  getPasswordChecks,
  loadRegisteredAccounts,
  loginLocalAccount,
  registerLocalAccount,
  resetLocalPassword,
  type StoredAccount,
} from "./auth";
import { normalizeHandle, type ActivePeer } from "./community";

type AuthMode = "login" | "register" | "recovery";

export function AuthGateway({
  activePeers,
  onAuthenticated,
}: {
  activePeers: ActivePeer[];
  onAuthenticated: (account: StoredAccount, options: { isNew: boolean }) => void;
}) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [registeredAccounts] = useState(() => loadRegisteredAccounts());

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
  const [recoveryAccountName, setRecoveryAccountName] = useState("");
  const [recoveryCodeSent, setRecoveryCodeSent] = useState("");
  const [recoveryCodeInput, setRecoveryCodeInput] = useState("");
  const [recoveryNewPass, setRecoveryNewPass] = useState("");
  const [recoveryConfirmPass, setRecoveryConfirmPass] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const passChecks = getPasswordChecks(regPassword);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError("");
    setSuccess("");
    if (next !== "recovery") {
      setRecoveryCodeSent("");
      setRecoveryCodeInput("");
      setRecoveryNewPass("");
      setRecoveryConfirmPass("");
    }
  }

  async function handleLoginSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const result = await loginLocalAccount({
        identifier,
        password: loginPassword,
        remember,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSuccess(`Acesso autorizado para ${result.account.displayName}. Inicializando sistema...`);
      window.setTimeout(() => onAuthenticated(result.account, { isNew: false }), 220);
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
      const result = await registerLocalAccount({
        displayName,
        username: username || normalizeHandle(displayName, ""),
        email,
        password: regPassword,
        confirmPassword,
        acceptedTerms,
        remember,
        peers: activePeers,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSuccess(`Conta ${result.account.username} registrada! Preparando terminal...`);
      window.setTimeout(() => onAuthenticated(result.account, { isNew: true }), 260);
    } finally {
      setLoading(false);
    }
  }

  function handleRecoveryRequest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const found = findAccountByEmail(recoveryEmail);
    if (!found) {
      setError("Nenhuma conta local encontrada com esse endereço de e-mail.");
      return;
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setRecoveryAccountName(found.displayName);
    setRecoveryCodeSent(code);
    setSuccess(
      `Instruções geradas para ${found.displayName}. Utilize o código local abaixo para redefinir sua senha.`,
    );
  }

  async function handleRecoveryReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (recoveryCodeInput.trim() !== recoveryCodeSent) {
      setError("Código de verificação incorreto.");
      return;
    }
    setLoading(true);
    try {
      const result = await resetLocalPassword(recoveryEmail, recoveryNewPass, recoveryConfirmPass);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setIdentifier(recoveryEmail);
      setLoginPassword("");
      setRecoveryCodeSent("");
      setMode("login");
      setSuccess("Senha redefinida com sucesso. Faça login com sua nova senha.");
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
          <p className="auth-subtitle">Comece sua jornada de evolução.</p>
          <div className="auth-status-row">
            <span className="badge">
              <span className="signal" /> SISTEMA INICIALIZADO
            </span>
            {activePeers.length > 0 && (
              <span className="badge self-badge">
                {activePeers.length}{" "}
                {activePeers.length === 1 ? "JOGADOR ATIVO" : "JOGADORES ATIVOS"} NESTE NAVEGADOR
              </span>
            )}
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
              {registeredAccounts.length === 0 && (
                <div className="privacy-safe-box">
                  <span className="tech">// PRIMEIRO ACESSO</span>
                  <p>
                    Ainda não há conta cadastrada neste navegador. Crie sua conta para desbloquear o
                    painel e o chat com nome único.
                  </p>
                  <button
                    type="button"
                    className="secondary mt-2"
                    onClick={() => switchMode("register")}
                  >
                    Criar minha primeira conta
                  </button>
                </div>
              )}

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
                {loading ? "Inicializando acesso..." : "Entrar"}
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
              {!recoveryCodeSent ? (
                <form onSubmit={handleRecoveryRequest} className="operation-form">
                  <p>
                    Informe o e-mail cadastrado neste navegador para iniciar a recuperação local da
                    sua conta.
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
                  <button type="submit" className="cta auth-submit">
                    Enviar instruções de recuperação
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRecoveryReset} className="operation-form">
                  <div className="privacy-safe-box">
                    <span className="tech">
                      // CÓDIGO DE VERIFICAÇÃO LOCAL ({recoveryAccountName})
                    </span>
                    <p>
                      Como os dados ficam no dispositivo (sem servidor de e-mail externo), use este
                      código para validar a redefinição:{" "}
                      <strong className="tech">{recoveryCodeSent}</strong>
                    </p>
                  </div>
                  <label className="field">
                    <span>Código de verificação</span>
                    <input
                      type="text"
                      required
                      value={recoveryCodeInput}
                      onChange={(e) => setRecoveryCodeInput(e.target.value)}
                      placeholder="6 dígitos"
                    />
                  </label>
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
            <strong>Armazenamento no dispositivo:</strong> Suas contas, progresso, missões, hábitos
            e mensagens ficam salvos localmente neste navegador (localStorage e IndexedDB), sem
            envio para servidores externos.
          </p>
          <p>
            <strong>Identidade única na comunidade:</strong> Cada conta registrada deve possuir um
            nome de jogador e um @usuário exclusivos. Seu e-mail e credenciais nunca são expostos em
            perfis públicos ou no ranking.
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
