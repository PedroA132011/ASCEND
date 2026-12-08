import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Panel, Switcher } from "./OperationPages";
import { SystemWindow, type Group } from "./SystemWindows";
import {
  XP_PER_LEVEL,
  directChannelId,
  initialsOf,
  reportReasons,
  xpProgressInLevel,
  type ChatMessage,
  type CommunityPageTab,
  type CommunityPlayer,
  type CommunityReport,
  type FriendRequestItem,
  type FriendshipRelation,
  type FriendshipTab,
  type PlayerPresence,
  type PrivacySettings,
  type PublicProfileData,
  type RankCode,
  type RankingScope,
} from "./community";

const PAGE_SIZE = 6;

const communityPaths: Record<string, string> = {
  users:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  trophy:
    "M6 9H4.5a2.5 2.5 0 0 1 0-5H6 M18 9h1.5a2.5 2.5 0 0 0 0-5H18 M4 22h16 M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22 M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22 M18 2H6v7a6 6 0 0 0 12 0V2z",
  chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  send: "M22 2 11 13 M22 2l-7 20-4-9-9-4 20-7z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35",
  userPlus:
    "M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M20 8v6 M23 11h-6",
  userCheck:
    "M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M17 11l2 2 4-4",
  lock: "M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2z M7 11V7a5 5 0 0 1 10 0v4",
  flag: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z M4 22v-7",
  ban: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M4.93 4.93l14.14 14.14",
  refresh:
    "M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8 M3 3v5h5 M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16 M16 16h5v5",
  eye: "M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  back: "M19 12H5 M12 19l-7-7 7-7",
  award: "m12 2 8 5v10l-8 5-8-5V7z m-4 10 3 3 5-6",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2",
  fire: "M12 2c2 6 7 7 7 13a7 7 0 0 1-14 0c0-3 2-6 4-7 0 4 2 4 2 4z",
  target:
    "M12 2v4m0 12v4M2 12h4m12 0h4 M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
};

function CIcon({ name, size = 18 }: { name: keyof typeof communityPaths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={communityPaths[name]} />
    </svg>
  );
}

