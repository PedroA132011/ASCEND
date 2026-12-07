import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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
  ACCOUNTS_STORAGE_KEY,
  SOCIAL_GRAPH_KEY,
  buildCommunityRoster,
  getSocialForAccount,
  logoutCurrentSession,
  mutateSocialGraph,
  resolveInitialAccountForTab,
  syncAccountPublicSnapshot,
  validateAccountIdentity,
  type SocialEdgeState,
  type StoredAccount,
} from "./auth";
import {
  XP_PER_LEVEL,
  levelFromXp,
  rankFromLevel,
  type ActivePeer,
  type ChatMessage,
  type PrivacySettings,
  type PublicAchievement,
  type PublicProfileData,
} from "./community";
import {
  ACTIVE_TABS_KEY,
  SCHEMA_VERSION,
  SHARED_CHAT_KEY,
  announceActiveTab,
  buildBackupPayload,
  clearAllLocalData,
  createDefaultCollections,
  createDefaultMeta,
  getOrCreateTabId,
  getOtherActivePeers,
  loadCollectionsAsync,
  loadMetaSync,
  loadSharedChatMessages,
  removeActiveTab,
  saveCollectionsAsync,
  saveMetaSync,
  saveSharedChatMessages,
  type BackupParseResult,
  type LocalCollections,
  type LocalMeta,
} from "./storage";

type AscendNetworkEvent =
  | { type: "presence"; peer: ActivePeer }
  | { type: "peer-leave"; tabId: string }
  | { type: "chat-message"; message: ChatMessage; senderTabId: string }
  | { type: "chat-clear"; channelId: string; senderTabId: string }
  | {
      type: "friend-request";
      fromTabId: string;
      fromAccountId: string;
      fromName: string;
      toAccountId: string;
    }
  | {
      type: "friend-accept";
      fromTabId: string;
      fromAccountId: string;
      fromName: string;
      toAccountId: string;
    }
  | { type: "friend-decline"; fromTabId: string; toAccountId: string }
  | { type: "friend-cancel"; fromTabId: string; toAccountId: string }
  | { type: "friend-remove"; fromTabId: string; toAccountId: string };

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
  Comunidade: "Perfil público, ranking local, chat entre jogadores e controles de privacidade.",
  Configurações: "Personalize seu perfil, privacidade e backup local dos dados.",
};

const baseXp = 0;
const rankOf = rankFromLevel;
const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item];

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
  const [activeAccount, setActiveAccount] = useState<StoredAccount | null>(() =>
    resolveInitialAccountForTab(selfTabId),
  );
  const [loginAwake, setLoginAwake] = useState(false);
  const [guestPeers, setGuestPeers] = useState<ActivePeer[]>(() => getOtherActivePeers(selfTabId));

  useEffect(() => {
    if (activeAccount) return;
    const sync = () => setGuestPeers(getOtherActivePeers(selfTabId));
    sync();
    const bc =
      typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("ascend-network") : null;
    if (bc) {
      bc.onmessage = (ev) => {
        const data = ev.data as AscendNetworkEvent;
        if (!data || typeof data !== "object") return;
        if (data.type === "presence" && data.peer.tabId !== selfTabId) {
          setGuestPeers((prev) => [...prev.filter((p) => p.tabId !== data.peer.tabId), data.peer]);
        } else if (data.type === "peer-leave") {
          setGuestPeers((prev) => prev.filter((p) => p.tabId !== data.tabId));
        }
      };
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTIVE_TABS_KEY) sync();
    };
    const timer = window.setInterval(sync, 2000);
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      bc?.close();
    };
  }, [activeAccount, selfTabId]);

  if (!activeAccount) {
    return (
      <AuthGateway
        activePeers={guestPeers}
        onAuthenticated={(account) => {
          try {
            sessionStorage.removeItem("ascend-awake");
          } catch {
            /* ignore */
          }
          setLoginAwake(true);
          setActiveAccount(account);
        }}
      />
    );
  }

  return (
    <AuthenticatedTerminal
      key={activeAccount.id}
      account={activeAccount}
      selfTabId={selfTabId}
      initialAwake={loginAwake}
      onAccountUpdated={setActiveAccount}
      onLogout={() => {
        removeActiveTab(selfTabId);
        try {
          const bc =
            typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("ascend-network") : null;
          bc?.postMessage({ type: "peer-leave", tabId: selfTabId } satisfies AscendNetworkEvent);
          bc?.close();
          sessionStorage.removeItem("ascend-awake");
        } catch {
          /* ignore */
        }
        logoutCurrentSession();
        setLoginAwake(false);
        setActiveAccount(null);
      }}
    />
  );
}

