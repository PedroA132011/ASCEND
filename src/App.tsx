import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  GoalCard,
  Habits,
  Missions,
  Objectives,
  Rewards,
  uid,
  type Redemption,
} from "./OperationPages";
import {
  Achievements,
  Focus,
  Settings,
  Statistics,
  type Achievement,
  type AttributeEvent,
  type Profile,
} from "./PlayerSystems";
import {
  dayKey,
  habitStreak,
  isDone,
  shift,
  weekStart,
  type FocusLog,
  type Goal,
  type Habit,
  type Mission,
  type Reward,
} from "./operations";
import {
  Awakening,
  NotificationCenter,
  ProgressWindow,
  SystemWindow,
  makeNotice,
  useAnimatedNumber,
  type Group,
  type Milestone,
  type SystemNotice,
} from "./SystemWindows";
import { AuthGateway } from "./AuthGateway";
import { CommunitySection } from "./CommunityPages";
import {
  XP_PER_LEVEL,
  levelFromXp,
  rankFromLevel,
  type ChatMessage,
  type CommunityPlayer,
  type PlayerPresence,
  type PrivacySettings,
  type PublicAchievement,
  type PublicProfileData,
} from "./community";
import {
  SCHEMA_VERSION,
  getOrCreateTabId,
  type BackupParseResult,
} from "./storage";
import { supabase } from "./lib/supabase";
import {
  deleteCloudAccount,
  logoutCloudSession,
  validateRemoteIdentity,
} from "./services/authService";
import { clearAvatarCache } from "./services/avatarService";
import {
  blockCloudPlayer,
  buildBackupFromCloud,
  claimCloudAchievement,
  clearCloudChatChannel,
  createCloudNotice,
  deleteCloudFriendship,
  deleteCloudGoal,
  deleteCloudHabit,
  deleteCloudMission,
  deleteCloudReward,
  distributeCloudAttributes,
  importBackupToCloud,
  loadCloudAccountState,
  loadCloudCommunityState,
  markCloudNoticesRead,
  recordCloudFocus,
  redeemCloudReward,
  reportCloudPlayer,
  resetCloudProgress,
  respondCloudFriendRequest,
  saveCloudGoal,
  saveCloudHabit,
  saveCloudMission,
  saveCloudReward,
  sendCloudChatMessage,
  sendCloudFriendRequest,
  toggleCloudHabit,
  toggleCloudMission,
  unblockCloudPlayer,
  updateCloudProfile,
  type CloudAccountState,
  type CloudCommunityState,
} from "./services/ascendRepository";
import {
  startAscendRealtime,
  type RealtimeController,
  type SyncConnectionStatus,
} from "./services/realtimeSync";
import {
  cleanupMigratedLocalAccount,
  executeLocalAccountMigration,
  inspectLocalMigrationCandidates,
  type LocalAccountCandidate,
} from "./services/localMigration";

const paths: Record<string, string> = {
  logo: "M2 20 12 2l10 18-10-5z M7 17l5-8 5 8",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  target:
    "M12 2v4m0 12v4M2 12h4m12 0h4 M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  chart: "M3 20h18M6 16v-5m6 5V4m6 12V8",
  award: "m12 2 8 5v10l-8 5-8-5V7z m-4 10 3 3 5-6",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2",
  bolt: "m13 2-9 12h7l-1 8 10-12h-7z",
  fire: "M12 2c2 6 7 7 7 13a7 7 0 0 1-14 0c0-3 2-6 4-7 0 4 2 4 2 4z",
  bell: "M4 17h16l-2-3V9a6 6 0 0 0-12 0v5z M10 21h4",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  check: "m4 12 5 5L20 6",
  book: "M12 6v15m0-15C9 3 5 3 2 4v14c4-1 7 0 10 3 3-3 6-4 10-3V4c-3-1-7-1-10 2",
  drop: "M12 2c3 5 7 9 7 13a7 7 0 0 1-14 0c0-4 4-8 7-13z",
  user: "M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21v-2a8 5 0 0 1 16 0v2",
  users:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  flag: "M5 22V3m0 1h13l-3 5 3 5H5",
  gift: "M3 8h18v5H3z M5 13v8h14v-8 M12 8v13m0-13C4 9 5 1 9 4l3 4 3-4c4-3 5 5-3 4",
  gear: "M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3 M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
};

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

const nav = [
  ["grid", "Painel"],
  ["target", "Missões"],
  ["flag", "Objetivos"],
  ["check", "Hábitos"],
  ["user", "Status"],
  ["award", "Conquistas"],
  ["gift", "Recompensas"],
  ["clock", "Foco"],
  ["chart", "Estatísticas"],
  ["users", "Comunidade"],
  ["gear", "Configurações"],
] as const;

const stats = [
  ["target", "Missões concluídas"],
  ["bolt", "XP acumulado"],
  ["award", "Pontos disponíveis"],
  ["clock", "Tempo total de foco"],
] as const;

const attributes = [
  ["STR", "Força", 10],
  ["INT", "Intelecto", 10],
  ["END", "Resistência", 10],
  ["AGI", "Agilidade", 10],
  ["MAG", "Magia", 10],
] as const;