const formatNumber = (n: number) => n.toLocaleString("pt-BR");
const formatDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR");
const formatDuration = (minutes: number) =>
  minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}min`;

function PlayerAvatar({
  name,
  avatar,
  accentHue,
  presence,
  size = "md",
}: {
  name: string;
  avatar?: string;
  accentHue: string;
  presence?: PlayerPresence;
  size?: "sm" | "md" | "lg";
}) {
  const cls =
    size === "lg"
      ? "player-avatar community-avatar lg"
      : size === "sm"
        ? "player-avatar community-avatar sm"
        : "player-avatar community-avatar";
  return (
    <span className="avatar-wrap">
      <span
        className={cls}
        style={{
          borderColor: accentHue,
          boxShadow: `0 0 14px ${accentHue}35`,
        }}
        aria-hidden="true"
      >
        {avatar ? (
          <img src={avatar} alt="" />
        ) : (
          <span className="avatar-initials" style={{ color: accentHue }}>
            {initialsOf(name)}
          </span>
        )}
      </span>
      {presence && (
        <span
          className={`presence-dot ${presence === "Online" ? "online" : presence === "Em foco" ? "focus" : "offline"}`}
          title={presence}
          aria-label={`Status: ${presence}`}
        />
      )}
    </span>
  );
}

function RankBadge({ rank }: { rank: RankCode }) {
  return <span className={`badge rank-pill rank-${rank.toLowerCase()}`}>RANK {rank}</span>;
}

function SkeletonCards({ count = 3 }: { count?: number }) {
  return (
    <div className="community-grid" role="status" aria-label="Carregando dados da comunidade">
      {Array.from({ length: count }, (_, i) => (
        <div className="panel record skeleton-card" key={i}>
          <div className="skeleton-line short" />
          <div className="skeleton-row">
            <div className="skeleton-circle" />
            <div className="grow grid gap-2">
              <div className="skeleton-line" />
              <div className="skeleton-line mid" />
            </div>
          </div>
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      ))}
    </div>
  );
}

type ConfirmState = {
  title: string;
  kicker: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
};

export function CommunitySection({
  currentUser,
  selfTabId,
  players,
  friendIds,
  incomingRequests,
  outgoingRequests,
  blockedIds,
  reports,
  chatMessages,
  unreadChatCount,
  privacy,
  onUpdatePrivacy,
  onValidateIdentity,
  onRenameSelf,
  onSendChatMessage,
  onClearChatChannel,
  onMarkChatRead,
  onAcceptRequest,
  onDeclineRequest,
  onSendRequest,
  onCancelRequest,
  onRemoveFriend,
  onBlockPlayer,
  onUnblockPlayer,
  onReportPlayer,
  notify,
}: {
  currentUser: PublicProfileData;
  selfTabId: string;
  players: CommunityPlayer[];
  friendIds: string[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  blockedIds: string[];
  reports: CommunityReport[];
  chatMessages: ChatMessage[];
  unreadChatCount: number;
  privacy: PrivacySettings;
  onUpdatePrivacy: (next: PrivacySettings) => void;
  onValidateIdentity: (
    name: string,
    username: string,
  ) => Promise<
    { ok: true; cleanName: string; cleanUsername: string } | { ok: false; error: string }
  >;
  onRenameSelf: (name: string, username: string) => Promise<void>;
  onSendChatMessage: (channelId: string, text: string) => void;
  onClearChatChannel: (channelId: string) => void;
  onMarkChatRead: () => void;
  onAcceptRequest: (playerId: string) => void;
  onDeclineRequest: (playerId: string) => void;
  onSendRequest: (playerId: string) => void;
  onCancelRequest: (playerId: string) => void;
  onRemoveFriend: (playerId: string) => void;
  onBlockPlayer: (playerId: string) => void;
  onUnblockPlayer: (playerId: string) => void;
  onReportPlayer: (playerId: string, reason: string, details: string) => void;
  notify: (text: string, group?: Group, extra?: { detail?: string }) => void;
}) {
  const [activeTab, setActiveTab] = useState<CommunityPageTab>("Jogadores");
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [confirmModal, setConfirmModal] = useState<ConfirmState | null>(null);
  const [reportTarget, setReportTarget] = useState<CommunityPlayer | null>(null);

  const [search, setSearch] = useState("");
  const [rankFilter, setRankFilter] = useState<"Todos" | RankCode>("Todos");
  const [levelFilter, setLevelFilter] = useState<"Todos" | "1-5" | "6-15" | "16+">("Todos");
  const [relationFilter, setRelationFilter] = useState<
    "Todos" | "Disponíveis" | "Amigos" | "Solicitações"
  >("Todos");
  const [sortBy, setSortBy] = useState<"xp" | "level" | "name">("xp");
  const [dirPage, setDirPage] = useState(1);

  const [rankingScope, setRankingScope] = useState<RankingScope>("Global");
  const [friendshipTab, setFriendshipTab] = useState<FriendshipTab>(
    incomingRequests.length ? "Solicitações Recebidas" : "Meus Amigos",
  );
  const [showBlockedList, setShowBlockedList] = useState(false);

  const [chatChannelId, setChatChannelId] = useState("geral");
  const [chatDraft, setChatDraft] = useState("");
  const [chatError, setChatError] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (loadTimerRef.current) window.clearTimeout(loadTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (activeTab === "Chat") {
      onMarkChatRead();
      chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [activeTab, chatMessages.length, chatChannelId, onMarkChatRead]);

  function triggerRefresh(message?: string) {
    if (loadTimerRef.current) window.clearTimeout(loadTimerRef.current);
    setLoading(true);
    loadTimerRef.current = window.setTimeout(() => {
      setLoading(false);
      if (message) setStatusMessage(message);
    }, 180);
  }

  function switchMainTab(next: string) {
    setViewingProfileId(null);
    setLoading(false);
    setActiveTab(next as CommunityPageTab);
    if (next === "Chat") {
      onMarkChatRead();
    } else if (next === "Amizades" && incomingRequests.length > 0) {
      setFriendshipTab("Solicitações Recebidas");
    }
  }

  function relationOf(playerId: string): FriendshipRelation {
    if (blockedIds.includes(playerId)) return "blocked";
    if (friendIds.includes(playerId)) return "friend";
    if (incomingRequests.some((r) => r.playerId === playerId)) return "incoming";
    if (outgoingRequests.some((r) => r.playerId === playerId)) return "outgoing";
    return "none";
  }

  function toPublicProfile(p: CommunityPlayer): PublicProfileData {
    return {
      id: p.id,
      isSelf: false,
      username: p.username,
      displayName: p.displayName,
      avatar: p.avatar,
      accentHue: p.accentHue,
      totalXp: p.totalXp,
      weeklyXp: p.weeklyXp,
      monthlyXp: p.monthlyXp,
      level: p.level,
      rank: p.rank,
      equippedTitle: p.equippedTitle,
      titles: p.titles,
      achievements: p.achievements,
      stats: p.stats,
      presence: p.presence,
      privacy: p.privacy,
    };
  }

  const globalOrder = useMemo(() => {
    const entries: PublicProfileData[] = players
      .filter((p) => !blockedIds.includes(p.id) && !p.hideFromRankings)
      .map(toPublicProfile);
    if (!privacy.hideFromPublicRankings) {
      entries.push(currentUser);
    }
    return entries.sort((a, b) => b.totalXp - a.totalXp);
  }, [players, blockedIds, privacy.hideFromPublicRankings, currentUser]);

  const globalPositionOf = (id: string) => {
    const idx = globalOrder.findIndex((x) => x.id === id);
    return idx >= 0 ? idx + 1 : null;
  };

  const directoryPlayers = useMemo(() => {
    const base: PublicProfileData[] = players
      .filter((p) => !blockedIds.includes(p.id) && !p.hideFromDirectory)
      .map(toPublicProfile);
    if (!privacy.hideFromDirectory) {
      base.push(currentUser);
    }
    const q = search.trim().toLowerCase();
    return base
      .filter((p) => {
        if (q) {
          const match =
            p.displayName.toLowerCase().includes(q) ||
            p.username.toLowerCase().includes(q) ||
            p.equippedTitle.toLowerCase().includes(q);
          if (!match) return false;
        }
        if (rankFilter !== "Todos" && p.rank !== rankFilter) return false;
        if (levelFilter === "1-5" && (p.level < 1 || p.level > 5)) return false;
        if (levelFilter === "6-15" && (p.level < 6 || p.level > 15)) return false;
        if (levelFilter === "16+" && p.level < 16) return false;

        if (relationFilter !== "Todos") {
          if (p.isSelf) return false;
          const rel = relationOf(p.id);
          if (relationFilter === "Amigos" && rel !== "friend") return false;
          if (relationFilter === "Disponíveis" && rel !== "none") return false;
          if (relationFilter === "Solicitações" && rel !== "incoming" && rel !== "outgoing")
            return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "name") return a.displayName.localeCompare(b.displayName, "pt-BR");
        if (sortBy === "level") return b.level - a.level || b.totalXp - a.totalXp;
        return b.totalXp - a.totalXp;
      });
  }, [
    players,
    blockedIds,
    privacy.hideFromDirectory,
    currentUser,
    search,
    rankFilter,
    levelFilter,
    relationFilter,
    sortBy,
    friendIds,
    incomingRequests,
    outgoingRequests,
  ]);

  const totalPages = Math.max(1, Math.ceil(directoryPlayers.length / PAGE_SIZE));
  const safePage = Math.min(dirPage, totalPages);
  const paginatedPlayers = directoryPlayers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const leaderboardEntries = useMemo(() => {
    let pool: PublicProfileData[] = [];
    if (rankingScope === "Amigos") {
      pool = players
        .filter((p) => friendIds.includes(p.id) && !blockedIds.includes(p.id))
        .map(toPublicProfile);
      pool.push(currentUser);
    } else {
      pool = players
        .filter((p) => !blockedIds.includes(p.id) && !p.hideFromRankings)
        .map(toPublicProfile);
      if (!privacy.hideFromPublicRankings) {
        pool.push(currentUser);
      }
    }

    const metric = (p: PublicProfileData) =>
      rankingScope === "Semanal" ? p.weeklyXp : rankingScope === "Mensal" ? p.monthlyXp : p.totalXp;

    return pool.sort((a, b) => metric(b) - metric(a) || b.level - a.level);
  }, [players, friendIds, blockedIds, rankingScope, privacy.hideFromPublicRankings, currentUser]);

  const currentUserRankingPos = leaderboardEntries.findIndex((x) => x.isSelf) + 1;

  const activePeers = players.filter((p) => !blockedIds.includes(p.id));
  const friendsList = activePeers.filter((p) => friendIds.includes(p.id));
  const incomingList = incomingRequests
    .map((req) => ({ req, player: activePeers.find((p) => p.id === req.playerId) }))
    .filter((x): x is { req: FriendRequestItem; player: CommunityPlayer } => Boolean(x.player));
  const outgoingList = outgoingRequests
    .map((req) => ({ req, player: activePeers.find((p) => p.id === req.playerId) }))
    .filter((x): x is { req: FriendRequestItem; player: CommunityPlayer } => Boolean(x.player));
  const blockedList = players.filter((p) => blockedIds.includes(p.id));

  const viewedProfile: PublicProfileData | null = useMemo(() => {
    if (!viewingProfileId) return null;
    if (viewingProfileId === currentUser.id) return currentUser;
    const found = players.find((p) => p.id === viewingProfileId);
    return found ? toPublicProfile(found) : null;
  }, [viewingProfileId, currentUser, players]);

  const hasOtherActivePeers = activePeers.length > 0;

  const visibleChannelMessages = useMemo(() => {
    const blockedHandles = new Set(blockedList.map((p) => p.username.toLowerCase()));
    return chatMessages.filter(
      (msg) =>
        msg.channelId === chatChannelId &&
        !blockedIds.includes(msg.senderTabId) &&
        !blockedHandles.has(msg.senderUsername.toLowerCase()),
    );
  }, [chatMessages, chatChannelId, blockedIds, blockedList]);

  const activeDmPeer = friendsList.find(
    (p) => directChannelId(currentUser.id, p.id) === chatChannelId,
  );

  function openConfirm(spec: ConfirmState) {
    setConfirmModal(spec);
  }

  function handleSendFriendRequest(player: CommunityPlayer | PublicProfileData) {
    if (!player.privacy.allowFriendRequests) {
      setStatusMessage(`${player.displayName} desativou o recebimento de solicitações.`);
      return;
    }
    onSendRequest(player.id);
    setStatusMessage(`Solicitação de amizade enviada para ${player.displayName}.`);
  }

  function handleAcceptFriendRequest(player: CommunityPlayer | PublicProfileData) {
    onAcceptRequest(player.id);
    setStatusMessage(`${player.displayName} agora faz parte da sua lista de amigos.`);
  }

  function handleDeclinePrompt(player: CommunityPlayer | PublicProfileData) {
    openConfirm({
      title: "Recusar solicitação",
      kicker: "// GERENCIAR AMIZADES",
      body: `Deseja recusar a solicitação de amizade de ${player.displayName} (${player.username})?`,
      confirmLabel: "Recusar solicitação",
      danger: true,
      onConfirm: () => {
        onDeclineRequest(player.id);
        setStatusMessage(`Solicitação de ${player.displayName} recusada.`);
      },
    });
  }

  function handleCancelPrompt(player: CommunityPlayer | PublicProfileData) {
    openConfirm({
      title: "Cancelar solicitação",
      kicker: "// SOLICITAÇÃO PENDENTE",
      body: `Cancelar a solicitação de amizade enviada para ${player.displayName} (${player.username})?`,
      confirmLabel: "Cancelar solicitação",
      danger: true,
      onConfirm: () => {
        onCancelRequest(player.id);
        setStatusMessage(`Solicitação para ${player.displayName} cancelada.`);
      },
    });
  }

  function handleRemoveFriendPrompt(player: CommunityPlayer | PublicProfileData) {
    openConfirm({
      title: "Remover amizade",
      kicker: "// VÍNCULO DE AMIZADE",
      body: `Remover ${player.displayName} (${player.username}) da sua lista de amigos?`,
      confirmLabel: "Remover amizade",
      danger: true,
      onConfirm: () => {
        onRemoveFriend(player.id);
        setStatusMessage(`${player.displayName} foi removido(a) da sua lista de amigos.`);
      },
    });
  }

  function handleBlockPrompt(player: CommunityPlayer | PublicProfileData) {
    openConfirm({
      title: "Bloquear jogador",
      kicker: "// SEGURANÇA E PRIVACIDADE",
      body: `Bloquear ${player.displayName} (${player.username})?`,
      confirmLabel: "Confirmar bloqueio",
      danger: true,
      onConfirm: () => {
        onBlockPlayer(player.id);
        if (viewingProfileId === player.id) setViewingProfileId(null);
        setStatusMessage(`${player.displayName} foi bloqueado(a).`);
      },
    });
  }

  function handleUnblockPrompt(player: CommunityPlayer) {
    openConfirm({
      title: "Desbloquear jogador",
      kicker: "// SEGURANÇA E PRIVACIDADE",
      body: `Permitir que ${player.displayName} (${player.username}) volte a aparecer?`,
      confirmLabel: "Desbloquear",
      onConfirm: () => {
        onUnblockPlayer(player.id);
        setStatusMessage(`${player.displayName} foi desbloqueado(a).`);
      },
    });
  }

  function handleOpenDirectChat(player: CommunityPlayer | PublicProfileData) {
    if (relationOf(player.id) !== "friend") {
      setStatusMessage(`Adicione ${player.displayName} como amigo para enviar mensagens privadas.`);
      return;
    }
    const channel = directChannelId(currentUser.id, player.id);
    setViewingProfileId(null);
    setChatChannelId(channel);
    setActiveTab("Chat");
    onMarkChatRead();
  }

  function handleChatSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const clean = chatDraft.trim();
    if (!clean) {
      setChatError("Digite uma mensagem antes de enviar.");
      return;
    }
    setChatError("");
    onSendChatMessage(chatChannelId, clean);
    setChatDraft("");
  }

  function renderRelationButtons(player: PublicProfileData, compact = false) {
    if (player.isSelf) {
      return (
        <button type="button" className="secondary" onClick={() => setShowPrivacyModal(true)}>
          <CIcon name="lock" size={16} /> Privacidade
        </button>
      );
    }

    const rel = relationOf(player.id);
    if (rel === "friend") {
      return (
        <>
          <span className="badge friend-badge">
            <CIcon name="userCheck" size={14} /> AMIGO
          </span>
          <button type="button" className="secondary" onClick={() => handleOpenDirectChat(player)}>
            <CIcon name="chat" size={16} /> Chat
          </button>
          {!compact && (
            <button
              type="button"
              className="secondary danger"
              onClick={() => handleRemoveFriendPrompt(player)}
            >
              Remover amizade
            </button>
          )}
        </>
      );
    }
    if (rel === "incoming") {
      return (
        <>
          <button type="button" className="cta" onClick={() => handleAcceptFriendRequest(player)}>
            Aceitar
          </button>
          {!compact && (
            <button
              type="button"
              className="secondary danger"
              onClick={() => handleDeclinePrompt(player)}
            >
              Recusar
            </button>
          )}
        </>
      );
    }
    if (rel === "outgoing") {
      return (
        <button type="button" className="secondary" onClick={() => handleCancelPrompt(player)}>
          Solicitação enviada · Cancelar
        </button>
      );
    }
    if (!player.privacy.allowFriendRequests) {
      return <span className="badge">Solicitações fechadas</span>;
    }
    return (
      <button type="button" className="cta" onClick={() => handleSendFriendRequest(player)}>
        <CIcon name="userPlus" size={16} /> Adicionar amigo
      </button>
    );
  }

  return (
    <div className="community-shell">
      <div className="operation-toolbar community-topbar">
        <div className="community-nav-row" role="tablist" aria-label="Seções da Comunidade">
          {(["Jogadores", "Ranking Global", "Amizades", "Chat"] as const).map((tab) => {
            const active = !viewedProfile && activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                className={active ? "community-tab active" : "community-tab"}
                onClick={() => switchMainTab(tab)}
              >
                <CIcon
                  name={
                    tab === "Jogadores"
                      ? "users"
                      : tab === "Ranking Global"
                        ? "trophy"
                        : tab === "Amizades"
                          ? "userCheck"
                          : "chat"
                  }
                  size={16}
                />
                <span>{tab}</span>
                {tab === "Amizades" && incomingList.length > 0 && (
                  <span
                    className="nav-badge"
                    aria-label={`${incomingList.length} solicitações recebidas`}
                  >
                    {incomingList.length}
                  </span>
                )}
                {tab === "Chat" && unreadChatCount > 0 && (
                  <span className="nav-badge" aria-label={`${unreadChatCount} mensagens não lidas`}>
                    {unreadChatCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="action-row">
          <button
            type="button"
            className="secondary"
            onClick={() => setViewingProfileId(currentUser.id)}
          >
            <CIcon name="eye" size={16} /> Meu perfil público
          </button>
          <button
            type="button"
            className="secondary"
            aria-pressed={showPrivacyModal}
            onClick={() => setShowPrivacyModal(true)}
          >
            <CIcon name="shield" size={16} /> Privacidade
          </button>
        </div>
      </div>

      {!hasOtherActivePeers && (
        <div className="panel status-banner" role="note">
          <div className="grow min-w-0">
            <span className="tech">// REDE LOCAL MULTI-ABAS (SEM SERVIDOR EXTERNO)</span>
            <p>
              Você está operando em modo local sem backend externo. Para testar interação entre
              jogadores e chat em tempo real neste dispositivo, abra outra aba no mesmo navegador e
              defina um nome único — nomes duplicados não são permitidos.
            </p>
          </div>
          <button type="button" className="secondary" onClick={() => setShowRenameModal(true)}>
            Meu nome: {currentUser.displayName}
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="panel status-banner transmission" role="status">
          <div className="grow min-w-0">
            <span className="tech">// REDE ASCEND</span>
            <p>{statusMessage}</p>
          </div>
          <button
            type="button"
            className="secondary"
            aria-label="Fechar mensagem"
            onClick={() => setStatusMessage("")}
          >
            Fechar
          </button>
        </div>
      )}

      {viewedProfile ? (
        <PublicProfileView
          profile={viewedProfile}
          relation={viewedProfile.isSelf ? "none" : relationOf(viewedProfile.id)}
          globalPosition={globalPositionOf(viewedProfile.id)}
          onBack={() => setViewingProfileId(null)}
          onOpenPrivacy={() => setShowPrivacyModal(true)}
          onOpenChat={() => handleOpenDirectChat(viewedProfile)}
          onSendRequest={() => handleSendFriendRequest(viewedProfile)}
          onAcceptRequest={() => handleAcceptFriendRequest(viewedProfile)}
          onDeclineRequest={() => handleDeclinePrompt(viewedProfile)}
          onCancelRequest={() => handleCancelPrompt(viewedProfile)}
          onRemoveFriend={() => handleRemoveFriendPrompt(viewedProfile)}
          onBlock={() => handleBlockPrompt(viewedProfile)}
          onReport={() => {
            const p = players.find((x) => x.id === viewedProfile.id);
            if (p) setReportTarget(p);
          }}
        />
      ) : activeTab === "Chat" ? (
        <div className="chat-layout">
          <Panel title="Canais e jogadores" code="// REDE DE COMUNICAÇÃO">
            <div className="chat-channels" role="list" aria-label="Canais de chat disponíveis">
              <button
                type="button"
                role="listitem"
                aria-current={chatChannelId === "geral" ? "true" : undefined}
                className={
                  chatChannelId === "geral" ? "chat-channel-btn active" : "chat-channel-btn"
                }
                onClick={() => setChatChannelId("geral")}
              >
                <div className="min-w-0 text-left">
                  <strong># Canal Geral</strong>
                  <p>Chat aberto em tempo real</p>
                </div>
                <span className="badge">
                  {activePeers.filter((p) => p.presence !== "Offline").length + 1} ONLINE
                </span>
              </button>

              <div className="chat-peers-heading tech">MENSAGENS DIRETAS (AMIGOS)</div>
              {friendsList.length ? (
                [...friendsList]
                  .sort((a, b) => (a.presence !== "Offline" ? -1 : b.presence !== "Offline" ? 1 : 0))
                  .map((peer) => {
                    const dmId = directChannelId(currentUser.id, peer.id);
                    return (
                      <button
                        type="button"
                        role="listitem"
                        key={peer.id}
                        aria-current={chatChannelId === dmId ? "true" : undefined}
                        className={
                          chatChannelId === dmId ? "chat-channel-btn active" : "chat-channel-btn"
                        }
                        onClick={() => setChatChannelId(dmId)}
                      >
                        <PlayerAvatar
                          name={peer.displayName}
                          avatar={peer.avatar}
                          accentHue={peer.accentHue}
                          presence={peer.presence}
                          size="sm"
                        />
                        <div className="min-w-0 grow text-left">
                          <strong>{peer.displayName}</strong>
                          <p className="tech">{peer.username}</p>
                        </div>
                        <RankBadge rank={peer.rank} />
                      </button>
                    );
                  })
              ) : (
                <p className="empty-state">
                  Adicione outros jogadores como amigos para iniciar mensagens diretas privadas.
                </p>
              )}
            </div>

            <div className="privacy-safe-box">
              <span className="tech">// IDENTIDADE ÚNICA</span>
              <p>
                Conectado como <strong>{currentUser.displayName}</strong> (
                <span className="tech">{currentUser.username}</span>). O sistema garante nomes e
                identificadores únicos entre jogadores.
              </p>
              <button
                type="button"
                className="secondary mt-3"
                onClick={() => setShowRenameModal(true)}
              >
                Alterar meu nome
              </button>
            </div>
          </Panel>

          <section className="panel chat-thread" aria-label="Conversa ativa">
            <div className="operation-heading chat-header">
              <div>
                <div className="eyebrow">
                  {activeDmPeer
                    ? `// MENSAGEM DIRETA · ${activeDmPeer.username.toUpperCase()}`
                    : "// CANAL ABERTO · TEMPO REAL"}
                </div>
                <h2>
                  <CIcon name="chat" size={20} />
                  {activeDmPeer ? activeDmPeer.displayName : "# Canal Geral da Comunidade"}
                </h2>
              </div>
              <div className="action-row">
                {activeDmPeer && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setViewingProfileId(activeDmPeer.id)}
                  >
                    <CIcon name="eye" size={16} /> Ver perfil
                  </button>
                )}
                {visibleChannelMessages.length > 0 && (
                  <button
                    type="button"
                    className="secondary danger"
                    onClick={() =>
                      openConfirm({
                        title: "Limpar mensagens do canal",
                        kicker: "// HISTÓRICO DE CHAT",
                        body: "Ocultar as mensagens anteriores deste canal para a sua conta?",
                        confirmLabel: "Limpar canal",
                        danger: true,
                        onConfirm: () => {
                          onClearChatChannel(chatChannelId);
                          setStatusMessage("Histórico do canal ocultado para sua conta.");
                        },
                      })
                    }
                  >
                    Limpar canal
                  </button>
                )}
              </div>
            </div>

            <div className="chat-messages" role="log" aria-live="polite">
              {visibleChannelMessages.length ? (
                visibleChannelMessages.map((msg) => {
                  const isSelf = msg.senderAccountId
                    ? msg.senderAccountId === currentUser.id
                    : msg.senderTabId === selfTabId ||
                      msg.senderUsername.toLowerCase() === currentUser.username.toLowerCase();
                  const peerMatch = activePeers.find(
                    (p) =>
                      p.id === msg.senderAccountId ||
                      p.id === msg.senderTabId ||
                      p.username.toLowerCase() === msg.senderUsername.toLowerCase(),
                  );
                  return (
                    <article key={msg.id} className={`chat-bubble ${isSelf ? "self" : ""}`}>
                      <div className="chat-bubble-meta">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong style={{ color: msg.senderAccent }}>{msg.senderName}</strong>
                          <span className="tech">{msg.senderUsername}</span>
                          <RankBadge rank={msg.senderRank} />
                          <span className="badge">NV {msg.senderLevel}</span>
                        </div>
                        <time>
                          {new Date(msg.sentAt).toLocaleTimeString("pt-BR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                      <p className="chat-bubble-text">{msg.text}</p>
                      {!isSelf && peerMatch && (
                        <div className="chat-bubble-actions">
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => setViewingProfileId(peerMatch.id)}
                          >
                            Ver perfil
                          </button>
                          <button
                            type="button"
                            className="secondary danger"
                            onClick={() => handleBlockPrompt(peerMatch)}
                          >
                            Bloquear
                          </button>
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => setReportTarget(peerMatch)}
                          >
                            Denunciar
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })
              ) : (
                <p className="empty-state">
                  Nenhuma mensagem neste canal ainda. Envie a primeira mensagem abaixo!
                </p>
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleChatSubmit} className="chat-composer">
              <label className="field grow">
                <span className="sr-only">Mensagem</span>
                <input
                  type="text"
                  maxLength={400}
                  value={chatDraft}
                  placeholder={
                    activeDmPeer
                      ? `Enviar mensagem para ${activeDmPeer.displayName}...`
                      : "Digite sua mensagem no Canal Geral..."
                  }
                  onChange={(e) => {
                    setChatDraft(e.target.value);
                    if (chatError) setChatError("");
                  }}
                />
              </label>
              <button type="submit" className="cta">
                <CIcon name="send" size={16} /> Enviar
              </button>
            </form>
            {chatError && (
              <p className="field-error" role="alert">
                {chatError}
              </p>
            )}
          </section>
        </div>
      ) : activeTab === "Jogadores" ? (
        <>
          <Panel title="Diretório de Jogadores" code="// REDE LOCAL E DESCOBERTA">
            <div className="community-filters">
              <label className="field community-search">
                <span>Buscar jogador</span>
                <div className="search-input-wrap">
                  <CIcon name="search" size={16} />
                  <input
                    type="search"
                    value={search}
                    placeholder="Nome, @usuário ou título..."
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setDirPage(1);
                    }}
                  />
                </div>
              </label>

              <label className="field">
                <span>Rank</span>
                <select
                  value={rankFilter}
                  onChange={(e) => {
                    setRankFilter(e.target.value as "Todos" | RankCode);
                    setDirPage(1);
                  }}
                >
                  <option value="Todos">Todos os ranks</option>
                  {(["S", "A", "B", "C", "D", "E"] as const).map((r) => (
                    <option key={r} value={r}>
                      Rank {r}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Faixa de nível</span>
                <select
                  value={levelFilter}
                  onChange={(e) => {
                    setLevelFilter(e.target.value as typeof levelFilter);
                    setDirPage(1);
                  }}
                >
                  <option value="Todos">Todos os níveis (sem limite)</option>
                  <option value="1-5">Nível 1 – 5</option>
                  <option value="6-15">Nível 6 – 15</option>
                  <option value="16+">Nível 16+</option>
                </select>
              </label>

              <label className="field">
                <span>Relação</span>
                <select
                  value={relationFilter}
                  onChange={(e) => {
                    setRelationFilter(e.target.value as typeof relationFilter);
                    setDirPage(1);
                  }}
                >
                  <option value="Todos">Todos</option>
                  <option value="Disponíveis">Disponíveis para adicionar</option>
                  <option value="Amigos">Apenas amigos</option>
                  <option value="Solicitações">Com solicitação pendente</option>
                </select>
              </label>

              <label className="field">
                <span>Ordenar por</span>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as typeof sortBy);
                    setDirPage(1);
                  }}
                >
                  <option value="xp">Maior XP</option>
                  <option value="level">Maior Nível</option>
                  <option value="name">Nome (A–Z)</option>
                </select>
              </label>
            </div>

            <div className="operation-toolbar mt-2">
              <p>
                Mostrando{" "}
                <strong className="tech">
                  {directoryPlayers.length ? (safePage - 1) * PAGE_SIZE + 1 : 0}–
                  {Math.min(safePage * PAGE_SIZE, directoryPlayers.length)}
                </strong>{" "}
                de <strong className="tech">{directoryPlayers.length}</strong> perfis ativos
              </p>
              <div className="action-row">
                {(search ||
                  rankFilter !== "Todos" ||
                  levelFilter !== "Todos" ||
                  relationFilter !== "Todos") && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setSearch("");
                      setRankFilter("Todos");
                      setLevelFilter("Todos");
                      setRelationFilter("Todos");
                      setDirPage(1);
                    }}
                  >
                    Limpar filtros
                  </button>
                )}
                <button
                  type="button"
                  className="secondary"
                  disabled={loading}
                  onClick={() =>
                    triggerRefresh(
                      hasOtherActivePeers
                        ? "Diretório sincronizado com as abas ativas."
                        : "Modo local ativo — nenhum outro jogador ativo no navegador.",
                    )
                  }
                >
                  <CIcon name="refresh" size={16} /> {loading ? "Verificando..." : "Atualizar"}
                </button>
              </div>
            </div>
          </Panel>

          {loading ? (
            <SkeletonCards count={3} />
          ) : paginatedPlayers.length ? (
            <>
              <div className="community-grid">
                {paginatedPlayers.map((player) => (
                  <article
                    key={player.id}
                    className={`panel record player-card ${player.isSelf ? "is-self" : ""}`}
                  >
                    <div className="record-top">
                      <span className="badge">
                        <span
                          className={`presence-inline ${player.presence === "Online" ? "online" : player.presence === "Em foco" ? "focus" : "offline"}`}
                        />
                        {player.presence.toUpperCase()}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {player.isSelf && (
                          <span className="badge self-badge">SEU PERFIL LOCAL</span>
                        )}
                        <RankBadge rank={player.rank} />
                      </div>
                    </div>

                    <div className="player-card-head">
                      <PlayerAvatar
                        name={player.displayName}
                        avatar={player.avatar}
                        accentHue={player.accentHue}
                        presence={player.presence}
                      />
                      <div className="min-w-0 grow">
                        <h2>{player.displayName}</h2>
                        <p className="tech username-line">{player.username}</p>
                        {player.privacy.showTitles && (
                          <p className="player-title-line">Título: {player.equippedTitle}</p>
                        )}
                      </div>
                    </div>

                    <div className="player-metrics-strip">
                      <div>
                        <small>NÍVEL</small>
                        <strong className="tech">
                          {player.privacy.showXpProgress ? `Nível ${player.level}` : "Oculto"}
                        </strong>
                      </div>
                      <div>
                        <small>EXPERIÊNCIA</small>
                        <strong className="tech">
                          {player.privacy.showXpProgress
                            ? `${formatNumber(player.totalXp)} XP`
                            : "Privado"}
                        </strong>
                      </div>
                    </div>

                    <div className="action-row">
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setViewingProfileId(player.id)}
                      >
                        <CIcon name="eye" size={16} /> Ver perfil
                      </button>
                      {renderRelationButtons(player, true)}
                    </div>
                  </article>
                ))}
              </div>

              {totalPages > 1 && (
                <nav className="pagination panel" aria-label="Paginação de jogadores">
                  <button
                    type="button"
                    className="secondary"
                    disabled={safePage <= 1}
                    onClick={() => setDirPage((p) => Math.max(1, p - 1))}
                  >
                    ← Anterior
                  </button>
                  <div className="pagination-pages">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        className={pageNum === safePage ? "cta" : "secondary"}
                        aria-current={pageNum === safePage ? "page" : undefined}
                        onClick={() => setDirPage(pageNum)}
                      >
                        {pageNum}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="secondary"
                    disabled={safePage >= totalPages}
                    onClick={() => setDirPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Próxima →
                  </button>
                </nav>
              )}
            </>
          ) : (
            <div className="panel operation-panel">
              <p className="empty-state">
                {privacy.hideFromDirectory &&
                !search &&
                rankFilter === "Todos" &&
                levelFilter === "Todos"
                  ? "Seu perfil está oculto do diretório pelos controles de privacidade e não há outro jogador ativo no momento."
                  : "Nenhum jogador encontrado para os filtros aplicados."}
              </p>
              <div className="action-row">
                {(search ||
                  rankFilter !== "Todos" ||
                  levelFilter !== "Todos" ||
                  relationFilter !== "Todos") && (
                  <button
                    type="button"
                    className="cta"
                    onClick={() => {
                      setSearch("");
                      setRankFilter("Todos");
                      setLevelFilter("Todos");
                      setRelationFilter("Todos");
                      setDirPage(1);
                    }}
                  >
                    Limpar filtros
                  </button>
                )}
                {privacy.hideFromDirectory && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setShowPrivacyModal(true)}
                  >
                    Ajustar privacidade
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      ) : activeTab === "Ranking Global" ? (
        <>
          <div className="operation-toolbar">
            <Switcher
              label="Tipo de ranking"
              items={["Global", "Amigos", "Semanal", "Mensal"]}
              value={rankingScope}
              onChange={(next) => {
                setRankingScope(next as RankingScope);
                triggerRefresh();
              }}
            />
            <div className="action-row">
              <span className="badge">PROGRESSÃO INFINITA · SEM LIMITE DE NÍVEL</span>
              <button
                type="button"
                className="secondary"
                disabled={loading}
                onClick={() => triggerRefresh("Classificação atualizada.")}
              >
                <CIcon name="refresh" size={16} /> {loading ? "Atualizando..." : "Atualizar"}
              </button>
            </div>
          </div>

          {privacy.hideFromPublicRankings && rankingScope !== "Amigos" ? (
            <div className="panel operation-panel highlight-self">
              <div className="record-top">
                <div className="eyebrow">// VISIBILIDADE RESTRITA</div>
                <span className="badge">PERFIL OCULTO</span>
              </div>
              <p>
                Seu perfil está oculto dos rankings públicos (Global, Semanal e Mensal) pelos seus
                controles de privacidade.
              </p>
              <div className="action-row">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setShowPrivacyModal(true)}
                >
                  <CIcon name="shield" size={16} /> Gerenciar privacidade
                </button>
              </div>
            </div>
          ) : (
            <section className="panel operation-panel highlight-self">
              <div className="record-top">
                <div className="eyebrow">
                  // SUA POSIÇÃO NO RANKING ({rankingScope.toUpperCase()})
                </div>
                <span className="badge self-badge">
                  {currentUserRankingPos > 0 ? `#${currentUserRankingPos} LUGAR` : "OCULTO"}
                </span>
              </div>
              <div className="ranking-self-summary">
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar
                    name={currentUser.displayName}
                    avatar={currentUser.avatar}
                    accentHue={currentUser.accentHue}
                    presence="Online"
                  />
                  <div className="min-w-0">
                    <strong>{currentUser.displayName}</strong>
                    <p className="tech">{currentUser.username}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <RankBadge rank={currentUser.rank} />
                  <span className="badge">NÍVEL {currentUser.level}</span>
                  <strong className="tech ranking-xp">
                    {formatNumber(
                      rankingScope === "Semanal"
                        ? currentUser.weeklyXp
                        : rankingScope === "Mensal"
                          ? currentUser.monthlyXp
                          : currentUser.totalXp,
                    )}{" "}
                    XP
                  </strong>
                </div>
              </div>
            </section>
          )}

          {loading ? (
            <SkeletonCards count={2} />
          ) : leaderboardEntries.length ? (
            <Panel
              title={`Classificação ${rankingScope}`}
              code={`// ${leaderboardEntries.length} ${leaderboardEntries.length === 1 ? "JOGADOR ATIVO" : "JOGADORES ATIVOS"}`}
            >
              <div className="ranking-list" role="list" aria-label={`Ranking ${rankingScope}`}>
                {leaderboardEntries.map((entry, index) => {
                  const pos = index + 1;
                  const xpValue =
                    rankingScope === "Semanal"
                      ? entry.weeklyXp
                      : rankingScope === "Mensal"
                        ? entry.monthlyXp
                        : entry.totalXp;
                  return (
                    <div
                      key={entry.id}
                      role="listitem"
                      className={`quest ranking-row ${entry.isSelf ? "is-self" : ""}`}
                    >
                      <span className={`ranking-pos ${pos <= 3 ? `top-${pos}` : ""}`}>#{pos}</span>
                      <PlayerAvatar
                        name={entry.displayName}
                        avatar={entry.avatar}
                        accentHue={entry.accentHue}
                        presence={entry.presence}
                        size="sm"
                      />
                      <div className="grow min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong>{entry.displayName}</strong>
                          <span className="tech">{entry.username}</span>
                          {entry.isSelf && <span className="badge self-badge">VOCÊ</span>}
                        </div>
                        {rankingScope !== "Global" && rankingScope !== "Amigos" && (
                          <p>XP total acumulado: {formatNumber(entry.totalXp)} XP</p>
                        )}
                      </div>
                      <div className="ranking-meta">
                        <RankBadge rank={entry.rank} />
                        <span className="badge">NÍVEL {entry.level}</span>
                        <strong className="tech ranking-xp">{formatNumber(xpValue)} XP</strong>
                      </div>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setViewingProfileId(entry.id)}
                      >
                        Perfil
                      </button>
                    </div>
                  );
                })}
              </div>
              {!hasOtherActivePeers && (
                <p className="empty-state mt-3">
                  Jogadores de outros dispositivos requerem conexão com servidor externo. Jogadores
                  abertos em outras abas deste navegador aparecem automaticamente aqui.
                </p>
              )}
            </Panel>
          ) : (
            <div className="panel operation-panel">
              <p className="empty-state">
                Nenhum registro visível neste ranking porque seu perfil está oculto nos rankings
                públicos.
              </p>
            </div>
          )}
        </>
      ) : (
        /* AMIZADES */
        <>
          <div className="operation-toolbar">
            <div className="switcher" role="group" aria-label="Gerenciar amizades">
              {(["Meus Amigos", "Solicitações Recebidas", "Solicitações Enviadas"] as const).map(
                (tab) => {
                  const count =
                    tab === "Meus Amigos"
                      ? friendsList.length
                      : tab === "Solicitações Recebidas"
                        ? incomingList.length
                        : outgoingList.length;
                  return (
                    <button
                      key={tab}
                      type="button"
                      aria-pressed={!showBlockedList && friendshipTab === tab}
                      onClick={() => {
                        setShowBlockedList(false);
                        setFriendshipTab(tab);
                      }}
                    >
                      {tab}{" "}
                      <span
                        className={
                          tab === "Solicitações Recebidas" && count > 0
                            ? "nav-badge inline-badge"
                            : "tech"
                        }
                      >
                        ({count})
                      </span>
                    </button>
                  );
                },
              )}
            </div>

            {blockedList.length > 0 && (
              <button
                type="button"
                className="secondary"
                aria-pressed={showBlockedList}
                onClick={() => setShowBlockedList((v) => !v)}
              >
                <CIcon name="ban" size={16} /> Bloqueados ({blockedList.length})
              </button>
            )}
          </div>

          {showBlockedList ? (
            <Panel title="Jogadores bloqueados" code="// LISTA DE BLOQUEIO">
              {blockedList.length ? (
                <div className="grid gap-3">
                  {blockedList.map((player) => (
                    <div key={player.id} className="quest friendship-row">
                      <PlayerAvatar
                        name={player.displayName}
                        avatar={player.avatar}
                        accentHue={player.accentHue}
                        size="sm"
                      />
                      <div className="grow min-w-0">
                        <strong>{player.displayName}</strong>
                        <p className="tech">
                          {player.username} · Rank {player.rank} · Nível {player.level}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => handleUnblockPrompt(player)}
                      >
                        Desbloquear
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty-state">Nenhum jogador bloqueado no momento.</p>
              )}
            </Panel>
          ) : friendshipTab === "Meus Amigos" ? (
            friendsList.length ? (
              <div className="community-grid">
                {friendsList.map((player) => (
                  <article key={player.id} className="panel record player-card">
                    <div className="record-top">
                      <span className="badge friend-badge">
                        <CIcon name="userCheck" size={14} /> AMIGO CONECTADO
                      </span>
                      <RankBadge rank={player.rank} />
                    </div>
                    <div className="player-card-head">
                      <PlayerAvatar
                        name={player.displayName}
                        avatar={player.avatar}
                        accentHue={player.accentHue}
                        presence={player.presence}
                      />
                      <div className="min-w-0 grow">
                        <h2>{player.displayName}</h2>
                        <p className="tech username-line">{player.username}</p>
                        <p>{player.presence}</p>
                      </div>
                    </div>
                    <div className="action-row">
                      <button
                        type="button"
                        className="cta"
                        onClick={() => handleOpenDirectChat(player)}
                      >
                        <CIcon name="chat" size={16} /> Chat
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setViewingProfileId(player.id)}
                      >
                        Ver perfil
                      </button>
                      <button
                        type="button"
                        className="secondary danger"
                        onClick={() => handleRemoveFriendPrompt(player)}
                      >
                        Remover
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => handleBlockPrompt(player)}
                      >
                        Bloquear
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setReportTarget(player)}
                      >
                        Denunciar
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="panel operation-panel">
                <p className="empty-state">
                  {hasOtherActivePeers
                    ? "Você ainda não adicionou nenhum dos jogadores ativos."
                    : "Nenhum amigo conectado ainda. Conexões com usuários de outros dispositivos dependem de servidor externo; você também pode conectar outra aba aberta neste navegador."}
                </p>
              </div>
            )
          ) : friendshipTab === "Solicitações Recebidas" ? (
            incomingList.length ? (
              <div className="operation-grid">
                {incomingList.map(({ req, player }) => (
                  <article key={player.id} className="panel record player-card">
                    <div className="record-top">
                      <span className="badge">RECEBIDA EM {formatDate(req.createdAt)}</span>
                      <RankBadge rank={player.rank} />
                    </div>
                    <div className="player-card-head">
                      <PlayerAvatar
                        name={player.displayName}
                        avatar={player.avatar}
                        accentHue={player.accentHue}
                        presence={player.presence}
                      />
                      <div className="min-w-0 grow">
                        <h2>{player.displayName}</h2>
                        <p className="tech username-line">
                          {player.username} · Nível {player.level}
                        </p>
                        {req.message && <p className="mt-1">“{req.message}”</p>}
                      </div>
                    </div>
                    <div className="action-row">
                      <button
                        type="button"
                        className="cta"
                        onClick={() => handleAcceptFriendRequest(player)}
                      >
                        Aceitar
                      </button>
                      <button
                        type="button"
                        className="secondary danger"
                        onClick={() => handleDeclinePrompt(player)}
                      >
                        Recusar
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setViewingProfileId(player.id)}
                      >
                        Ver perfil
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="panel operation-panel">
                <p className="empty-state">Nenhuma solicitação de amizade recebida no momento.</p>
              </div>
            )
          ) : outgoingList.length ? (
            <div className="operation-grid">
              {outgoingList.map(({ req, player }) => (
                <article key={player.id} className="panel record player-card">
                  <div className="record-top">
                    <span className="badge">ENVIADA EM {formatDate(req.createdAt)}</span>
                    <RankBadge rank={player.rank} />
                  </div>
                  <div className="player-card-head">
                    <PlayerAvatar
                      name={player.displayName}
                      avatar={player.avatar}
                      accentHue={player.accentHue}
                      presence={player.presence}
                    />
                    <div className="min-w-0 grow">
                      <h2>{player.displayName}</h2>
                      <p className="tech username-line">
                        {player.username} · Nível {player.level}
                      </p>
                      <p>Aguardando resposta do jogador.</p>
                    </div>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className="secondary danger"
                      onClick={() => handleCancelPrompt(player)}
                    >
                      Cancelar solicitação
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setViewingProfileId(player.id)}
                    >
                      Ver perfil
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="panel operation-panel">
              <p className="empty-state">Nenhuma solicitação enviada em aberto.</p>
            </div>
          )}

          {reports.length > 0 && (
            <Panel title="Denúncias registradas nesta sessão" code="// PROTOCOLO DE MODERAÇÃO">
              <div className="grid gap-2">
                {reports.map((rep) => {
                  const p = players.find((x) => x.id === rep.playerId);
                  return (
                    <div key={rep.id} className="quest">
                      <div className="grow min-w-0">
                        <strong>
                          {p ? `${p.displayName} (${p.username})` : rep.playerId} · {rep.reason}
                        </strong>
                        {rep.details && <p>{rep.details}</p>}
                      </div>
                      <span className="badge">REGISTRADA</span>
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}
        </>
      )}

      {showPrivacyModal && (
        <PrivacyModal
          privacy={privacy}
          onSave={(next) => {
            onUpdatePrivacy(next);
            setShowPrivacyModal(false);
            setStatusMessage("Controles de privacidade atualizados e salvos localmente.");
            notify("Preferências de privacidade atualizadas.", "Comunidade");
          }}
          onClose={() => setShowPrivacyModal(false)}
        />
      )}

      {showRenameModal && (
        <RenameIdentityModal
          currentName={currentUser.displayName}
          currentUsername={currentUser.username}
          validateIdentity={onValidateIdentity}
          onSave={async (cleanName, cleanUsername) => {
            await onRenameSelf(cleanName, cleanUsername);
            setShowRenameModal(false);
            setStatusMessage(`Identidade atualizada para ${cleanName} (${cleanUsername}).`);
          }}
          onClose={() => setShowRenameModal(false)}
        />
      )}

      {confirmModal && (
        <SystemWindow
          title={confirmModal.title}
          kicker={confirmModal.kicker}
          close={() => setConfirmModal(null)}
        >
          <p>{confirmModal.body}</p>
          <div className="action-row">
            <button
              type="button"
              autoFocus
              className="secondary"
              onClick={() => setConfirmModal(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className={confirmModal.danger ? "secondary danger" : "cta"}
              onClick={() => {
                confirmModal.onConfirm();
                setConfirmModal(null);
              }}
            >
              {confirmModal.confirmLabel}
            </button>
          </div>
        </SystemWindow>
      )}

      {reportTarget && (
        <ReportModal
          player={reportTarget}
          onSubmit={(reason, details) => {
            onReportPlayer(reportTarget.id, reason, details);
            setStatusMessage(
              `Denúncia referente a ${reportTarget.displayName} enviada para moderação.`,
            );
            setReportTarget(null);
          }}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
}

function RenameIdentityModal({
  currentName,
  currentUsername,
  validateIdentity,
  onSave,
  onClose,
}: {
  currentName: string;
  currentUsername: string;
  validateIdentity: (
    name: string,
    username: string,
  ) => Promise<
    { ok: true; cleanName: string; cleanUsername: string } | { ok: false; error: string }
  >;
  onSave: (cleanName: string, cleanUsername: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(currentName);
  const [username, setUsername] = useState(currentUsername);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const check = await validateIdentity(name, username);
      if (!check.ok) {
        setError(check.error);
        return;
      }
      await onSave(check.cleanName, check.cleanUsername);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível atualizar o nome.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SystemWindow title="Alterar nome do jogador" kicker="// IDENTIDADE ÚNICA" close={onClose}>
      <form onSubmit={submit} className="operation-form">
        <p>Não é permitido utilizar o mesmo nome ou @usuário de outro jogador ativo.</p>
        <label className="field">
          <span>Nome de exibição (único)</span>
          <input
            required
            autoFocus
            maxLength={42}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError("");
            }}
          />
        </label>
        <label className="field">
          <span>Identificador (@usuário)</span>
          <input
            required
            maxLength={25}
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (error) setError("");
            }}
          />
        </label>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="action-row">
          <button type="button" className="secondary" disabled={saving} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="cta" disabled={saving}>
            {saving ? "Salvando..." : "Salvar nome"}
          </button>
        </div>
      </form>
    </SystemWindow>
  );
}

function PublicProfileView({
  profile,
  relation,
  globalPosition,
  onBack,
  onOpenPrivacy,
  onOpenChat,
  onSendRequest,
  onAcceptRequest,
  onDeclineRequest,
  onCancelRequest,
  onRemoveFriend,
  onBlock,
  onReport,
}: {
  profile: PublicProfileData;
  relation: FriendshipRelation;
  globalPosition: number | null;
  onBack: () => void;
  onOpenPrivacy: () => void;
  onOpenChat: () => void;
  onSendRequest: () => void;
  onAcceptRequest: () => void;
  onDeclineRequest: () => void;
  onCancelRequest: () => void;
  onRemoveFriend: () => void;
  onBlock: () => void;
  onReport: () => void;
}) {
  const xpInLevel = xpProgressInLevel(profile.totalXp);

  return (
    <div className="grid gap-4">
      <div className="operation-toolbar">
        <button type="button" className="secondary" onClick={onBack}>
          <CIcon name="back" size={16} /> Voltar à comunidade
        </button>
        <div className="action-row">
          {profile.isSelf && <span className="badge self-badge">PRÉVIA DO SEU PERFIL PÚBLICO</span>}
          <span className="badge">
            <CIcon name="shield" size={14} /> PERFIL PÚBLICO SEGURO
          </span>
        </div>
      </div>

      <section className="hero player-panel public-hero">
        <div className="hero-copy">
          <div className="eyebrow">
            // FICHA PÚBLICA DO JOGADOR {globalPosition ? `· RANKING #${globalPosition}` : ""}
          </div>
          <div className="public-hero-main">
            <div className="flex items-center gap-4 min-w-0">
              <PlayerAvatar
                name={profile.displayName}
                avatar={profile.avatar}
                accentHue={profile.accentHue}
                presence={profile.presence}
                size="lg"
              />
              <div className="min-w-0">
                <h2>{profile.displayName}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="tech">{profile.username}</span>
                  <RankBadge rank={profile.rank} />
                  {profile.privacy.showXpProgress && (
                    <span className="badge">NÍVEL {profile.level}</span>
                  )}
                  <span className="badge">{profile.presence.toUpperCase()}</span>
                </div>
                {profile.privacy.showTitles ? (
                  <p className="player-title">
                    Título equipado: <strong className="tech">{profile.equippedTitle}</strong>
                  </p>
                ) : (
                  <p className="player-title">Título oculto pelas preferências de privacidade.</p>
                )}
              </div>
            </div>

            <div className="action-row">
              {profile.isSelf ? (
                <button type="button" className="cta" onClick={onOpenPrivacy}>
                  <CIcon name="shield" size={16} /> Ajustar privacidade
                </button>
              ) : (
                <>
                  <button type="button" className="secondary" onClick={onOpenChat}>
                    <CIcon name="chat" size={16} /> Enviar mensagem
                  </button>
                  {relation === "friend" ? (
                    <>
                      <span className="badge friend-badge">
                        <CIcon name="userCheck" size={14} /> AMIGOS
                      </span>
                      <button type="button" className="secondary danger" onClick={onRemoveFriend}>
                        Remover amizade
                      </button>
                    </>
                  ) : relation === "incoming" ? (
                    <>
                      <button type="button" className="cta" onClick={onAcceptRequest}>
                        Aceitar solicitação
                      </button>
                      <button type="button" className="secondary danger" onClick={onDeclineRequest}>
                        Recusar
                      </button>
                    </>
                  ) : relation === "outgoing" ? (
                    <>
                      <span className="badge">SOLICITAÇÃO ENVIADA</span>
                      <button type="button" className="secondary danger" onClick={onCancelRequest}>
                        Cancelar solicitação
                      </button>
                    </>
                  ) : profile.privacy.allowFriendRequests ? (
                    <button type="button" className="cta" onClick={onSendRequest}>
                      <CIcon name="userPlus" size={16} /> Adicionar amigo
                    </button>
                  ) : (
                    <span className="badge">Não aceita novas solicitações</span>
                  )}
                </>
              )}
            </div>
          </div>

          {profile.privacy.showXpProgress ? (
            <div className="player-xp">
              <div className="mb-2 flex flex-wrap justify-between gap-2">
                <strong>Progresso do nível {profile.level}</strong>
                <span className="tech">
                  {formatNumber(xpInLevel)} / {formatNumber(XP_PER_LEVEL)} XP · Total:{" "}
                  {formatNumber(profile.totalXp)} XP
                </span>
              </div>
              <progress
                aria-label={`Progresso de XP de ${profile.displayName}`}
                value={xpInLevel}
                max={XP_PER_LEVEL}
              />
            </div>
          ) : (
            <p className="empty-state mt-4">
              O progresso de nível e XP deste perfil está oculto por privacidade.
            </p>
          )}
        </div>
      </section>

      {profile.privacy.showStats ? (
        <div className="stat-grid">
          <article className="panel stat">
            <span className="tile">
              <CIcon name="target" size={20} />
            </span>
            <div>
              <p>Missões concluídas</p>
              <strong>{formatNumber(profile.stats.missionsCompleted)}</strong>
            </div>
          </article>
          <article className="panel stat">
            <span className="tile">
              <CIcon name="clock" size={20} />
            </span>
            <div>
              <p>Tempo total de foco</p>
              <strong>{formatDuration(profile.stats.focusMinutes)}</strong>
            </div>
          </article>
          <article className="panel stat">
            <span className="tile">
              <CIcon name="fire" size={20} />
            </span>
            <div>
              <p>Maior sequência</p>
              <strong>{profile.stats.longestStreak} dias</strong>
            </div>
          </article>
          <article className="panel stat">
            <span className="tile">
              <CIcon name="award" size={20} />
            </span>
            <div>
              <p>Dias ativos · Desde</p>
              <strong>
                {profile.stats.activeDays} ({formatDate(profile.stats.memberSince)})
              </strong>
            </div>
          </article>
        </div>
      ) : (
        <div className="panel operation-panel">
          <p className="empty-state">
            Estatísticas públicas ocultadas pelas configurações de privacidade deste jogador.
          </p>
        </div>
      )}

      <div className="detail-grid">
        <Panel title="Conquistas públicas" code="// MARCOS DESBLOQUEADOS">
          {!profile.privacy.showAchievements ? (
            <p className="empty-state">
              As conquistas deste perfil estão ocultas por configuração de privacidade.
            </p>
          ) : profile.achievements.length ? (
            <div className="grid gap-3">
              {profile.achievements.map((a) => (
                <div key={a.id} className="quest">
                  <span className="achievement-emblem" aria-hidden="true">
                    ✦
                  </span>
                  <div className="grow min-w-0">
                    <strong>{a.name}</strong>
                    <p>{a.description}</p>
                  </div>
                  <span className="badge">{formatDate(a.unlockedAt)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty-state">Nenhuma conquista pública resgatada até o momento.</p>
          )}
        </Panel>

        <Panel title="Títulos e proteção" code="// IDENTIDADE E SEGURANÇA">
          {profile.privacy.showTitles ? (
            profile.titles.length ? (
              <div className="flex flex-wrap gap-2">
                {profile.titles.map((t) => (
                  <span
                    key={t}
                    className={`badge ${t === profile.equippedTitle ? "self-badge" : ""}`}
                  >
                    {t === profile.equippedTitle ? `★ ${t} (Equipado)` : t}
                  </span>
                ))}
              </div>
            ) : (
              <p className="empty-state">Nenhum título desbloqueado exibido.</p>
            )
          ) : (
            <p className="empty-state">Os títulos deste perfil estão ocultos por privacidade.</p>
          )}

          <div className="privacy-safe-box">
            <span className="tech">// PROTEÇÃO DE PRIVACIDADE ATIVA</span>
            <p>
              Missões privadas, hábitos, objetivos pessoais e configurações locais nunca são
              expostos em perfis públicos.
            </p>
          </div>

          {!profile.isSelf && (
            <div className="action-row">
              <button type="button" className="secondary danger" onClick={onBlock}>
                <CIcon name="ban" size={16} /> Bloquear jogador
              </button>
              <button type="button" className="secondary" onClick={onReport}>
                <CIcon name="flag" size={16} /> Denunciar perfil
              </button>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function PrivacyModal({
  privacy,
  onSave,
  onClose,
}: {
  privacy: PrivacySettings;
  onSave: (next: PrivacySettings) => void;
  onClose: () => void;
}) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    onSave({
      hideFromPublicRankings: f.has("hideFromPublicRankings"),
      hideFromDirectory: f.has("hideFromDirectory"),
      showXpProgress: f.has("showXpProgress"),
      showAchievements: f.has("showAchievements"),
      showTitles: f.has("showTitles"),
      showStats: f.has("showStats"),
      allowFriendRequests: f.has("allowFriendRequests"),
    });
  }

  return (
    <SystemWindow title="Controles de privacidade" kicker="// VISIBILIDADE NA REDE" close={onClose}>
      <form onSubmit={submit} className="operation-form">
        <p>
          Defina como seu perfil aparece na comunidade. Seus hábitos, missões, objetivos e ajustes
          pessoais permanecem sempre privados.
        </p>
        <div className="grid gap-1">
          <label className="check-label">
            <input
              type="checkbox"
              name="hideFromPublicRankings"
              defaultChecked={privacy.hideFromPublicRankings}
            />
            Ocultar meu perfil dos rankings públicos (Global, Semanal e Mensal)
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              name="hideFromDirectory"
              defaultChecked={privacy.hideFromDirectory}
            />
            Ocultar meu perfil do diretório de jogadores
          </label>
          <label className="check-label">
            <input type="checkbox" name="showXpProgress" defaultChecked={privacy.showXpProgress} />
            Exibir nível e barra de progresso de XP
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              name="showAchievements"
              defaultChecked={privacy.showAchievements}
            />
            Exibir conquistas desbloqueadas
          </label>
          <label className="check-label">
            <input type="checkbox" name="showTitles" defaultChecked={privacy.showTitles} />
            Exibir título equipado e lista de títulos
          </label>
          <label className="check-label">
            <input type="checkbox" name="showStats" defaultChecked={privacy.showStats} />
            Exibir estatísticas públicas selecionadas
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              name="allowFriendRequests"
              defaultChecked={privacy.allowFriendRequests}
            />
            Permitir novas solicitações de amizade
          </label>
        </div>
        <div className="action-row">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="cta">
            Salvar privacidade
          </button>
        </div>
      </form>
    </SystemWindow>
  );
}

function ReportModal({
  player,
  onSubmit,
  onClose,
}: {
  player: CommunityPlayer;
  onSubmit: (reason: string, details: string) => void;
  onClose: () => void;
}) {
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const reason = String(f.get("reason") ?? reportReasons[0]);
    const details = String(f.get("details") ?? "").trim();
    onSubmit(reason, details);
  }
  return (
    <SystemWindow title={`Denunciar ${player.displayName}`} kicker="// MODERAÇÃO" close={onClose}>
      <form onSubmit={handleSubmit} className="operation-form">
        <p>
          Jogador selecionado: <strong className="tech">{player.username}</strong>. Selecione o
          motivo da denúncia:
        </p>
        <label className="field">
          <span>Motivo</span>
          <select name="reason" defaultValue={reportReasons[0]}>
            {reportReasons.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Detalhes adicionais (opcional)</span>
          <textarea
            name="details"
            rows={3}
            maxLength={300}
            placeholder="Descreva brevemente o ocorrido..."
          />
        </label>
        <div className="action-row">
          <button type="button" className="secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="cta">
            Enviar denúncia
          </button>
        </div>
      </form>
    </SystemWindow>
  );
}
