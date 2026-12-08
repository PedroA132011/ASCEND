import { useEffect, useRef, useState, type FormEvent } from "react";
import { Panel, Switcher, uid } from "./OperationPages";
import { SystemWindow } from "./SystemWindows";
import { type PrivacySettings } from "./community";
import {
  categories,
  dayKey,
  displayDay,
  habitRate,
  shift,
  shortDay,
  type FocusLog,
  type Habit,
  type Mission,
} from "./operations";
import { parseBackupFile, SCHEMA_VERSION, type BackupParseResult } from "./storage";

const modes = ["Cronômetro", "Contagem regressiva", "Pomodoro"];
const clock = (s: number) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

export function Focus({
  logs,
  record,
  notify,
  onFocusStateChange,
}: {
  logs: FocusLog[];
  record: (x: FocusLog) => void;
  notify: (x: string) => void;
  onFocusStateChange?: (isFocusing: boolean) => void;
}) {
  const [mode, setMode] = useState(modes[0]);
  const [category, setCategory] = useState(categories[2]);
  const [minutes, setMinutes] = useState(15);
  const [phase, setPhase] = useState("Foco");
  const [stored, setStored] = useState(0);
  const [start, setStart] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const limit =
    mode === modes[0]
      ? Infinity
      : mode === "Pomodoro"
        ? phase === "Foco"
          ? 1500
          : 300
        : minutes * 60;
  const elapsed = Math.min(
    limit,
    stored + (start === null ? 0 : Math.max(0, Math.floor((tick - start) / 1000))),
  );

  function reset() {
    setStored(0);
    setStart(null);
  }
  function finish(amount: number) {
    if (amount > 0 && phase === "Foco") {
      record({ id: uid(), category, mode, seconds: amount, date: dayKey() });
    }
    reset();
  }

  useEffect(() => {
    onFocusStateChange?.(start !== null && phase === "Foco");
  }, [start, phase, onFocusStateChange]);

  useEffect(() => {
    if (start === null) return;
    const id = window.setInterval(() => setTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [start]);

  useEffect(() => {
    if (start !== null && elapsed >= limit) {
      finish(limit);
      if (mode === "Pomodoro") setPhase(phase === "Foco" ? "Pausa" : "Foco");
      notify(
        phase === "Foco"
          ? "Tempo concluído. Sessão de foco registrada."
          : "Pausa concluída. Pronto para o próximo ciclo.",
      );
    }
  }, [elapsed, limit, start]);

  return (
    <div className="detail-grid">
      <section className="panel timer-panel">
        <div className="eyebrow">// CÂMARA DE FOCO</div>
        <Switcher
          label="Modo do temporizador"
          items={modes}
          value={mode}
          onChange={(x) => {
            if (start === null && !stored) {
              setMode(x);
              setPhase("Foco");
            }
          }}
        />
        <div className="timer-face">
          <span className="badge">
            {mode === "Pomodoro" ? `${phase.toUpperCase()} · 25/5` : mode.toUpperCase()}
          </span>
          <div
            className="timer-digits"
            aria-label={`Tempo: ${clock(Number.isFinite(limit) ? limit - elapsed : elapsed)}`}
          >
            {clock(Number.isFinite(limit) ? limit - elapsed : elapsed)}
          </div>
          <p>
            {start !== null
              ? "Sessão em andamento"
              : stored
                ? "Sessão pausada"
                : "Aguardando início"}
          </p>
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Categoria</span>
            <select
              disabled={start !== null || !!stored}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {mode === modes[1] && (
            <label className="field">
              <span>Duração em minutos</span>
              <input
                type="number"
                min="1"
                max="180"
                value={minutes > 0 ? minutes : ""}
                disabled={start !== null || !!stored}
                onChange={(e) => {
                  const v = e.target.valueAsNumber;
                  setMinutes(Number.isNaN(v) ? 0 : Math.min(180, Math.max(0, Math.round(v))));
                }}
              />
            </label>
          )}
        </div>
        <div className="action-row">
          <button
            type="button"
            className="cta"
            disabled={
              mode === modes[1] && (!Number.isInteger(minutes) || minutes < 1 || minutes > 180)
            }
            onClick={() => {
              const now = Date.now();
              if (start === null) {
                setTick(now);
                setStart(now);
              } else {
                setStored(Math.min(limit, stored + Math.floor((now - start) / 1000)));
                setStart(null);
              }
            }}
          >
            {start !== null ? "Pausar" : stored ? "Continuar" : "Iniciar"}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              reset();
              setPhase("Foco");
            }}
          >
            Reiniciar
          </button>
          <button
            type="button"
            className="secondary"
            disabled={!elapsed || phase !== "Foco"}
            onClick={() => {
              finish(elapsed);
              notify("Sessão de foco registrada.");
            }}
          >
            Salvar sessão
          </button>
        </div>
        <p>Pausar mantém o tempo atual. Reiniciar descarta a sessão em andamento.</p>
      </section>

      <Panel title="Histórico de sessões" code="// REGISTROS DE FOCO">
        {logs.length ? (
          logs.slice(0, 12).map((x) => (
            <div className="quest history-row" key={x.id}>
              <div className="grow">
                <strong>{x.category}</strong>
                <p>
                  {x.mode} · {displayDay(x.date)}
                </p>
              </div>
              <span className="tech">{clock(x.seconds)}</span>
            </div>
          ))
        ) : (
          <p className="empty-state">Nenhuma sessão de foco registrada ainda.</p>
        )}
      </Panel>
    </div>
  );
}