const format = (n: number) => n.toLocaleString("pt-BR");
const duration = (minutes: number) =>
  minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}min`;
const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const descriptions: Record<string, string> = {
  Missões: "Organize seus desafios e converta esforço em experiência.",
  Status: "Acompanhe sua evolução e distribua os pontos conquistados.",
  Objetivos: "Transforme metas pessoais em etapas que você pode cumprir.",
  Hábitos: "Planeje sua rotina e acompanhe sua consistência.",
  Foco: "Escolha um modo e reserve tempo para o que importa.",
  Estatísticas: "Compare seu desempenho em diferentes períodos.",
  Conquistas: "Desbloqueie insígnias, resgate bônus e equipe títulos.",
  Recompensas: "Use os pontos conquistados para celebrar seu progresso.",
  Comunidade: "Perfil público, rankings em tempo real, amizades e chat entre jogadores.",
  Configurações: "Personalize seu perfil, privacidade, sincronização e backup dos dados.",
};

const baseXp = 0;
const rankOf = rankFromLevel;
const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item];

const CLOUD_CACHE_PREFIX = "ascend.cloudCache.v1.";

function readCloudReadCache(userId: string): CloudAccountState | null {
  try {
    const raw = localStorage.getItem(`${CLOUD_CACHE_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CloudAccountState;
    if (!parsed || typeof parsed !== "object" || !parsed.profile?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCloudReadCache(userId: string, state: CloudAccountState): void {
  try {
    localStorage.setItem(`${CLOUD_CACHE_PREFIX}${userId}`, JSON.stringify(state));
  } catch {
    /* ignore quota */
  }
}

class ModuleErrorBoundary extends Component<
  { moduleKey: string; onRecover: () => void; children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || "Erro inesperado ao renderizar módulo." };
  }

  componentDidUpdate(prevProps: { moduleKey: string }) {
    if (prevProps.moduleKey !== this.props.moduleKey && this.state.hasError) {
      this.setState({ hasError: false, message: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="panel operation-panel" role="alert">
          <div className="eyebrow">// CONTENÇÃO DE ERRO</div>
          <h2>Não foi possível exibir este módulo</h2>
          <p>{this.state.message}</p>
          <div className="action-row">
            <button
              type="button"
              className="secondary"
              onClick={() => this.setState({ hasError: false, message: "" })}
            >
              Tentar novamente
            </button>
            <button
              type="button"
              className="cta"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                this.props.onRecover();
              }}
            >
              Voltar ao Painel
            </button>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [selfTabId] = useState(() => getOrCreateTabId());
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [passwordRecoveryPending, setPasswordRecoveryPending] = useState(false);
  const [loginAwake, setLoginAwake] = useState(false);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY") {
        setPasswordRecoveryPending(true);
      } else if (event === "SIGNED_OUT") {
        clearAvatarCache();
        setPasswordRecoveryPending(false);
        setLoginAwake(false);
      }
      setSession(nextSession ?? null);
      setAuthReady(true);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (!authReady) {
    return (
      <div className="auth-shell">
        <main id="conteudo" className="auth-main">
          <section className="panel auth-card">
            <div className="eyebrow">ASCEND SYSTEM // CONECTANDO</div>
            <p className="mt-3">Validando sessão autenticada no Supabase...</p>
          </section>
        </main>
      </div>
    );
  }

  if (!session?.user || passwordRecoveryPending) {
    return (
      <AuthGateway
        passwordRecoveryPending={passwordRecoveryPending}
        onClearPasswordRecovery={() => setPasswordRecoveryPending(false)}
        onAuthenticated={() => {
          try {
            sessionStorage.removeItem("ascend-awake");
          } catch {
            /* ignore */
          }
          setLoginAwake(true);
        }}
      />
    );
  }

  return (
    <AuthenticatedTerminal
      key={session.user.id}
      userId={session.user.id}
      userEmail={session.user.email ?? ""}
      selfTabId={selfTabId}
      initialAwake={loginAwake}
      onLogout={async () => {
        try {
          sessionStorage.removeItem("ascend-awake");
        } catch {
          /* ignore */
        }
        await logoutCloudSession();
      }}
    />
  );
}

function AuthenticatedTerminal({
  userId,
  userEmail,
  selfTabId,
  initialAwake,
  onLogout,
}: {
  userId: string;
  userEmail: string;
  selfTabId: string;
  initialAwake: boolean;
  onLogout: () => Promise<void>;
}) {
  const [cloudState, setCloudState] = useState<CloudAccountState | null>(() =>
    readCloudReadCache(userId),
  );
  const [communityState, setCommunityState] = useState<CloudCommunityState>({
    players: [],
    social: {
      friendIds: [],
      incomingRequests: [],
      outgoingRequests: [],
      friendshipIdByPeer: {},
      blockedIds: [],
      reports: [],
    },
    chatMessages: [],
    channelClears: {},
  });
  const [presenceMap, setPresenceMap] = useState<Map<string, PlayerPresence>>(() => new Map());
  const [syncStatus, setSyncStatus] = useState<SyncConnectionStatus>("connecting");
  const [loadError, setLoadError] = useState("");
  const [lastSavedAt, setLastSavedAt] = useState<string>(() => new Date().toISOString());

  const [page, setPage] = useState("Painel");
  const [notice, setNotice] = useState<SystemNotice | null>(null);
  const [modal, setModal] = useState("");
  const [image, setImage] = useState(true);
  const [awake, setAwake] = useState(() => {
    if (initialAwake) return true;
    try {
      return sessionStorage.getItem("ascend-awake") !== "1";
    } catch {
      return true;
    }
  });
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [confirmation, setConfirmation] = useState<{ name: string; run: () => void } | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Local-to-cloud migration state
  const [migrationCandidates, setMigrationCandidates] = useState<LocalAccountCandidate[]>([]);
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [migrationStatus, setMigrationStatus] = useState<{
    running: boolean;
    error: string;
    completedForId?: string;
    verifiedCounts?: Record<string, number>;
    migratedAvatar?: boolean;
    migratedChatCount?: number;
  }>({ running: false, error: "" });

  const reminded = useRef("");
  const realtimeRef = useRef<RealtimeController | null>(null);
  const presenceMapRef = useRef(presenceMap);
  presenceMapRef.current = presenceMap;
  const pageRef = useRef(page);
  pageRef.current = page;
  const cloudStateRef = useRef(cloudState);
  cloudStateRef.current = cloudState;
  const communityStateRef = useRef(communityState);
  communityStateRef.current = communityState;

  const refreshCloudAccount = useCallback(async () => {
    const fresh = await loadCloudAccountState(userId, userEmail);
    setCloudState(fresh);
    writeCloudReadCache(userId, fresh);
    setLastSavedAt(new Date().toISOString());
    setLoadError("");
    return fresh;
  }, [userId, userEmail]);

  const refreshCommunity = useCallback(
    async (accountSnapshot?: CloudAccountState | null) => {
      const current = accountSnapshot ?? cloudStateRef.current;
      const totalXp = current
        ? current.missions.reduce((sum, m) => sum + m.xp * m.logs.length, 0)
        : 0;
      const lvl = levelFromXp(totalXp);
      const nextCommunity = await loadCloudCommunityState(
        userId,
        presenceMapRef.current,
        current
          ? {
              displayName: current.profile.displayName,
              username: current.profile.username,
              level: lvl,
              rank: rankOf(lvl),
              accentHue: current.profile.accentHue,
            }
          : undefined,
      );
      setCommunityState(nextCommunity);
    },
    [userId],
  );

  // Hidratação inicial + verificação de dados locais para migração + Realtime
  useEffect(() => {
    let active = true;

    async function boot() {
      try {
        const freshAccount = await refreshCloudAccount();
        if (!active) return;

        await refreshCommunity(freshAccount);
        if (!active) return;

        const candidates = await inspectLocalMigrationCandidates(
          userId,
          userEmail,
          freshAccount.profile.username,
        );
        if (!active) return;
        setMigrationCandidates(candidates);
        if (candidates.some((c) => !c.alreadyMigratedToCurrent)) {
          setShowMigrationModal(true);
        }
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar os dados do Supabase.",
        );
      }
    }

    void boot();

    const controller = startAscendRealtime({
      userId,
      tabId: selfTabId,
      onStatusChange: (status) => {
        if (active) setSyncStatus(status);
      },
      onPersonalDataChange: () => {
        void refreshCloudAccount().catch(() => {
          if (active) setSyncStatus("error");
        });
      },
      onSocialOrCommunityChange: () => {
        void refreshCommunity().catch(() => {
          /* ignore transient refresh failure */
        });
      },
      onChatInsert: (row) => {
        if (!active) return;
        const comm = communityStateRef.current;
        const clearIso = comm.channelClears[row.channel_id];
        if (clearIso && row.created_at <= clearIso) return;
        if (comm.social.blockedIds.includes(row.sender_id)) return;

        const currentAccount = cloudStateRef.current;
        const isSelf = row.sender_id === userId;
        const peer = comm.players.find((p) => p.id === row.sender_id);
        const selfXp = currentAccount
          ? currentAccount.missions.reduce((sum, m) => sum + m.xp * m.logs.length, 0)
          : 0;
        const selfLevel = levelFromXp(selfXp);

        const enriched: ChatMessage = {
          id: row.id,
          channelId: row.channel_id,
          senderTabId: row.sender_id,
          senderAccountId: row.sender_id,
          senderName: isSelf
            ? currentAccount?.profile.displayName ?? "Você"
            : peer?.displayName ?? "Jogador",
          senderUsername: isSelf
            ? currentAccount?.profile.username ?? "@jogador"
            : peer?.username ?? "@jogador",
          senderRank: isSelf ? rankOf(selfLevel) : peer?.rank ?? "E",
          senderLevel: isSelf ? selfLevel : peer?.level ?? 1,
          senderAccent: isSelf
            ? currentAccount?.profile.accentHue ?? "#37ceff"
            : peer?.accentHue ?? "#37ceff",
          text: row.text,
          sentAt: new Date(row.created_at).getTime(),
        };

        setCommunityState((prev) => {
          if (prev.chatMessages.some((m) => m.id === enriched.id)) return prev;
          return {
            ...prev,
            chatMessages: [...prev.chatMessages, enriched].slice(-200),
          };
        });

        if (!isSelf && pageRef.current !== "Comunidade") {
          setUnreadChatCount((n) => n + 1);
          const item = makeNotice(
            `Nova mensagem de ${enriched.senderName} no chat.`,
            "Comunidade",
          );
          if (currentAccount?.profile.alerts) setNotice(item);
        }
      },
      onChatDelete: (id) => {
        if (!active) return;
        setCommunityState((prev) => ({
          ...prev,
          chatMessages: prev.chatMessages.filter((m) => m.id !== id),
        }));
      },
      onPresenceChange: (nextPresence) => {
        if (!active) return;
        setPresenceMap(nextPresence);
        setCommunityState((prev) => ({
          ...prev,
          players: prev.players.map((p) => ({
            ...p,
            presence: nextPresence.get(p.id) ?? "Offline",
          })),
        }));
      },
    });

    realtimeRef.current = controller;

    return () => {
      active = false;
      realtimeRef.current = null;
      void controller.cleanup();
    };
  }, [userId, userEmail, selfTabId, refreshCloudAccount, refreshCommunity]);

  const notify = useCallback(
    (text: string, group: Group = "Sistema", extra: Partial<SystemNotice> = {}) => {
      const item = makeNotice(text, group, extra);
      setCloudState((prev) => {
        if (!prev) return prev;
        const next = { ...prev, messages: [item, ...prev.messages].slice(0, 40) };
        writeCloudReadCache(userId, next);
        return next;
      });
      if (cloudStateRef.current?.profile.alerts ?? true) {
        setNotice(item);
      }
      void createCloudNotice(userId, item).catch(() => {
        /* ignore non-critical notice persistence failure */
      });
    },
    [userId],
  );

  const profileReminder = cloudState?.profile.reminder ?? "";
  const profileAlerts = cloudState?.profile.alerts ?? true;

  useEffect(() => {
    if (!profileReminder) return;
    const check = () => {
      const d = new Date();
      const key = dayKey(d);
      const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      if (time >= profileReminder && reminded.current !== key) {
        reminded.current = key;
        notify("Lembrete diário: confira suas missões e seus hábitos.", "Lembretes");
      }
    };
    check();
    const timer = window.setInterval(check, 15000);
    return () => window.clearInterval(timer);
  }, [profileReminder, profileAlerts, notify]);

  const currentAccount = cloudState;
  const missions = currentAccount?.missions ?? [];
  const goals = currentAccount?.goals ?? [];
  const habits = currentAccount?.habits ?? [];
  const rewards = currentAccount?.rewards ?? [];
  const focus = currentAccount?.focus ?? [];
  const events = currentAccount?.events ?? [];
  const redemptions = currentAccount?.redemptions ?? [];
  const achievementHistory = currentAccount?.achievementHistory ?? {};
  const messages = currentAccount?.messages ?? [];

  const profile: Profile = currentAccount
    ? {
        name: currentAccount.profile.displayName,
        username: currentAccount.profile.username,
        avatar: currentAccount.profile.avatarUrl,
        alerts: currentAccount.profile.alerts,
        reminder: currentAccount.profile.reminder,
        motion: currentAccount.profile.motion,
      }
    : {
        name: "Jogador",
        username: "@jogador",
        avatar: "",
        alerts: true,
        reminder: "",
        motion: true,
      };

  const privacy: PrivacySettings = currentAccount?.profile.privacy ?? {
    hideFromPublicRankings: false,
    hideFromDirectory: false,
    showXpProgress: true,
    showAchievements: true,
    showTitles: true,
    showStats: true,
    allowFriendRequests: true,
  };

  const title = currentAccount?.profile.equippedTitle ?? "Iniciante";

  const now = new Date();
  const today = dayKey(now);
  const date = dateFormat.format(now);
  const xp = baseXp + missions.reduce((sum, m) => sum + m.xp * m.logs.length, 0);
  const total = missions.reduce((sum, m) => sum + m.logs.length, 0);
  const level = levelFromXp(xp);
  const rank = rankOf(level);
  const xpLevel = xp % XP_PER_LEVEL;
  const displayedXp = useAnimatedNumber(xp, profile.motion);
  const points = Math.max(
    0,
    (level - 1) * 2 +
      missions.reduce((sum, m) => sum + m.points * m.logs.length, 0) -
      events.length,
  );
  const pendingPoints = Object.values(draft).reduce((sum, n) => sum + n, 0);
  const daily = missions.filter((m) => m.period === "Diária");
  const dailyDone = daily.filter((m) => isDone(m)).length;
  const todayHabits = habits.filter((h) => h.days.includes(now.getDay()) && h.since <= today);
  const week = Array.from({ length: 7 }, (_, i) =>
    Math.round(
      focus
        .filter((x) => x.date === dayKey(shift(i - 6, now)))
        .reduce((sum, x) => sum + x.seconds, 0) / 60,
    ),
  );
  const focusMinutes = Math.round(focus.reduce((sum, x) => sum + x.seconds, 0) / 60);
  const values = [
    format(total),
    `${format(displayedXp)} XP`,
    String(points),
    duration(focusMinutes),
  ];

  const achievements: Achievement[] = [
    {
      id: "a1",
      name: "Primeiro despertar",
      description: "Conclua sua primeira missão.",
      title: "Desperto",
      reward: 2,
      ready: total > 0,
    },
    {
      id: "a2",
      name: "Trinca de missões",
      description: "Conclua três missões diárias no mesmo dia.",
      title: "Caçador disciplinado",
      reward: 3,
      ready: dailyDone >= 3,
    },
    {
      id: "a3",
      name: "Mente inabalável",
      description: "Acumule pelo menos 10 horas de foco.",
      title: "Mente inabalável",
      reward: 4,
      ready: focusMinutes >= 600,
    },
    {
      id: "a4",
      name: "Ritual de evolução",
      description: "Alcance sete conclusões seguidas em um hábito.",
      title: "Guardião do ritual",
      reward: 3,
      ready: habits.some((h) => habitStreak(h) >= 7),
    },
  ];

  const balance =
    achievements.reduce((sum, a) => sum + (achievementHistory[a.id] ? a.reward : 0), 0) -
    redemptions.reduce((sum, x) => sum + x.cost, 0);

  const communityPlayers: CommunityPlayer[] = useMemo(
    () =>
      communityState.players.map((p) => ({
        ...p,
        presence: presenceMap.get(p.id) ?? p.presence ?? "Offline",
      })),
    [communityState.players, presenceMap],
  );

  const publicAchievements: PublicAchievement[] = achievements
    .filter((a) => Boolean(achievementHistory[a.id]))
    .map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      title: a.title,
      unlockedAt: achievementHistory[a.id],
    }));

  const publicTitles = Array.from(new Set([title, ...publicAchievements.map((a) => a.title)]));
  const longestStreak = Math.max(0, ...habits.map((h) => habitStreak(h)));
  const weekXp = missions.reduce(
    (sum, m) => sum + m.logs.filter((d) => d >= weekStart(now) && d <= today).length * m.xp,
    0,
  );
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const monthXp = missions.reduce(
    (sum, m) => sum + m.logs.filter((d) => d >= monthStart && d <= today).length * m.xp,
    0,
  );

  const currentUserPublic: PublicProfileData = {
    id: userId,
    isSelf: true,
    username: profile.username,
    displayName: profile.name,
    avatar: profile.avatar || undefined,
    accentHue: currentAccount?.profile.accentHue || "#37ceff",
    totalXp: xp,
    weeklyXp: weekXp,
    monthlyXp: monthXp,
    level,
    rank,
    equippedTitle: title,
    titles: publicTitles,
    achievements: publicAchievements,
    stats: {
      missionsCompleted: total,
      focusMinutes,
      longestStreak,
      activeDays: Math.max(
        total > 0 || focus.length > 0 ? 1 : 0,
        new Set([
          ...missions.flatMap((m) => m.logs),
          ...habits.flatMap((h) => h.logs),
          ...focus.map((f) => f.date),
        ]).size,
      ),
      memberSince: currentAccount?.profile.firstSeenAt ?? today,
    },
    presence: presenceMap.get(userId) ?? "Online",
    privacy: {
      showXpProgress: privacy.showXpProgress,
      showAchievements: privacy.showAchievements,
      showTitles: privacy.showTitles,
      showStats: privacy.showStats,
      allowFriendRequests: privacy.allowFriendRequests,
    },
  };

  function commitLocalState(updater: (prev: CloudAccountState) => CloudAccountState) {
    setCloudState((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      writeCloudReadCache(userId, next);
      return next;
    });
    setLastSavedAt(new Date().toISOString());
  }

  function navigate(next: string) {
    setModal("");
    if (next !== "Status") setDraft({});
    setPage(next);
    window.scrollTo(0, 0);
  }

  async function updateProfile(nextProfile: Profile) {
    if (!currentAccount) return;
    const { avatarPath, avatarUrl } = await updateCloudProfile(userId, {
      displayName: nextProfile.name,
      username: nextProfile.username,
      avatarInput:
        nextProfile.avatar === currentAccount.profile.avatarUrl ? undefined : nextProfile.avatar,
      currentAvatarPath: currentAccount.profile.avatarPath,
      alerts: nextProfile.alerts,
      reminder: nextProfile.reminder,
      motion: nextProfile.motion,
    });
    commitLocalState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        displayName: nextProfile.name,
        username: nextProfile.username,
        avatarPath,
        avatarUrl,
        alerts: nextProfile.alerts,
        reminder: nextProfile.reminder,
        motion: nextProfile.motion,
      },
    }));
  }

  async function updatePrivacy(nextPrivacy: PrivacySettings) {
    await updateCloudProfile(userId, { privacy: nextPrivacy });
    commitLocalState((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        privacy: nextPrivacy,
      },
    }));
  }

  async function toggleMission(m: Mission) {
    const wasDone = isDone(m, now);
    try {
      const updated = await toggleCloudMission(m.id, today);
      commitLocalState((prev) => ({
        ...prev,
        missions: upsert(prev.missions, updated),
      }));

      if (wasDone) {
        notify(`${m.name}: conclusão desfeita.`, "Missões");
        return;
      }

      notify("Missão concluída", "Missões", { detail: m.name, xp: m.xp, points: m.points });
      const nextLevel = levelFromXp(xp + m.xp);
      const newRank = rankOf(nextLevel);
      if (nextLevel > level) {
        const reward = (nextLevel - level) * 2;
        const awards: Milestone[] = [
          { kind: "level", from: String(level), to: String(nextLevel), reward },
        ];
        const progNotice = makeNotice(`Nível ${nextLevel} alcançado`, "Progressão", {
          detail: `Nível ${level} → ${nextLevel} · +${reward} pontos de atributo.`,
        });
        void createCloudNotice(userId, progNotice);
        if (newRank !== rank) {
          awards.push({ kind: "rank", from: rank, to: newRank, reward: 0 });
          void createCloudNotice(
            userId,
            makeNotice(`Rank ${newRank} alcançado`, "Progressão", {
              detail: `Rank ${rank} → ${newRank}`,
            }),
          );
        }
        setMilestones((xs) => [...xs, ...awards]);
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao sincronizar conclusão da missão.",
        "Sistema",
      );
    }
  }

  async function toggleHabit(h: Habit, key: string) {
    const wasDone = h.logs.includes(key);
    try {
      const updated = await toggleCloudHabit(h.id, key);
      commitLocalState((prev) => ({
        ...prev,
        habits: upsert(prev.habits, updated),
      }));
      notify(wasDone ? "Registro de hábito removido." : "Hábito registrado.");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Erro ao sincronizar registro de hábito.",
        "Sistema",
      );
    }
  }

  function handleExportBackup() {
    if (!currentAccount) return;
    const backup = buildBackupFromCloud(currentAccount);
    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ascend-backup-${dayKey()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    notify("Backup JSON exportado.", "Sistema", {
      detail: `Arquivo ascend-backup-${dayKey()}.json salvo.`,
    });
  }

  async function handleImportBackup(parsed: Extract<BackupParseResult, { ok: true }>) {
    try {
      await importBackupToCloud(
        { meta: parsed.meta, collections: parsed.collections },
        "replace",
      );
      if (parsed.collections.avatarData) {
        await updateCloudProfile(userId, {
          avatarInput: parsed.collections.avatarData,
          currentAvatarPath: currentAccount?.profile.avatarPath,
        });
      }
      await refreshCloudAccount();
      notify("Backup restaurado e sincronizado na nuvem.", "Sistema", {
        detail: `${parsed.summary.missions} missões e ${parsed.summary.habits} hábitos carregados.`,
      });
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Não foi possível restaurar o backup.",
        "Sistema",
      );
    }
  }

  async function handleClearAllData() {
    try {
      await resetCloudProgress();
      await refreshCloudAccount();
      setDraft({});
      setMilestones([]);
      setPage("Painel");
      notify("Todos os dados de progresso desta conta foram zerados.", "Sistema");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Não foi possível zerar os dados na nuvem.",
        "Sistema",
      );
    }
  }

  async function handleRenameSelf(cleanName: string, cleanUsername: string) {
    await updateProfile({
      ...profile,
      name: cleanName,
      username: cleanUsername,
    });
    notify(`Nome alterado para ${cleanName} (${cleanUsername}).`, "Comunidade");
  }

  const markChatRead = useCallback(() => {
    setUnreadChatCount((n) => (n === 0 ? n : 0));
  }, []);

  async function handleSendChatMessage(channelId: string, text: string) {
    try {
      const inserted = await sendCloudChatMessage(userId, channelId, text);
      const enriched: ChatMessage = {
        id: inserted.id,
        channelId: inserted.channel_id,
        senderTabId: userId,
        senderAccountId: userId,
        senderName: profile.name,
        senderUsername: profile.username,
        senderRank: rank,
        senderLevel: level,
        senderAccent: currentAccount?.profile.accentHue || "#37ceff",
        text: inserted.text,
        sentAt: new Date(inserted.created_at).getTime(),
      };
      setCommunityState((prev) =>
        prev.chatMessages.some((m) => m.id === enriched.id)
          ? prev
          : { ...prev, chatMessages: [...prev.chatMessages, enriched].slice(-200) },
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Não foi possível enviar a mensagem.",
        "Comunidade",
      );
    }
  }

  async function handleClearChatChannel(channelId: string) {
    try {
      const clearedIso = await clearCloudChatChannel(userId, channelId);
      setCommunityState((prev) => ({
        ...prev,
        channelClears: { ...prev.channelClears, [channelId]: clearedIso },
        chatMessages: prev.chatMessages.filter((m) => m.channelId !== channelId),
      }));
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Não foi possível limpar o histórico do canal.",
        "Comunidade",
      );
    }
  }

  const checkButton = (name: string, active: boolean, action: () => void) => (
    <button
      type="button"
      className="check"
      aria-label={`${active ? "Desmarcar" : "Concluir"} ${name}`}
      aria-pressed={active}
      onClick={action}
    >
      {active && <Icon name="check" size={16} />}
    </button>
  );

  const statPanel = (
    <div className="stat-grid">
      {stats.map(([icon, label], i) => (
        <article className="panel stat" key={label}>
          <span className="tile">
            <Icon name={icon} />
          </span>
          <div>
            <p>{label}</p>
            <strong>{values[i]}</strong>
          </div>
        </article>
      ))}
    </div>
  );

  const avatar = (
    <span className="player-avatar" aria-hidden="true">
      {profile.avatar ? (
        <img
          src={profile.avatar}
          alt=""
          onError={() => {
            void updateProfile({ ...profile, avatar: "" }).catch(() => {});
          }}
        />
      ) : (
        !image && <Icon name="user" />
      )}
    </span>
  );

  const playerPanel = (
    <section className="hero player-panel">
      {image && <img src={`${import.meta.env.BASE_URL}ascend.png`} alt="" onError={() => setImage(false)} />}
      <div className="hero-copy">
        <div className="eyebrow">01 // PERFIL DO JOGADOR</div>
        <div className="flex items-center gap-3">
          {avatar}
          <div className="min-w-0">
            <h2>{profile.name}</h2>
            <div className="flex flex-wrap gap-2">
              <span className="badge">RANK {rank}</span>
              <span className="badge">NÍVEL {String(level).padStart(2, "0")}</span>
            </div>
            <p className="player-title">{title}</p>
          </div>
        </div>
        <div className="player-xp">
          <div className="mb-2 flex flex-wrap justify-between gap-2">
            <strong>Experiência</strong>
            <span className="tech">
              {format(xpLevel)} / {format(XP_PER_LEVEL)} XP
            </span>
          </div>
          <progress
            aria-label={`Experiência para o nível ${level + 1}`}
            value={xpLevel}
            max={XP_PER_LEVEL}
          />
        </div>
      </div>
      <span className="hero-id">CLOUD // V{SCHEMA_VERSION}</span>
    </section>
  );

  const objectivePanel = goals[0] ? (
    <GoalCard goal={goals[0]} missions={missions} />
  ) : (
    <section className="panel objective record">
      <div className="record-top">
        <span className="eyebrow">02 // OBJETIVO PRINCIPAL</span>
        <span className="badge">SEM REGISTROS</span>
      </div>
      <h2>Defina seu primeiro objetivo</h2>
      <p>
        Crie um objetivo pessoal e vincule missões para acompanhar sua evolução automaticamente no
        painel.
      </p>
      <div className="action-row">
        <button type="button" className="cta" onClick={() => navigate("Objetivos")}>
          + Criar objetivo
        </button>
      </div>
    </section>
  );

  const taskPanel = (
    <section className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>
          <Icon name="target" /> Missões diárias
        </h2>
        <span className="badge">
          {dailyDone}/{daily.length} CONCLUÍDAS
        </span>
      </div>
      <div className="mt-4 grid gap-2">
        {daily.slice(0, 4).map((m) => (
          <div className="quest" key={m.id}>
            <span className="tile">
              <Icon name={m.icon} />
            </span>
            <div className="grow">
              <strong>{m.name}</strong>
              <p>
                {m.category} · {m.difficulty}
              </p>
            </div>
            <span className="reward">+{m.xp} XP</span>
            {checkButton(m.name, isDone(m), () => {
              void toggleMission(m);
            })}
          </div>
        ))}
        {!daily.length && (
          <div className="empty-state">
            <p>Nenhuma missão diária cadastrada ainda.</p>
            <button type="button" className="secondary mt-3" onClick={() => navigate("Missões")}>
              + Criar primeira missão
            </button>
          </div>
        )}
      </div>
    </section>
  );

  const habitPanel = (
    <section className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>
          <Icon name="check" /> Hábitos de hoje
        </h2>
        <span className="badge">
          {todayHabits.filter((h) => h.logs.includes(today)).length}/{todayHabits.length} FEITOS
        </span>
      </div>
      <div className="mt-4 grid gap-2">
        {todayHabits.slice(0, 4).map((h) => (
          <div className="quest" key={h.id}>
            {checkButton(h.name, h.logs.includes(today), () => {
              void toggleHabit(h, today);
            })}
            <div className="grow">
              <strong>{h.name}</strong>
              <p>{h.time}</p>
            </div>
            <span className="streak">
              <Icon name="fire" size={16} />
              {habitStreak(h)} na sequência
            </span>
          </div>
        ))}
        {!todayHabits.length && (
          <div className="empty-state">
            <p>Nenhum hábito programado para hoje.</p>
            <button type="button" className="secondary mt-3" onClick={() => navigate("Hábitos")}>
              + Criar hábito
            </button>
          </div>
        )}
      </div>
    </section>
  );

  const attributePanel = (
    <section className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>
          <Icon name="chart" /> Atributos do jogador
        </h2>
        <span className="badge">
          {points - (page === "Status" ? pendingPoints : 0)} PONTOS DISPONÍVEIS
        </span>
      </div>
      <div className="mt-4 grid gap-3">
        {attributes.map(([code, name, base]) => {
          const pending = page === "Status" ? (draft[code] ?? 0) : 0;
          const value = base + events.filter((e) => e.code === code).length;
          return (
            <div className="attribute-row" key={code}>
              <div className="grow min-w-0">
                <div className="mb-2 flex justify-between gap-2">
                  <span>
                    <strong className="tech">{code}</strong> · {name}
                  </span>
                  <span>
                    {value}
                    {pending > 0 && <strong className="tech"> +{pending}</strong>}
                  </span>
                </div>
                <progress
                  aria-label={name}
                  value={value + pending}
                  max={Math.max(100, value + pending)}
                />
              </div>
              {page === "Status" && (
                <div className="flex gap-1">
                  <button
                    type="button"
                    className="icon-button point-button"
                    disabled={!pending}
                    aria-label={`Remover ponto pendente de ${name}`}
                    onClick={() => setDraft((d) => ({ ...d, [code]: pending - 1 }))}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="icon-button point-button"
                    disabled={pendingPoints >= points}
                    aria-label={`Adicionar ponto a ${name}`}
                    onClick={() => setDraft((d) => ({ ...d, [code]: pending + 1 }))}
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {page === "Status" && (
        <div className="action-row mt-4">
          <button
            type="button"
            className="secondary"
            disabled={!pendingPoints}
            onClick={() => setDraft({})}
          >
            Limpar seleção
          </button>
          <button
            type="button"
            className="cta"
            disabled={!pendingPoints}
            onClick={() => setModal("Atributos")}
          >
            Revisar distribuição
          </button>
        </div>
      )}
    </section>
  );

  const focusPanel = (
    <section className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>
          <Icon name="clock" /> Visão de foco
        </h2>
        <span className="badge">ÚLTIMOS 7 DIAS</span>
      </div>
      <div className="mt-4">
        <strong className="focus-value">{duration(week[6])}</strong>
        <p>Tempo de foco hoje</p>
      </div>
      <div className="week-chart" role="list" aria-label="Minutos de foco nos últimos sete dias">
        {week.map((n, i) => {
          const label = shift(i - 6, now)
            .toLocaleDateString("pt-BR", { weekday: "short" })
            .replace(".", "");
          return (
            <div
              key={i}
              role="listitem"
              aria-label={`${label}: ${n} minutos`}
              className={i === 6 ? "today" : ""}
            >
              <svg aria-hidden="true" viewBox="0 0 28 80" preserveAspectRatio="none">
                <rect x="3" width="22" height="80" rx="2" className="bar-track" />
                <rect
                  x="3"
                  y={80 - (76 * n) / Math.max(...week, 90)}
                  width="22"
                  height={(76 * n) / Math.max(...week, 90)}
                  rx="2"
                  className="bar-fill"
                />
              </svg>
              <span>{label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );

  const unread = messages.filter((x) => !x.read).length;
  const communityBadgeCount = unreadChatCount + communityState.social.incomingRequests.length;

  const navigation = (
    <nav aria-label="Terminal do sistema">
      {nav.map(([icon, label]) => (
        <button
          type="button"
          key={label}
          aria-current={page === label ? "page" : undefined}
          onClick={() => navigate(label)}
        >
          <Icon name={icon} />
          <span className="grow">{label}</span>
          {label === "Comunidade" && communityBadgeCount > 0 && (
            <span className="badge self-badge">{communityBadgeCount}</span>
          )}
        </button>
      ))}
    </nav>
  );

  const mark = (id?: string) => {
    commitLocalState((prev) => ({
      ...prev,
      messages: prev.messages.map((x) => (!id || x.id === id ? { ...x, read: true } : x)),
    }));
    void markCloudNoticesRead(userId, id).catch(() => {});
  };

  const requestRemoval = (name: string, run: () => void) => setConfirmation({ name, run });

  const syncLabel =
    syncStatus === "connected"
      ? `SINCRONIZADO · ${profile.username.toUpperCase()}`
      : syncStatus === "reconnecting"
        ? "RECONECTANDO..."
        : syncStatus === "error"
          ? "ERRO DE SINCRONIZAÇÃO"
          : "CONECTANDO...";

  if (!currentAccount && !loadError) {
    return (
      <div className="auth-shell">
        <main id="conteudo" className="auth-main">
          <section className="panel auth-card">
            <div className="eyebrow">ASCEND SYSTEM // CARREGANDO DADOS</div>
            <p className="mt-3">Sincronizando perfil, missões e histórico da sua conta...</p>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className={`shell ${profile.motion ? "" : "motion-off"}`}>
      <aside>
        <div className="brand">
          <Icon name="logo" size={36} />
          <div>
            <b>ASCEND</b>
            <small>SISTEMA DE EVOLUÇÃO PESSOAL</small>
          </div>
        </div>
        <div className="nav-label">TERMINAL DO SISTEMA</div>
        {navigation}
        <div className="sidebar-bottom">
          <span className="signal" /> SESSÃO ATIVA · {profile.username.toUpperCase()}
          <div>VERSÃO 02.00 · CLOUD</div>
          <button
            type="button"
            className="secondary logout-btn"
            onClick={() => {
              void onLogout();
            }}
          >
            Sair da conta
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header>
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              className="icon-button mobile-menu"
              aria-label="Abrir navegação"
              aria-haspopup="dialog"
              aria-expanded={modal === "Menu"}
              onClick={() => setModal("Menu")}
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M3 6h18M3 12h18M3 18h18" />
              </svg>
            </button>
            <div className="breadcrumb">
              SISTEMA <span>/</span> <b>{page.toUpperCase()}</b>
            </div>
          </div>
          <div className="header-tools flex items-center gap-3">
            <time>{date}</time>
            <button
              type="button"
              className="icon-button"
              aria-label={unread ? `Notificações: ${unread} não lidas` : "Notificações"}
              onClick={() => setModal("Notificações")}
            >
              <Icon name="bell" />
              {unread > 0 && <i />}
            </button>
            <button
              type="button"
              className="profile"
              aria-label={`Perfil de ${profile.name}`}
              onClick={() => setModal("Perfil do jogador")}
            >
              {avatar}
              <span>
                {profile.name.split(" ")[0]} <small>RANK {rank}</small>
              </span>
            </button>
          </div>
        </header>

        <main id="conteudo">
          {loadError && (
            <div className="panel operation-panel mb-4" role="alert">
              <div className="eyebrow">// FALHA DE SINCRONIZAÇÃO</div>
              <p>{loadError}</p>
              <div className="action-row">
                <button
                  type="button"
                  className="cta"
                  onClick={() => {
                    void refreshCloudAccount()
                      .then((acc) => refreshCommunity(acc))
                      .catch(() => {});
                  }}
                >
                  Tentar reconectar
                </button>
              </div>
            </div>
          )}

          {migrationCandidates.some((c) => !c.alreadyMigratedToCurrent) && !showMigrationModal && (
            <div className="panel status-banner mb-4" role="status">
              <div className="grow min-w-0">
                <span className="tech">// DADOS LOCAIS DETECTADOS NESTE NAVEGADOR</span>
                <p>
                  Encontramos registros locais anteriores. Você pode importá-los com segurança para
                  sua conta na nuvem sem sobrescrever alterações mais recentes.
                </p>
              </div>
              <button
                type="button"
                className="cta"
                onClick={() => setShowMigrationModal(true)}
              >
                Revisar migração
              </button>
            </div>
          )}

          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="eyebrow"> // TERMINAL DO JOGADOR</div>
              <h1>{page}</h1>
              {descriptions[page] && <p className="mt-2">{descriptions[page]}</p>}
            </div>
            {page === "Painel" && (
              <div className="badge">
                <span className="signal" /> {syncLabel}
              </div>
            )}
          </div>

          <ModuleErrorBoundary moduleKey={page} onRecover={() => navigate("Painel")}>
            {page === "Painel" && (
              <>
                <div className="overview-grid">
                  {playerPanel}
                  {objectivePanel}
                </div>
                {statPanel}
                <div className="detail-grid">
                  {taskPanel}
                  {habitPanel}
                  {attributePanel}
                  {focusPanel}
                </div>
              </>
            )}

            {page === "Missões" && (
              <Missions
                items={missions}
                toggle={(m) => {
                  void toggleMission(m);
                }}
                save={(m) => {
                  const isNew = !missions.some((x) => x.id === m.id);
                  void saveCloudMission(userId, m, isNew)
                    .then((saved) => {
                      commitLocalState((prev) => ({
                        ...prev,
                        missions: upsert(prev.missions, saved),
                      }));
                      notify("Missão salva na nuvem.", "Missões");
                    })
                    .catch((err) => {
                      notify(
                        err instanceof Error ? err.message : "Erro ao salvar missão.",
                        "Sistema",
                      );
                    });
                }}
                remove={(id) => {
                  const target = missions.find((x) => x.id === id);
                  if (!target) return;
                  requestRemoval(target.name, () => {
                    void (async () => {
                      try {
                        await deleteCloudMission(userId, id);
                        const affectedGoals = goals.filter((g) => g.links.includes(id));
                        await Promise.all(
                          affectedGoals.map((g) =>
                            saveCloudGoal(
                              userId,
                              { ...g, links: g.links.filter((x) => x !== id) },
                              false,
                            ),
                          ),
                        );
                        commitLocalState((prev) => ({
                          ...prev,
                          missions: prev.missions.filter((x) => x.id !== id),
                          goals: prev.goals.map((g) => ({
                            ...g,
                            links: g.links.filter((x) => x !== id),
                          })),
                        }));
                        notify("Missão removida.", "Missões");
                      } catch (err) {
                        notify(
                          err instanceof Error ? err.message : "Erro ao remover missão.",
                          "Sistema",
                        );
                      }
                    })();
                  });
                }}
              />
            )}

            {page === "Objetivos" && (
              <Objectives
                items={goals}
                missions={missions}
                save={(g) => {
                  const isNew = !goals.some((x) => x.id === g.id);
                  void saveCloudGoal(userId, g, isNew)
                    .then((saved) => {
                      commitLocalState((prev) => ({
                        ...prev,
                        goals: upsert(prev.goals, saved),
                      }));
                      notify("Objetivo salvo na nuvem.");
                    })
                    .catch((err) => {
                      notify(
                        err instanceof Error ? err.message : "Erro ao salvar objetivo.",
                        "Sistema",
                      );
                    });
                }}
                remove={(id) => {
                  const target = goals.find((x) => x.id === id);
                  if (!target) return;
                  requestRemoval(target.name, () => {
                    void deleteCloudGoal(userId, id)
                      .then(() => {
                        commitLocalState((prev) => ({
                          ...prev,
                          goals: prev.goals.filter((x) => x.id !== id),
                        }));
                        notify("Objetivo removido.");
                      })
                      .catch((err) => {
                        notify(
                          err instanceof Error ? err.message : "Erro ao remover objetivo.",
                          "Sistema",
                        );
                      });
                  });
                }}
              />
            )}

            {page === "Hábitos" && (
              <Habits
                items={habits}
                toggle={(h, dateKeyStr) => {
                  void toggleHabit(h, dateKeyStr);
                }}
                save={(h) => {
                  const isNew = !habits.some((x) => x.id === h.id);
                  void saveCloudHabit(userId, h, isNew)
                    .then((saved) => {
                      commitLocalState((prev) => ({
                        ...prev,
                        habits: upsert(prev.habits, saved),
                      }));
                      notify("Hábito salvo na nuvem.");
                    })
                    .catch((err) => {
                      notify(
                        err instanceof Error ? err.message : "Erro ao salvar hábito.",
                        "Sistema",
                      );
                    });
                }}
                remove={(id) => {
                  const target = habits.find((x) => x.id === id);
                  if (!target) return;
                  requestRemoval(target.name, () => {
                    void deleteCloudHabit(userId, id)
                      .then(() => {
                        commitLocalState((prev) => ({
                          ...prev,
                          habits: prev.habits.filter((x) => x.id !== id),
                        }));
                        notify("Hábito removido.");
                      })
                      .catch((err) => {
                        notify(
                          err instanceof Error ? err.message : "Erro ao remover hábito.",
                          "Sistema",
                        );
                      });
                  });
                }}
              />
            )}

            {page === "Status" && (
              <>
                <div className="overview-grid">
                  {playerPanel}
                  {attributePanel}
                </div>
                {statPanel}
              </>
            )}

            <div hidden={page !== "Foco"}>
              <Focus
                logs={focus}
                onFocusStateChange={(isFocusing) => {
                  void realtimeRef.current?.updatePresenceStatus(isFocusing);
                }}
                record={(x) => {
                  void recordCloudFocus(userId, x)
                    .then((saved) => {
                      commitLocalState((prev) => ({
                        ...prev,
                        focus: [saved, ...prev.focus],
                      }));
                    })
                    .catch((err) => {
                      notify(
                        err instanceof Error
                          ? err.message
                          : "Não foi possível salvar a sessão de foco na nuvem.",
                        "Sistema",
                      );
                    });
                }}
                notify={notify}
              />
            </div>

            {page === "Estatísticas" && (
              <>
                {statPanel}
                <div className="mt-4">
                  <Statistics
                    missions={missions}
                    habits={habits}
                    focus={focus}
                    events={events}
                    baseXp={baseXp}
                    baseAttributes={attributes.reduce((sum, [, , n]) => sum + n, 0)}
                  />
                </div>
              </>
            )}

            {page === "Conquistas" && (
              <Achievements
                items={achievements}
                history={achievementHistory}
                title={title}
                claim={(a) => {
                  if (a.ready && !achievementHistory[a.id]) {
                    void claimCloudAchievement(a.id, today)
                      .then(({ achievementId, unlockedAt }) => {
                        commitLocalState((prev) => ({
                          ...prev,
                          achievementHistory: {
                            ...prev.achievementHistory,
                            [achievementId]: unlockedAt,
                          },
                        }));
                        notify(`Conquista resgatada: ${a.name}.`, "Conquistas");
                      })
                      .catch((err) => {
                        notify(
                          err instanceof Error
                            ? err.message
                            : "Não foi possível resgatar a conquista.",
                          "Sistema",
                        );
                      });
                  }
                }}
                equip={(nextTitle) => {
                  void updateCloudProfile(userId, { equippedTitle: nextTitle })
                    .then(() => {
                      commitLocalState((prev) => ({
                        ...prev,
                        profile: { ...prev.profile, equippedTitle: nextTitle },
                      }));
                      notify("Título equipado.", "Conquistas");
                    })
                    .catch((err) => {
                      notify(
                        err instanceof Error ? err.message : "Erro ao equipar título.",
                        "Sistema",
                      );
                    });
                }}
              />
            )}

            {page === "Recompensas" && (
              <Rewards
                items={rewards}
                balance={balance}
                history={redemptions}
                save={(r) => {
                  const isNew = !rewards.some((x) => x.id === r.id);
                  void saveCloudReward(userId, r, isNew)
                    .then((saved) => {
                      commitLocalState((prev) => ({
                        ...prev,
                        rewards: upsert(prev.rewards, saved),
                      }));
                      notify("Recompensa salva na nuvem.");
                    })
                    .catch((err) => {
                      notify(
                        err instanceof Error ? err.message : "Erro ao salvar recompensa.",
                        "Sistema",
                      );
                    });
                }}
                remove={(id) => {
                  const target = rewards.find((x) => x.id === id);
                  if (!target) return;
                  requestRemoval(target.name, () => {
                    void deleteCloudReward(userId, id)
                      .then(() => {
                        commitLocalState((prev) => ({
                          ...prev,
                          rewards: prev.rewards.filter((x) => x.id !== id),
                        }));
                        notify("Recompensa removida.");
                      })
                      .catch((err) => {
                        notify(
                          err instanceof Error ? err.message : "Erro ao remover recompensa.",
                          "Sistema",
                        );
                      });
                  });
                }}
                redeem={(r) => {
                  if (balance >= r.cost) {
                    void redeemCloudReward(r.id, today)
                      .then((saved) => {
                        commitLocalState((prev) => ({
                          ...prev,
                          redemptions: [saved, ...prev.redemptions],
                        }));
                        notify(`Recompensa resgatada: ${r.name}.`);
                      })
                      .catch((err) => {
                        notify(
                          err instanceof Error ? err.message : "Saldo insuficiente ou erro de rede.",
                          "Sistema",
                        );
                      });
                  }
                }}
              />
            )}

            {page === "Comunidade" && (
              <CommunitySection
                currentUser={currentUserPublic}
                selfTabId={userId}
                players={communityPlayers}
                friendIds={communityState.social.friendIds}
                incomingRequests={communityState.social.incomingRequests}
                outgoingRequests={communityState.social.outgoingRequests}
                blockedIds={communityState.social.blockedIds}
                reports={communityState.social.reports}
                chatMessages={communityState.chatMessages}
                unreadChatCount={unreadChatCount}
                privacy={privacy}
                onUpdatePrivacy={(nextPrivacy) => {
                  void updatePrivacy(nextPrivacy).catch((err) => {
                    notify(
                      err instanceof Error ? err.message : "Erro ao salvar privacidade.",
                      "Sistema",
                    );
                  });
                }}
                onValidateIdentity={validateRemoteIdentity}
                onRenameSelf={handleRenameSelf}
                onSendChatMessage={(channelId, text) => {
                  void handleSendChatMessage(channelId, text);
                }}
                onClearChatChannel={(channelId) => {
                  void handleClearChatChannel(channelId);
                }}
                onMarkChatRead={markChatRead}
                onAcceptRequest={(id) => {
                  const fId = communityState.social.friendshipIdByPeer[id];
                  if (!fId) return;
                  void respondCloudFriendRequest(fId, "accepted")
                    .then(() => refreshCommunity())
                    .catch((err) =>
                      notify(err instanceof Error ? err.message : "Erro ao aceitar.", "Comunidade"),
                    );
                }}
                onDeclineRequest={(id) => {
                  const fId = communityState.social.friendshipIdByPeer[id];
                  if (!fId) return;
                  void respondCloudFriendRequest(fId, "declined")
                    .then(() => refreshCommunity())
                    .catch((err) =>
                      notify(err instanceof Error ? err.message : "Erro ao recusar.", "Comunidade"),
                    );
                }}
                onSendRequest={(id) => {
                  void sendCloudFriendRequest(userId, id)
                    .then(() => refreshCommunity())
                    .catch((err) =>
                      notify(
                        err instanceof Error ? err.message : "Erro ao enviar solicitação.",
                        "Comunidade",
                      ),
                    );
                }}
                onCancelRequest={(id) => {
                  const fId = communityState.social.friendshipIdByPeer[id];
                  if (!fId) return;
                  void deleteCloudFriendship(fId)
                    .then(() => refreshCommunity())
                    .catch((err) =>
                      notify(err instanceof Error ? err.message : "Erro ao cancelar.", "Comunidade"),
                    );
                }}
                onRemoveFriend={(id) => {
                  const fId = communityState.social.friendshipIdByPeer[id];
                  if (!fId) return;
                  void deleteCloudFriendship(fId)
                    .then(() => refreshCommunity())
                    .catch((err) =>
                      notify(
                        err instanceof Error ? err.message : "Erro ao remover amizade.",
                        "Comunidade",
                      ),
                    );
                }}
                onBlockPlayer={(id) => {
                  const fId = communityState.social.friendshipIdByPeer[id];
                  void blockCloudPlayer(userId, id, fId)
                    .then(() => refreshCommunity())
                    .catch((err) =>
                      notify(err instanceof Error ? err.message : "Erro ao bloquear.", "Comunidade"),
                    );
                }}
                onUnblockPlayer={(id) => {
                  void unblockCloudPlayer(userId, id)
                    .then(() => refreshCommunity())
                    .catch((err) =>
                      notify(
                        err instanceof Error ? err.message : "Erro ao desbloquear.",
                        "Comunidade",
                      ),
                    );
                }}
                onReportPlayer={(id, reason, details) => {
                  void reportCloudPlayer(userId, id, reason, details)
                    .then((rep) => {
                      setCommunityState((prev) => ({
                        ...prev,
                        social: {
                          ...prev.social,
                          reports: [rep, ...prev.social.reports],
                        },
                      }));
                    })
                    .catch((err) =>
                      notify(
                        err instanceof Error ? err.message : "Erro ao registrar denúncia.",
                        "Comunidade",
                      ),
                    );
                }}
                notify={notify}
              />
            )}

            {page === "Configurações" && (
              <Settings
                profile={profile}
                privacy={privacy}
                storageInfo={{
                  backend: "supabase",
                  syncStatus,
                  lastSavedAt,
                  missionsCount: missions.length,
                  goalsCount: goals.length,
                  habitsCount: habits.length,
                  focusCount: focus.length,
                  rewardsCount: rewards.length,
                  localMigrationCount: migrationCandidates.length,
                }}
                accountEmail={userEmail}
                validateIdentity={validateRemoteIdentity}
                save={async (p) => {
                  await updateProfile(p);
                  const item = makeNotice("Preferências atualizadas e sincronizadas.");
                  setNotice(p.alerts ? item : null);
                  commitLocalState((prev) => ({
                    ...prev,
                    messages: [item, ...prev.messages].slice(0, 40),
                  }));
                  void createCloudNotice(userId, item);
                }}
                savePrivacy={async (nextPriv) => {
                  await updatePrivacy(nextPriv);
                }}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
                onClearAllData={handleClearAllData}
                onOpenMigration={() => setShowMigrationModal(true)}
                onDeleteAccount={async () => {
                  const res = await deleteCloudAccount();
                  if (!res.ok) {
                    notify(res.error, "Sistema");
                  }
                }}
                onReplayOpening={() => setAwake(true)}
                onLogout={() => {
                  void onLogout();
                }}
              />
            )}
          </ModuleErrorBoundary>

          <footer>
            <span>ASCEND // SINCRONIZADO NA NUVEM (SUPABASE)</span>
            <span>
              {syncStatus === "error"
                ? "Sem conexão em tempo real no momento; alterações serão validadas ao reconectar."
                : "Dados sincronizados em tempo real entre dispositivos com isolamento por conta."}
            </span>
          </footer>
        </main>
      </div>

      <div className="toast-system" role="status">
        {notice && (
          <div className="toast transmission" key={notice.id}>
            <span className="tile">
              <Icon name={notice.xp !== undefined ? "check" : "bell"} size={18} />
            </span>
            <div className="min-w-0">
              <div className="tech">{notice.group.toUpperCase()} // SISTEMA</div>
              <strong>{notice.title}</strong>
              {notice.detail && <p>{notice.detail}</p>}
              {notice.xp !== undefined && (
                <div className="flex flex-wrap gap-2 mt-2">
                  <span className="badge">+{notice.xp} XP</span>
                  <span className="badge">+{notice.points} PONTOS DE ATRIBUTO</span>
                </div>
              )}
            </div>
            <button type="button" aria-label="Dispensar aviso" onClick={() => setNotice(null)}>
              ×
            </button>
          </div>
        )}
      </div>

      {modal === "Notificações" && (
        <NotificationCenter
          items={messages}
          mark={mark}
          markAll={() => mark()}
          close={() => setModal("")}
        />
      )}

      {modal === "Menu" && (
        <SystemWindow
          title="Navegação"
          kicker="ASCEND // TERMINAL"
          kind="navigation-window"
          close={() => setModal("")}
        >
          {navigation}
          <button type="button" autoFocus className="secondary" onClick={() => setModal("")}>
            Fechar navegação
          </button>
        </SystemWindow>
      )}

      {modal === "Perfil do jogador" && (
        <SystemWindow title={modal} kicker="// IDENTIFICAÇÃO" close={() => setModal("")}>
          <p>
            {profile.name} ({profile.username}) · Rank {rank} · Nível {level} · {format(xp)} XP
          </p>
          <div className="action-row">
            <button type="button" className="secondary" onClick={() => navigate("Comunidade")}>
              Abrir comunidade
            </button>
            <button type="button" className="secondary" onClick={() => navigate("Configurações")}>
              Backup e ajustes
            </button>
            <button
              type="button"
              className="secondary danger"
              onClick={() => {
                void onLogout();
              }}
            >
              Sair da conta
            </button>
            <button type="button" autoFocus className="cta" onClick={() => setModal("")}>
              Fechar
            </button>
          </div>
        </SystemWindow>
      )}

      {modal === "Atributos" && (
        <SystemWindow
          title="Confirmar distribuição"
          kicker="// EVOLUÇÃO DE ATRIBUTOS"
          close={() => setModal("")}
        >
          <p>
            Aplicar {pendingPoints} {pendingPoints === 1 ? "ponto" : "pontos"} aos atributos abaixo?
          </p>
          <ul className="grid gap-2">
            {attributes
              .filter(([code]) => (draft[code] ?? 0) > 0)
              .map(([code, name]) => (
                <li className="quest" key={code}>
                  {name} <strong className="tech">+{draft[code]}</strong>
                </li>
              ))}
          </ul>
          <div className="action-row">
            <button type="button" autoFocus className="secondary" onClick={() => setModal("")}>
              Voltar
            </button>
            <button
              type="button"
              className="cta"
              disabled={!pendingPoints || pendingPoints > points}
              onClick={() => {
                void distributeCloudAttributes(draft, today)
                  .then((added) => {
                    commitLocalState((prev) => ({
                      ...prev,
                      events: [...prev.events, ...added],
                    }));
                    setDraft({});
                    setModal("");
                    notify("Distribuição confirmada e sincronizada.", "Progressão");
                  })
                  .catch((err) => {
                    notify(
                      err instanceof Error
                        ? err.message
                        : "Não foi possível confirmar a distribuição.",
                      "Sistema",
                    );
                  });
              }}
            >
              Confirmar pontos
            </button>
          </div>
        </SystemWindow>
      )}

      {confirmation && (
        <SystemWindow
          title="Confirmar remoção"
          kicker="// AÇÃO IRREVERSÍVEL"
          close={() => setConfirmation(null)}
        >
          <p>Remover “{confirmation.name}” da sua conta sincronizada?</p>
          <div className="action-row">
            <button
              type="button"
              autoFocus
              className="secondary"
              onClick={() => setConfirmation(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="secondary danger"
              onClick={() => {
                confirmation.run();
                setConfirmation(null);
              }}
            >
              Remover item
            </button>
          </div>
        </SystemWindow>
      )}

      {showMigrationModal && migrationCandidates.length > 0 && (
        <SystemWindow
          title="Migrar dados locais para a nuvem"
          kicker="// MIGRAÇÃO SEGURA DE DADOS"
          close={() => !migrationStatus.running && setShowMigrationModal(false)}
        >
          <p>
            Conta conectada: <strong>{profile.name}</strong> (
            <span className="tech">{userEmail || profile.username}</span>). Selecione qual conta
            local deste navegador deseja importar de forma idempotente:
          </p>

          {migrationStatus.error && (
            <p className="field-error" role="alert">
              {migrationStatus.error}
            </p>
          )}

          <div className="grid gap-3">
            {migrationCandidates.map((cand) => {
              const isCompleted =
                cand.alreadyMigratedToCurrent ||
                migrationStatus.completedForId === cand.localAccountId;
              return (
                <div className="panel p-3" key={cand.localAccountId}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong>{cand.displayName}</strong>{" "}
                      <span className="tech">{cand.username}</span>
                      {cand.email && <p className="text-xs">{cand.email}</p>}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {cand.emailMatches ? (
                        <span className="badge self-badge">E-MAIL COMPATÍVEL</span>
                      ) : (
                        <span className="badge">CONFIRMAR VÍNCULO</span>
                      )}
                      {isCompleted && <span className="badge friend-badge">MIGRADO</span>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <span className="badge">{cand.counts.missions} missões</span>
                    <span className="badge">{cand.counts.goals} objetivos</span>
                    <span className="badge">{cand.counts.habits} hábitos</span>
                    <span className="badge">{cand.counts.focus} foco</span>
                    <span className="badge">{cand.counts.rewards} recompensas</span>
                  </div>
                  <div className="action-row mt-3">
                    <button
                      type="button"
                      className="cta"
                      disabled={migrationStatus.running}
                      onClick={() => {
                        void (async () => {
                          setMigrationStatus({ running: true, error: "" });
                          const result = await executeLocalAccountMigration({
                            candidate: cand,
                            cloudUserId: userId,
                            currentAvatarPath: currentAccount?.profile.avatarPath ?? "",
                          });
                          if (!result.ok) {
                            setMigrationStatus({ running: false, error: result.error });
                            return;
                          }
                          await refreshCloudAccount();
                          await refreshCommunity();
                          const refreshedCands = await inspectLocalMigrationCandidates(
                            userId,
                            userEmail,
                            profile.username,
                          );
                          setMigrationCandidates(refreshedCands);
                          setMigrationStatus({
                            running: false,
                            error: "",
                            completedForId: cand.localAccountId,
                            verifiedCounts: result.verifiedCounts,
                            migratedAvatar: result.migratedAvatar,
                            migratedChatCount: result.migratedChatCount,
                          });
                          notify(
                            `Migração concluída e verificada para ${cand.displayName}.`,
                            "Sistema",
                          );
                        })();
                      }}
                    >
                      {migrationStatus.running
                        ? "Migrando..."
                        : isCompleted
                          ? "Reimportar sem duplicar"
                          : "Migrar para esta conta"}
                    </button>

                    {isCompleted && (
                      <button
                        type="button"
                        className="secondary danger"
                        disabled={migrationStatus.running}
                        onClick={() => {
                          void (async () => {
                            try {
                              await cleanupMigratedLocalAccount(cand.localAccountId, userId);
                              const refreshedCands = await inspectLocalMigrationCandidates(
                                userId,
                                userEmail,
                                profile.username,
                              );
                              setMigrationCandidates(refreshedCands);
                              notify(
                                "Cópia local removida após confirmação da nuvem.",
                                "Sistema",
                              );
                            } catch (err) {
                              setMigrationStatus({
                                running: false,
                                error:
                                  err instanceof Error
                                    ? err.message
                                    : "Erro ao limpar cópia local.",
                              });
                            }
                          })();
                        }}
                      >
                        Remover cópia local
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="action-row">
            <button
              type="button"
              className="secondary"
              disabled={migrationStatus.running}
              onClick={() => setShowMigrationModal(false)}
            >
              Fechar
            </button>
          </div>
        </SystemWindow>
      )}

      {awake ? (
        <Awakening
          playerName={profile.name}
          close={() => {
            try {
              sessionStorage.setItem("ascend-awake", "1");
            } catch {
              /* storage unavailable */
            }
            setAwake(false);
          }}
        />
      ) : (
        milestones[0] && (
          <ProgressWindow
            key={`${milestones[0].kind}-${milestones[0].to}`}
            event={milestones[0]}
            next={milestones.length > 1}
            close={() => setMilestones((xs) => xs.slice(1))}
          />
        )
      )}
    </div>
  );
}