function AuthenticatedTerminal({
  account,
  selfTabId,
  initialAwake,
  onAccountUpdated,
  onLogout,
}: {
  account: StoredAccount;
  selfTabId: string;
  initialAwake: boolean;
  onAccountUpdated: (next: StoredAccount) => void;
  onLogout: () => void;
}) {
  const [initialBoot] = useState(() => {
    const loaded = loadMetaSync(account.id);
    return {
      ...loaded,
      meta: {
        ...loaded.meta,
        onboardingCompleted: true,
        profile: {
          ...loaded.meta.profile,
          name: loaded.hasStoredData ? loaded.meta.profile.name : account.displayName,
          username: loaded.hasStoredData ? loaded.meta.profile.username : account.username,
        },
      },
    };
  });
  const [meta, setMeta] = useState<LocalMeta>(initialBoot.meta);
  const [collections, setCollections] = useState<LocalCollections>(() =>
    createDefaultCollections(),
  );
  const [sharedChat, setSharedChat] = useState<ChatMessage[]>(() => loadSharedChatMessages());
  const [socialState, setSocialState] = useState<SocialEdgeState>(() =>
    getSocialForAccount(account.id),
  );
  const [, setRosterVersion] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [storageBackend, setStorageBackend] = useState<"indexeddb" | "localstorage" | "default">(
    "indexeddb",
  );
  const [lastSavedAt, setLastSavedAt] = useState<string>(initialBoot.meta.updatedAt);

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
  const [peers, setPeers] = useState<ActivePeer[]>(() => getOtherActivePeers(selfTabId));
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const reminded = useRef("");
  const networkRef = useRef<BroadcastChannel | null>(null);

  const profile: Profile = {
    ...meta.profile,
    avatar: collections.avatarData,
  };
  const privacy = meta.privacy;
  const title = meta.title;
  const missions = collections.missions;
  const goals = collections.goals;
  const habits = collections.habits;
  const rewards = collections.rewards;
  const focus = collections.focus;
  const events = collections.events;
  const redemptions = collections.redemptions;
  const achievementHistory = collections.achievementHistory;
  const messages = collections.messages;
  const communityState = collections.community;

  // Hydrate account collections from IndexedDB (with fallback to localStorage) on mount
  useEffect(() => {
    let active = true;
    loadCollectionsAsync(account.id).then((loaded) => {
      if (!active) return;
      const notices = [...loaded.collections.messages];
      if (initialBoot.recovered || loaded.recovered) {
        const recoveryNotice = makeNotice(
          "Dados locais corrompidos foram recuperados com segurança.",
          "Sistema",
          {
            detail: "Os registros inválidos foram descartados sem interromper o terminal.",
          },
        );
        notices.unshift(recoveryNotice);
        setNotice(recoveryNotice);
      }
      setCollections({ ...loaded.collections, messages: notices.slice(0, 40) });
      setStorageBackend(loaded.backend);
      setLastSavedAt(loaded.collections.updatedAt);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, [account.id, initialBoot.recovered]);

  // Persist lightweight meta to localStorage whenever changed (after hydration)
  useEffect(() => {
    if (!hydrated) return;
    saveMetaSync(meta, account.id);
    setLastSavedAt(new Date().toISOString());
  }, [meta, hydrated, account.id]);

  // Persist account collections to IndexedDB (with localStorage fallback) whenever changed
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    saveCollectionsAsync(collections, account.id).then((backend) => {
      if (cancelled) return;
      if (backend !== "failed") setStorageBackend(backend);
      setLastSavedAt(new Date().toISOString());
    });
    return () => {
      cancelled = true;
    };
  }, [collections, hydrated, account.id]);

  useEffect(() => {
    if (!profile.reminder) return;
    const check = () => {
      const d = new Date();
      const key = dayKey(d);
      const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      if (time >= profile.reminder && reminded.current !== key) {
        reminded.current = key;
        notify("Lembrete diário: confira suas missões e seus hábitos.", "Lembretes");
      }
    };
    check();
    const timer = window.setInterval(check, 15000);
    return () => window.clearInterval(timer);
  }, [profile.reminder, profile.alerts]);

  function postNetworkEvent(event: AscendNetworkEvent) {
    try {
      networkRef.current?.postMessage(event);
    } catch {
      /* ignore */
    }
  }

  function validateIdentity(name: string, username: string) {
    const freshPeers = getOtherActivePeers(selfTabId);
    const mergedPeers = [...peers];
    for (const fp of freshPeers) {
      if (!mergedPeers.some((p) => p.tabId === fp.tabId)) mergedPeers.push(fp);
    }
    return validateAccountIdentity(account.id, selfTabId, name, username, mergedPeers);
  }

  function notify(text: string, group: Group = "Sistema", extra: Partial<SystemNotice> = {}) {
    const item = makeNotice(text, group, extra);
    setCollections((c) => ({ ...c, messages: [item, ...c.messages].slice(0, 40) }));
    if (profile.alerts) setNotice(item);
  }

  function navigate(next: string) {
    setModal("");
    if (next !== "Status") setDraft({});
    setPage(next);
    window.scrollTo(0, 0);
  }

  function updateProfile(nextProfile: Profile) {
    const { avatar, name, username, ...rest } = nextProfile;
    setMeta((m) => ({
      ...m,
      onboardingCompleted: true,
      profile: { ...rest, name, username },
    }));
    setCollections((c) => ({ ...c, avatarData: avatar }));
    if (account.displayName !== name || account.username !== username) {
      onAccountUpdated({ ...account, displayName: name, username });
    }
  }

  function updatePrivacy(nextPrivacy: PrivacySettings) {
    setMeta((m) => ({ ...m, privacy: nextPrivacy }));
  }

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

  function toggleMission(m: Mission) {
    const done = isDone(m, now);
    const logs = done
      ? m.logs.filter(
          (d) =>
            m.repeat && (m.period === "Diária" ? d !== today : d < weekStart(now) || d > today),
        )
      : [...m.logs, today];
    setCollections((c) => ({ ...c, missions: upsert(c.missions, { ...m, logs }) }));
    if (done) {
      notify(`${m.name}: conclusão desfeita.`, "Missões");
      return;
    }
    notify("Missão concluída", "Missões", { detail: m.name, xp: m.xp, points: m.points });
    const next = levelFromXp(xp + m.xp);
    const newRank = rankOf(next);
    if (next > level) {
      const reward = (next - level) * 2;
      const awards: Milestone[] = [
        { kind: "level", from: String(level), to: String(next), reward },
      ];
      const progNotice = makeNotice(`Nível ${next} alcançado`, "Progressão", {
        detail: `Nível ${level} → ${next} · +${reward} pontos de atributo.`,
      });
      const extraNotices = [progNotice];
      if (newRank !== rank) {
        awards.push({ kind: "rank", from: rank, to: newRank, reward: 0 });
        extraNotices.unshift(
          makeNotice(`Rank ${newRank} alcançado`, "Progressão", {
            detail: `Rank ${rank} → ${newRank}`,
          }),
        );
      }
      setCollections((c) => ({
        ...c,
        messages: [...extraNotices, ...c.messages].slice(0, 40),
      }));
      setMilestones((xs) => [...xs, ...awards]);
    }
  }

  function toggleHabit(h: Habit, key: string) {
    const done = h.logs.includes(key);
    const updated: Habit = {
      ...h,
      logs: done ? h.logs.filter((d) => d !== key) : [...h.logs, key],
    };
    setCollections((c) => ({ ...c, habits: upsert(c.habits, updated) }));
    notify(done ? "Registro de hábito removido." : "Hábito registrado.");
  }

  function handleExportBackup() {
    const json = buildBackupPayload(meta, collections);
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

  function handleImportBackup(parsed: Extract<BackupParseResult, { ok: true }>) {
    const identityCheck = validateIdentity(parsed.meta.profile.name, parsed.meta.profile.username);
    const nextName = identityCheck.ok ? identityCheck.cleanName : profile.name;
    const nextUsername = identityCheck.ok ? identityCheck.cleanUsername : profile.username;
    const nextMeta: LocalMeta = {
      ...parsed.meta,
      onboardingCompleted: true,
      profile: {
        ...parsed.meta.profile,
        name: nextName,
        username: nextUsername,
      },
    };
    setMeta(nextMeta);
    setCollections(parsed.collections);
    saveMetaSync(nextMeta, account.id);
    saveCollectionsAsync(parsed.collections, account.id);
    notify("Backup restaurado com sucesso.", "Sistema", {
      detail: `${parsed.summary.missions} missões e ${parsed.summary.habits} hábitos carregados.`,
    });
  }

  async function handleClearAllData() {
    await clearAllLocalData(account.id);
    const baseMeta = createDefaultMeta();
    const freshMeta: LocalMeta = {
      ...baseMeta,
      onboardingCompleted: true,
      profile: {
        ...baseMeta.profile,
        name: profile.name,
        username: profile.username,
      },
    };
    const freshCollections = createDefaultCollections();
    setMeta(freshMeta);
    setCollections(freshCollections);
    setDraft({});
    setMilestones([]);
    setPage("Painel");
    saveMetaSync(freshMeta, account.id);
    await saveCollectionsAsync(freshCollections, account.id);
    notify("Todos os dados de progresso desta conta foram apagados.", "Sistema");
  }

  function handleRenameSelf(cleanName: string, cleanUsername: string) {
    updateProfile({
      ...profile,
      name: cleanName,
      username: cleanUsername,
    });
    notify(`Nome alterado para ${cleanName} (${cleanUsername}).`, "Comunidade");
  }

  const markChatRead = useCallback(() => {
    setUnreadChatCount((n) => (n === 0 ? n : 0));
  }, []);

  function handleSendChatMessage(channelId: string, text: string) {
    const msg: ChatMessage = {
      id: uid(),
      channelId,
      senderTabId: selfTabId,
      senderAccountId: account.id,
      senderName: profile.name,
      senderUsername: profile.username,
      senderRank: rank,
      senderLevel: level,
      senderAccent: account.publicProfile.accentHue || "#37ceff",
      text,
      sentAt: Date.now(),
    };
    setSharedChat((prev) => {
      const next = [...prev, msg].slice(-200);
      saveSharedChatMessages(next);
      return next;
    });
    postNetworkEvent({ type: "chat-message", message: msg, senderTabId: selfTabId });
  }

  function handleClearChatChannel(channelId: string) {
    setSharedChat((prev) => {
      const next = prev.filter((m) => m.channelId !== channelId);
      saveSharedChatMessages(next);
      return next;
    });
    postNetworkEvent({ type: "chat-clear", channelId, senderTabId: selfTabId });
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
          onError={() => updateProfile({ ...profile, avatar: "" })}
        />
      ) : (
        !image && <Icon name="user" />
      )}
    </span>
  );

  const playerPanel = (
    <section className="hero player-panel">
      {image && <img src="/ascend.png" alt="" onError={() => setImage(false)} />}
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
      <span className="hero-id">LOCAL // V{SCHEMA_VERSION}</span>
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
            {checkButton(m.name, isDone(m), () => toggleMission(m))}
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
            {checkButton(h.name, h.logs.includes(today), () => toggleHabit(h, today))}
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
    id: account.id,
    isSelf: true,
    username: profile.username,
    displayName: profile.name,
    avatar: profile.avatar || undefined,
    accentHue: account.publicProfile.accentHue || "#37ceff",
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
      memberSince: meta.firstSeenAt,
    },
    presence: "Online",
    privacy: {
      showXpProgress: privacy.showXpProgress,
      showAchievements: privacy.showAchievements,
      showTitles: privacy.showTitles,
      showStats: privacy.showStats,
      allowFriendRequests: privacy.allowFriendRequests,
    },
  };

  const currentPeer: ActivePeer = {
    tabId: selfTabId,
    accountId: account.id,
    displayName: profile.name,
    username: profile.username,
    avatar: profile.avatar || undefined,
    accentHue: account.publicProfile.accentHue || "#37ceff",
    totalXp: xp,
    weeklyXp: weekXp,
    monthlyXp: monthXp,
    level,
    rank,
    equippedTitle: title,
    titles: publicTitles,
    achievements: publicAchievements,
    stats: currentUserPublic.stats,
    privacy: currentUserPublic.privacy,
    lastSeen: Date.now(),
  };

  const currentPeerRef = useRef(currentPeer);
  currentPeerRef.current = currentPeer;
  const pageRef = useRef(page);
  pageRef.current = page;
  const blockedIdsRef = useRef(communityState.blockedIds);
  blockedIdsRef.current = communityState.blockedIds;
  const allowRequestsRef = useRef(privacy.allowFriendRequests);
  allowRequestsRef.current = privacy.allowFriendRequests;
  const alertsRef = useRef(profile.alerts);
  alertsRef.current = profile.alerts;

  useEffect(() => {
    if (!hydrated) return;
    syncAccountPublicSnapshot(account.id, {
      displayName: profile.name,
      username: profile.username,
      privacy,
      snapshot: {
        avatar: profile.avatar || undefined,
        totalXp: xp,
        weeklyXp: weekXp,
        monthlyXp: monthXp,
        level,
        rank,
        equippedTitle: title,
        titles: publicTitles,
        achievements: publicAchievements,
        stats: currentUserPublic.stats,
      },
    });
    announceActiveTab(currentPeerRef.current);
    postNetworkEvent({ type: "presence", peer: currentPeerRef.current });
  }, [
    hydrated,
    account.id,
    selfTabId,
    profile.name,
    profile.username,
    profile.avatar,
    xp,
    weekXp,
    monthXp,
    level,
    rank,
    title,
    privacy,
    publicTitles.length,
    publicAchievements.length,
  ]);

  useEffect(() => {
    const bc =
      typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("ascend-network") : null;
    networkRef.current = bc;

    const pushRemoteNotice = (text: string, group: Group = "Comunidade") => {
      const item = makeNotice(text, group);
      setCollections((c) => ({ ...c, messages: [item, ...c.messages].slice(0, 40) }));
      if (alertsRef.current) setNotice(item);
    };

    const handleEvent = (data: AscendNetworkEvent) => {
      if (!data || typeof data !== "object") return;
      if (data.type === "presence") {
        if (data.peer.tabId === selfTabId) return;
        setPeers((prev) => [...prev.filter((p) => p.tabId !== data.peer.tabId), data.peer]);
        return;
      }
      if (data.type === "peer-leave") {
        if (data.tabId === selfTabId) return;
        setPeers((prev) => prev.filter((p) => p.tabId !== data.tabId));
        return;
      }
      if (data.type === "chat-message") {
        if (data.senderTabId === selfTabId) return;
        const senderKey = data.message.senderAccountId ?? data.senderTabId;
        if (blockedIdsRef.current.includes(senderKey)) return;
        setSharedChat((prev) => {
          if (prev.some((m) => m.id === data.message.id)) return prev;
          return [...prev, data.message].slice(-200);
        });
        setUnreadChatCount((n) => n + 1);
        if (pageRef.current !== "Comunidade") {
          pushRemoteNotice(`Nova mensagem de ${data.message.senderName} no chat.`);
        }
        return;
      }
      if (data.type === "chat-clear") {
        if (data.senderTabId === selfTabId) return;
        setSharedChat((prev) => prev.filter((m) => m.channelId !== data.channelId));
        return;
      }
      if (data.type === "friend-request" && data.toAccountId === account.id) {
        if (blockedIdsRef.current.includes(data.fromAccountId) || !allowRequestsRef.current) return;
        setSocialState(getSocialForAccount(account.id));
        pushRemoteNotice(`${data.fromName} enviou uma solicitação de amizade.`);
        return;
      }
      if (data.type === "friend-accept" && data.toAccountId === account.id) {
        setSocialState(getSocialForAccount(account.id));
        pushRemoteNotice(`${data.fromName} aceitou sua solicitação de amizade.`);
        return;
      }
      if (
        (data.type === "friend-decline" ||
          data.type === "friend-cancel" ||
          data.type === "friend-remove") &&
        data.toAccountId === account.id
      ) {
        setSocialState(getSocialForAccount(account.id));
      }
    };

    if (bc) {
      bc.onmessage = (ev) => handleEvent(ev.data as AscendNetworkEvent);
    }

    const syncPeers = () => {
      announceActiveTab(currentPeerRef.current);
      setPeers(getOtherActivePeers(selfTabId));
    };

    syncPeers();
    bc?.postMessage({ type: "presence", peer: currentPeerRef.current });

    const interval = window.setInterval(syncPeers, 2000);
    const onStorage = (e: StorageEvent) => {
      if (e.key === ACTIVE_TABS_KEY) {
        setPeers(getOtherActivePeers(selfTabId));
      } else if (e.key === ACCOUNTS_STORAGE_KEY) {
        setRosterVersion((v) => v + 1);
      } else if (e.key === SHARED_CHAT_KEY) {
        setSharedChat(loadSharedChatMessages());
      } else if (e.key === SOCIAL_GRAPH_KEY) {
        setSocialState(getSocialForAccount(account.id));
      }
    };
    const onUnload = () => {
      removeActiveTab(selfTabId);
      bc?.postMessage({ type: "peer-leave", tabId: selfTabId });
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("pagehide", onUnload);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("pagehide", onUnload);
      bc?.close();
      networkRef.current = null;
    };
  }, [selfTabId, account.id]);

  const communityPlayers = buildCommunityRoster(account.id, peers);

  const unread = messages.filter((x) => !x.read).length;
  const communityBadgeCount = unreadChatCount + socialState.incomingRequests.length;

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

  const mark = (id?: string) =>
    setCollections((c) => ({
      ...c,
      messages: c.messages.map((x) => (!id || x.id === id ? { ...x, read: true } : x)),
    }));

  const requestRemoval = (name: string, run: () => void) => setConfirmation({ name, run });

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
          <div>VERSÃO 01.04</div>
          <button type="button" className="secondary logout-btn" onClick={onLogout}>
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
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="eyebrow"> // TERMINAL DO JOGADOR</div>
              <h1>{page}</h1>
              {descriptions[page] && <p className="mt-2">{descriptions[page]}</p>}
            </div>
            {page === "Painel" && (
              <div className="badge">
                <span className="signal" /> SESSÃO CONECTADA · {profile.username.toUpperCase()}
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
                toggle={toggleMission}
                save={(m) => {
                  setCollections((c) => ({ ...c, missions: upsert(c.missions, m) }));
                  notify("Missão salva.", "Missões");
                }}
                remove={(id) => {
                  const target = missions.find((x) => x.id === id);
                  if (!target) return;
                  requestRemoval(target.name, () => {
                    setCollections((c) => ({
                      ...c,
                      missions: c.missions.filter((x) => x.id !== id),
                      goals: c.goals.map((g) => ({
                        ...g,
                        links: g.links.filter((x) => x !== id),
                      })),
                    }));
                    notify("Missão removida.", "Missões");
                  });
                }}
              />
            )}

            {page === "Objetivos" && (
              <Objectives
                items={goals}
                missions={missions}
                save={(g) => {
                  setCollections((c) => ({ ...c, goals: upsert(c.goals, g) }));
                  notify("Objetivo salvo.");
                }}
                remove={(id) => {
                  const target = goals.find((x) => x.id === id);
                  if (!target) return;
                  requestRemoval(target.name, () => {
                    setCollections((c) => ({
                      ...c,
                      goals: c.goals.filter((x) => x.id !== id),
                    }));
                    notify("Objetivo removido.");
                  });
                }}
              />
            )}

            {page === "Hábitos" && (
              <Habits
                items={habits}
                toggle={toggleHabit}
                save={(h) => {
                  setCollections((c) => ({ ...c, habits: upsert(c.habits, h) }));
                  notify("Hábito salvo.");
                }}
                remove={(id) => {
                  const target = habits.find((x) => x.id === id);
                  if (!target) return;
                  requestRemoval(target.name, () => {
                    setCollections((c) => ({
                      ...c,
                      habits: c.habits.filter((x) => x.id !== id),
                    }));
                    notify("Hábito removido.");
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
                record={(x) => setCollections((c) => ({ ...c, focus: [x, ...c.focus] }))}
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
                    setCollections((c) => ({
                      ...c,
                      achievementHistory: { ...c.achievementHistory, [a.id]: today },
                    }));
                    notify(`Conquista resgatada: ${a.name}.`, "Conquistas");
                  }
                }}
                equip={(nextTitle) => {
                  setMeta((m) => ({ ...m, title: nextTitle }));
                  notify("Título equipado.", "Conquistas");
                }}
              />
            )}

            {page === "Recompensas" && (
              <Rewards
                items={rewards}
                balance={balance}
                history={redemptions}
                save={(r) => {
                  setCollections((c) => ({ ...c, rewards: upsert(c.rewards, r) }));
                  notify("Recompensa salva.");
                }}
                remove={(id) => {
                  const target = rewards.find((x) => x.id === id);
                  if (!target) return;
                  requestRemoval(target.name, () => {
                    setCollections((c) => ({
                      ...c,
                      rewards: c.rewards.filter((x) => x.id !== id),
                    }));
                    notify("Recompensa removida.");
                  });
                }}
                redeem={(r) => {
                  if (balance >= r.cost) {
                    setCollections((c) => ({
                      ...c,
                      redemptions: [
                        { id: uid(), name: r.name, cost: r.cost, date: today },
                        ...c.redemptions,
                      ],
                    }));
                    notify(`Recompensa resgatada: ${r.name}.`);
                  }
                }}
              />
            )}

            {page === "Comunidade" && (
              <CommunitySection
                currentUser={currentUserPublic}
                selfTabId={selfTabId}
                players={communityPlayers}
                friendIds={socialState.friendIds}
                incomingRequests={socialState.incomingRequests}
                outgoingRequests={socialState.outgoingRequests}
                blockedIds={communityState.blockedIds}
                reports={communityState.reports}
                chatMessages={sharedChat}
                unreadChatCount={unreadChatCount}
                privacy={privacy}
                onUpdatePrivacy={updatePrivacy}
                onValidateIdentity={validateIdentity}
                onRenameSelf={handleRenameSelf}
                onSendChatMessage={handleSendChatMessage}
                onClearChatChannel={handleClearChatChannel}
                onMarkChatRead={markChatRead}
                onAcceptRequest={(id) => {
                  const graph = mutateSocialGraph(account.id, id, "accept", today);
                  setSocialState(graph[account.id]);
                  postNetworkEvent({
                    type: "friend-accept",
                    fromTabId: selfTabId,
                    fromAccountId: account.id,
                    fromName: profile.name,
                    toAccountId: id,
                  });
                }}
                onDeclineRequest={(id) => {
                  const graph = mutateSocialGraph(account.id, id, "decline", today);
                  setSocialState(graph[account.id]);
                  postNetworkEvent({
                    type: "friend-decline",
                    fromTabId: selfTabId,
                    toAccountId: id,
                  });
                }}
                onSendRequest={(id) => {
                  const graph = mutateSocialGraph(account.id, id, "send", today);
                  setSocialState(graph[account.id]);
                  postNetworkEvent({
                    type: "friend-request",
                    fromTabId: selfTabId,
                    fromAccountId: account.id,
                    fromName: profile.name,
                    toAccountId: id,
                  });
                }}
                onCancelRequest={(id) => {
                  const graph = mutateSocialGraph(account.id, id, "cancel", today);
                  setSocialState(graph[account.id]);
                  postNetworkEvent({
                    type: "friend-cancel",
                    fromTabId: selfTabId,
                    toAccountId: id,
                  });
                }}
                onRemoveFriend={(id) => {
                  const graph = mutateSocialGraph(account.id, id, "remove", today);
                  setSocialState(graph[account.id]);
                  postNetworkEvent({
                    type: "friend-remove",
                    fromTabId: selfTabId,
                    toAccountId: id,
                  });
                }}
                onBlockPlayer={(id) => {
                  const graph = mutateSocialGraph(account.id, id, "block", today);
                  setSocialState(graph[account.id]);
                  setCollections((c) => ({
                    ...c,
                    community: {
                      ...c.community,
                      blockedIds: c.community.blockedIds.includes(id)
                        ? c.community.blockedIds
                        : [...c.community.blockedIds, id],
                    },
                  }));
                }}
                onUnblockPlayer={(id) =>
                  setCollections((c) => ({
                    ...c,
                    community: {
                      ...c.community,
                      blockedIds: c.community.blockedIds.filter((x) => x !== id),
                    },
                  }))
                }
                onReportPlayer={(id, reason, details) =>
                  setCollections((c) => ({
                    ...c,
                    community: {
                      ...c.community,
                      reports: [
                        { id: uid(), playerId: id, reason, details, createdAt: today },
                        ...c.community.reports,
                      ],
                    },
                  }))
                }
                notify={notify}
              />
            )}

            {page === "Configurações" && (
              <Settings
                profile={profile}
                privacy={privacy}
                storageInfo={{
                  backend: storageBackend,
                  lastSavedAt,
                  missionsCount: missions.length,
                  goalsCount: goals.length,
                  habitsCount: habits.length,
                  focusCount: focus.length,
                  rewardsCount: rewards.length,
                }}
                accountEmail={account.email}
                validateIdentity={validateIdentity}
                save={(p) => {
                  updateProfile(p);
                  const item = makeNotice("Preferências atualizadas.");
                  setNotice(p.alerts ? item : null);
                  setCollections((c) => ({ ...c, messages: [item, ...c.messages].slice(0, 40) }));
                }}
                savePrivacy={updatePrivacy}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
                onClearAllData={handleClearAllData}
                onReplayOpening={() => setAwake(true)}
                onLogout={onLogout}
              />
            )}
          </ModuleErrorBoundary>

          <footer>
            <span>ASCEND // ARMAZENAMENTO LOCAL NO NAVEGADOR</span>
            <span>
              Dados salvos apenas neste dispositivo (sem sincronização entre dispositivos).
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
            <button type="button" className="secondary danger" onClick={onLogout}>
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
                const added = Object.entries(draft).flatMap(([code, n]) =>
                  Array.from({ length: n }, () => ({ code, date: today })),
                );
                setCollections((c) => ({ ...c, events: [...c.events, ...added] }));
                setDraft({});
                setModal("");
                notify("Distribuição confirmada.", "Progressão");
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
          <p>Remover “{confirmation.name}” do armazenamento local?</p>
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