export type AttributeEvent = { code: string; date: string };

export function Statistics({
  missions,
  habits,
  focus,
  events,
  baseXp,
  baseAttributes,
}: {
  missions: Mission[];
  habits: Habit[];
  focus: FocusLog[];
  events: AttributeEvent[];
  baseXp: number;
  baseAttributes: number;
}) {
  const [period, setPeriod] = useState("Semanal");
  const now = new Date();
  const buckets = Array.from(
    { length: period === "Anual" ? 12 : period === "Mensal" ? 6 : 7 },
    (_, i) => {
      if (period === "Anual") {
        const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
        return {
          start: dayKey(d),
          end: dayKey(i === 11 ? now : new Date(d.getFullYear(), d.getMonth() + 1, 0)),
          label: d.toLocaleDateString("pt-BR", { month: "short" }).slice(0, 3),
          length:
            i === 11 ? now.getDate() : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(),
        };
      }
      const step = period === "Mensal" ? 5 : 1;
      const end = shift(-(period === "Mensal" ? 5 - i : 6 - i) * step, now);
      return {
        start: dayKey(shift(1 - step, end)),
        end: dayKey(end),
        label: shortDay(end),
        length: step,
      };
    },
  );
  const charts = [
    ["Tempo de foco", "min"],
    ["Missões concluídas", "missões"],
    ["Progressão de XP", "XP"],
    ["Evolução de atributos", "pts"],
    ["Consistência dos hábitos", "%"],
  ];
  const data = buckets.map((b) => {
    const inRange = (d: string) => d >= b.start && d <= b.end;
    return [
      Math.round(focus.filter((x) => inRange(x.date)).reduce((s, x) => s + x.seconds, 0) / 60),
      missions.reduce((s, m) => s + m.logs.filter(inRange).length, 0),
      baseXp + missions.reduce((s, m) => s + m.logs.filter((d) => d <= b.end).length * m.xp, 0),
      baseAttributes + events.filter((x) => x.date <= b.end).length,
      habits.length
        ? Math.round(
            habits.reduce((s, h) => s + habitRate(h, new Date(`${b.end}T12:00:00`), b.length), 0) /
              habits.length,
          )
        : 0,
    ];
  });
  return (
    <>
      <div className="operation-toolbar">
        <p>Atividade e evolução sincronizadas na sua conta.</p>
        <Switcher
          label="Período das estatísticas"
          items={["Semanal", "Mensal", "Anual"]}
          value={period}
          onChange={setPeriod}
        />
      </div>
      <div className="operation-grid">
        {charts.map(([label, unit], idx) => {
          const vals = data.map((x) => x[idx]);
          const max = Math.max(...vals, 1);
          return (
            <Panel title={label} code={`// SÉRIE 0${idx + 1}`} key={label}>
              <div className="chart-series" role="list" aria-label={label}>
                {vals.map((v, i) => (
                  <div
                    key={buckets[i].end}
                    role="listitem"
                    aria-label={`${buckets[i].label}: ${v} ${unit}`}
                    title={`${v} ${unit}`}
                  >
                    <svg viewBox="0 0 18 100" preserveAspectRatio="none" aria-hidden="true">
                      <rect className="bar-track" x="2" width="14" height="100" rx="2" />
                      <rect
                        className="bar-fill"
                        x="2"
                        y={100 - (95 * v) / max}
                        width="14"
                        height={(95 * v) / max}
                        rx="2"
                      />
                    </svg>
                    <span>{buckets[i].label}</span>
                  </div>
                ))}
              </div>
              <p className="tech">
                {idx < 2 ? "Total no período" : "Último registro"}:{" "}
                {(idx < 2 ? vals.reduce((s, x) => s + x, 0) : vals.at(-1))?.toLocaleString("pt-BR")}{" "}
                {unit}
              </p>
            </Panel>
          );
        })}
      </div>
    </>
  );
}

export type Achievement = {
  id: string;
  name: string;
  description: string;
  title: string;
  reward: number;
  ready: boolean;
};

export function Achievements({
  items,
  history,
  claim,
  equip,
  title,
}: {
  items: Achievement[];
  history: Record<string, string>;
  claim: (a: Achievement) => void;
  equip: (name: string) => void;
  title: string;
}) {
  return (
    <>
      <div className="operation-toolbar">
        <p>
          Título equipado: <strong className="tech">{title}</strong>
        </p>
        <span className="badge">
          {Object.keys(history).length}/{items.length} RESGATADAS
        </span>
      </div>
      <div className="operation-grid">
        {items.map((a) => (
          <article className="panel record" key={a.id}>
            <div className="record-top">
              <span className="achievement-emblem" aria-hidden="true">
                ✦
              </span>
              <span className="badge">
                {history[a.id] ? "RESGATADA" : a.ready ? "DESBLOQUEADA" : "BLOQUEADA"}
              </span>
            </div>
            <h2>{a.name}</h2>
            <p>{a.description}</p>
            <p className="tech">
              Título: {a.title} · +{a.reward} pts de recompensa
            </p>
            <div className="action-row">
              {history[a.id] ? (
                <button
                  type="button"
                  className="secondary"
                  disabled={title === a.title}
                  onClick={() => equip(a.title)}
                >
                  {title === a.title ? "Equipado" : "Equipar título"}
                </button>
              ) : (
                <button type="button" className="cta" disabled={!a.ready} onClick={() => claim(a)}>
                  Resgatar conquista
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      <div className="mt-4">
        <Panel title="Histórico de conquistas" code="// MARCOS">
          {Object.keys(history).length ? (
            items
              .filter((a) => history[a.id])
              .map((a) => (
                <div className="quest" key={a.id}>
                  <strong className="grow">{a.name}</strong>
                  <span>{displayDay(history[a.id])}</span>
                </div>
              ))
          ) : (
            <p className="empty-state">Nenhuma conquista resgatada ainda.</p>
          )}
        </Panel>
      </div>
    </>
  );
}

export type Profile = {
  name: string;
  username: string;
  avatar: string;
  alerts: boolean;
  reminder: string;
  motion: boolean;
};

export type StorageOverview = {
  backend: "supabase" | "indexeddb" | "localstorage" | "default";
  syncStatus: "connecting" | "connected" | "reconnecting" | "error";
  lastSavedAt: string;
  missionsCount: number;
  goalsCount: number;
  habitsCount: number;
  focusCount: number;
  rewardsCount: number;
  localMigrationCount?: number;
};

export function Settings({
  profile,
  privacy,
  storageInfo,
  accountEmail,
  validateIdentity,
  save,
  savePrivacy,
  onExportBackup,
  onImportBackup,
  onClearAllData,
  onOpenMigration,
  onDeleteAccount,
  onReplayOpening,
  onLogout,
}: {
  profile: Profile;
  privacy: PrivacySettings;
  storageInfo: StorageOverview;
  accountEmail?: string;
  validateIdentity: (
    name: string,
    username: string,
  ) => Promise<
    { ok: true; cleanName: string; cleanUsername: string } | { ok: false; error: string }
  >;
  save: (p: Profile) => Promise<void>;
  savePrivacy: (next: PrivacySettings) => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (parsed: Extract<BackupParseResult, { ok: true }>) => Promise<void>;
  onClearAllData: () => Promise<void>;
  onOpenMigration?: () => void;
  onDeleteAccount?: () => Promise<void>;
  onReplayOpening: () => void;
  onLogout?: () => void;
}) {
  const [name, setName] = useState(profile.name);
  const [username, setUsername] = useState(profile.username);
  const [preview, setPreview] = useState(profile.avatar);
  const [reminder, setReminder] = useState(profile.reminder);
  const [alerts, setAlerts] = useState(profile.alerts);
  const [motion, setMotion] = useState(profile.motion);
  const [priv, setPriv] = useState<PrivacySettings>(privacy);
  const [error, setError] = useState("");
  const [identityError, setIdentityError] = useState("");
  const [backupError, setBackupError] = useState("");
  const [pendingImport, setPendingImport] = useState<Extract<
    BackupParseResult,
    { ok: true }
  > | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(profile.name);
    setUsername(profile.username);
    setPreview(profile.avatar);
    setReminder(profile.reminder);
    setAlerts(profile.alerts);
    setMotion(profile.motion);
  }, [profile]);

  useEffect(() => {
    setPriv(privacy);
  }, [privacy]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingPrefs(true);
    setIdentityError("");
    try {
      const check = await validateIdentity(name, username);
      if (!check.ok) {
        setIdentityError(check.error);
        return;
      }
      setName(check.cleanName);
      setUsername(check.cleanUsername);
      await save({
        name: check.cleanName,
        username: check.cleanUsername,
        avatar: preview,
        alerts,
        reminder,
        motion,
      });
      await savePrivacy(priv);
    } catch (err) {
      setIdentityError(err instanceof Error ? err.message : "Erro ao salvar preferências.");
    } finally {
      setSavingPrefs(false);
    }
  }

  function handleBackupFile(file: File | undefined) {
    if (!file) return;
    setBackupError("");
    if (file.size > 5_000_000) {
      setBackupError("O arquivo de backup excede o limite de 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = parseBackupFile(String(reader.result ?? ""));
      if (!result.ok) {
        setBackupError(result.error);
      } else {
        setPendingImport(result);
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.onerror = () => {
      setBackupError("Não foi possível ler o arquivo selecionado.");
    };
    reader.readAsText(file);
  }

  return (
    <div className="grid gap-4">
      <form onSubmit={submit} className="detail-grid">
        <Panel title="Perfil do jogador" code="// IDENTIDADE">
          {accountEmail && (
            <div className="privacy-safe-box">
              <span className="tech">// CONTA CONECTADA (PRIVADA)</span>
              <p>
                E-mail da conta: <strong className="tech">{accountEmail}</strong> (nunca exibido
                publicamente na comunidade).
              </p>
              {onLogout && (
                <button type="button" className="secondary mt-2" onClick={onLogout}>
                  Sair da conta
                </button>
              )}
            </div>
          )}
          <label className="field">
            <span>Nome de exibição (único)</span>
            <input
              required
              name="name"
              maxLength={42}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (identityError) setIdentityError("");
              }}
            />
          </label>
          <label className="field">
            <span>Identificador público</span>
            <input
              required
              name="username"
              maxLength={25}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (identityError) setIdentityError("");
              }}
              placeholder="@jogador"
            />
          </label>
          {identityError && (
            <p className="field-error" role="alert">
              {identityError}
            </p>
          )}
          <div className="flex items-center gap-3">
            <span className="player-avatar">
              {preview && <img src={preview} alt="Prévia do avatar" />}
            </span>
            <span>Avatar do jogador</span>
          </div>
          <label className="field">
            <span>Escolher imagem (até 2 MB)</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (
                  f.size > 2_000_000 ||
                  !["image/png", "image/jpeg", "image/webp"].includes(f.type)
                ) {
                  setError("Escolha um arquivo PNG, JPEG ou WebP de até 2 MB.");
                  return;
                }
                const reader = new FileReader();
                reader.onload = () => {
                  setPreview(String(reader.result));
                  setError("");
                };
                reader.onerror = () => setError("Não foi possível ler a imagem.");
                reader.readAsDataURL(f);
              }}
            />
          </label>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <div className="action-row">
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setPreview("");
                setError("");
              }}
            >
              Restaurar avatar padrão
            </button>
            <button type="button" className="secondary" onClick={onReplayOpening}>
              Rever abertura
            </button>
          </div>
        </Panel>

        <Panel title="Preferências e privacidade" code="// CONFIGURAÇÃO LOCAL E COMUNIDADE">
          <label className="field">
            <span>Lembrete diário (opcional)</span>
            <input
              type="time"
              name="reminder"
              value={reminder}
              onChange={(e) => setReminder(e.target.value)}
            />
          </label>
          <p>O lembrete funciona enquanto o ASCEND estiver aberto neste navegador.</p>
          <label className="check-label">
            <input
              type="checkbox"
              name="alerts"
              checked={alerts}
              onChange={(e) => setAlerts(e.target.checked)}
            />{" "}
            Mostrar avisos flutuantes
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              name="motion"
              checked={motion}
              onChange={(e) => setMotion(e.target.checked)}
            />{" "}
            Animar barras de progresso
          </label>
          <div className="privacy-divider">
            <div className="eyebrow">// PRIVACIDADE DO PERFIL</div>
            <label className="check-label">
              <input
                type="checkbox"
                checked={priv.hideFromPublicRankings}
                onChange={(e) =>
                  setPriv((p) => ({ ...p, hideFromPublicRankings: e.target.checked }))
                }
              />{" "}
              Ocultar meu perfil dos rankings públicos
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={priv.hideFromDirectory}
                onChange={(e) => setPriv((p) => ({ ...p, hideFromDirectory: e.target.checked }))}
              />{" "}
              Ocultar meu perfil do diretório de jogadores
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={priv.showXpProgress}
                onChange={(e) => setPriv((p) => ({ ...p, showXpProgress: e.target.checked }))}
              />{" "}
              Exibir nível e progresso de XP no perfil público
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={priv.showAchievements}
                onChange={(e) => setPriv((p) => ({ ...p, showAchievements: e.target.checked }))}
              />{" "}
              Exibir conquistas no perfil público
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={priv.showTitles}
                onChange={(e) => setPriv((p) => ({ ...p, showTitles: e.target.checked }))}
              />{" "}
              Exibir título equipado e títulos
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={priv.showStats}
                onChange={(e) => setPriv((p) => ({ ...p, showStats: e.target.checked }))}
              />{" "}
              Exibir estatísticas públicas selecionadas
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={priv.allowFriendRequests}
                onChange={(e) => setPriv((p) => ({ ...p, allowFriendRequests: e.target.checked }))}
              />{" "}
              Permitir receber solicitações de amizade
            </label>
          </div>
          <div>
            <button type="submit" className="cta" disabled={savingPrefs}>
              {savingPrefs ? "Sincronizando..." : "Salvar preferências"}
            </button>
          </div>
        </Panel>
      </form>

      <Panel
        title="Sincronização em nuvem e backup"
        code={`// PERSISTÊNCIA SUPABASE · ESQUEMA V${SCHEMA_VERSION}`}
      >
        <div className="privacy-safe-box">
          <span className="tech">// SINCRONIZAÇÃO ENTRE DISPOSITIVOS</span>
          <p>
            Seus dados (missões, objetivos, hábitos, progresso, recompensas, foco, amizades, chat e
            configurações) são salvos com segurança no <strong className="tech">Supabase</strong> e
            sincronizados em tempo real entre todos os dispositivos conectados à sua conta. Você
            também pode exportar ou importar cópias de segurança em JSON.
          </p>
        </div>

        <div className="player-metrics-strip">
          <div>
            <small>MECANISMO ATIVO</small>
            <strong className="tech">
              Supabase Cloud (
              {storageInfo.syncStatus === "connected"
                ? "Realtime ativo"
                : storageInfo.syncStatus === "reconnecting"
                  ? "Reconectando"
                  : storageInfo.syncStatus === "error"
                    ? "Offline / erro"
                    : "Conectando"}
              )
            </strong>
          </div>
          <div>
            <small>ÚLTIMA SINCRONIZAÇÃO</small>
            <strong className="tech">
              {new Date(storageInfo.lastSavedAt).toLocaleString("pt-BR")}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="badge">{storageInfo.missionsCount} MISSÕES</span>
          <span className="badge">{storageInfo.goalsCount} OBJETIVOS</span>
          <span className="badge">{storageInfo.habitsCount} HÁBITOS</span>
          <span className="badge">{storageInfo.focusCount} SESSÕES DE FOCO</span>
          <span className="badge">{storageInfo.rewardsCount} RECOMPENSAS</span>
        </div>

        <div className="operation-toolbar">
          <div className="action-row">
            <button type="button" className="cta" onClick={onExportBackup}>
              Exportar dados (JSON)
            </button>
            <label className="secondary import-label">
              <span>Importar backup (JSON)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(e) => handleBackupFile(e.target.files?.[0])}
              />
            </label>
            {onOpenMigration && (storageInfo.localMigrationCount ?? 0) > 0 && (
              <button type="button" className="secondary" onClick={onOpenMigration}>
                Migrar dados locais ({storageInfo.localMigrationCount})
              </button>
            )}
          </div>
          <div className="action-row">
            <button type="button" className="secondary danger" onClick={() => setConfirmReset(true)}>
              Zerar progresso
            </button>
            {onDeleteAccount && (
              <button
                type="button"
                className="secondary danger"
                onClick={() => setConfirmDeleteAccount(true)}
              >
                Excluir conta
              </button>
            )}
          </div>
        </div>

        {backupError && (
          <p className="field-error" role="alert">
            {backupError}
          </p>
        )}
      </Panel>

      {pendingImport && (
        <SystemWindow
          title="Confirmar importação de backup"
          kicker="// RESTAURAÇÃO DE DADOS"
          close={() => setPendingImport(null)}
        >
          <p>
            Backup válido gerado em{" "}
            <strong className="tech">
              {new Date(pendingImport.summary.exportedAt).toLocaleString("pt-BR")}
            </strong>
            . Deseja substituir o progresso sincronizado na sua conta pelos registros abaixo?
          </p>
          <div className="flex flex-wrap gap-2">
            <span className="badge">{pendingImport.summary.missions} missões</span>
            <span className="badge">{pendingImport.summary.goals} objetivos</span>
            <span className="badge">{pendingImport.summary.habits} hábitos</span>
            <span className="badge">{pendingImport.summary.focus} sessões de foco</span>
            <span className="badge">{pendingImport.summary.rewards} recompensas</span>
          </div>
          <div className="action-row">
            <button
              type="button"
              autoFocus
              className="secondary"
              onClick={() => setPendingImport(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="cta"
              onClick={async () => {
                const payload = pendingImport;
                setPendingImport(null);
                await onImportBackup(payload);
              }}
            >
              Confirmar restauração
            </button>
          </div>
        </SystemWindow>
      )}

      {confirmReset && (
        <SystemWindow
          title="Zerar progresso da conta"
          kicker="// AÇÃO IRREVERSÍVEL"
          close={() => !clearing && setConfirmReset(false)}
        >
          <p>
            Esta ação apagará permanentemente todas as missões, objetivos, hábitos, progresso de XP,
            histórico de foco, conquistas e resgates da sua conta na nuvem. Exporte um backup JSON
            antes se quiser guardar uma cópia.
          </p>
          <div className="action-row">
            <button
              type="button"
              autoFocus
              className="secondary"
              disabled={clearing}
              onClick={() => setConfirmReset(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="secondary danger"
              disabled={clearing}
              onClick={async () => {
                setClearing(true);
                try {
                  await onClearAllData();
                } finally {
                  setClearing(false);
                  setConfirmReset(false);
                }
              }}
            >
              {clearing ? "Apagando..." : "Sim, zerar progresso"}
            </button>
          </div>
        </SystemWindow>
      )}

      {confirmDeleteAccount && onDeleteAccount && (
        <SystemWindow
          title="Excluir conta permanentemente"
          kicker="// EXCLUSÃO DE CONTA"
          close={() => !deletingAccount && setConfirmDeleteAccount(false)}
        >
          <p>
            Sua conta de acesso, perfil, avatar, amizades, mensagens enviadas e todo o progresso na
            nuvem serão excluídos permanentemente. Esta operação não pode ser desfeita.
          </p>
          <div className="action-row">
            <button
              type="button"
              autoFocus
              className="secondary"
              disabled={deletingAccount}
              onClick={() => setConfirmDeleteAccount(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="secondary danger"
              disabled={deletingAccount}
              onClick={async () => {
                setDeletingAccount(true);
                try {
                  await onDeleteAccount();
                } finally {
                  setDeletingAccount(false);
                  setConfirmDeleteAccount(false);
                }
              }}
            >
              {deletingAccount ? "Excluindo conta..." : "Confirmar exclusão"}
            </button>
          </div>
        </SystemWindow>
      )}
    </div>
  );
}
