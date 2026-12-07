import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Switcher, uid } from "./OperationPages";

export const groups = [
  "Missões",
  "Conquistas",
  "Lembretes",
  "Progressão",
  "Comunidade",
  "Sistema",
] as const;
export type Group = (typeof groups)[number];
export type SystemNotice = {
  id: string;
  title: string;
  detail?: string;
  group: Group;
  time: number;
  read: boolean;
  xp?: number;
  points?: number;
};
export type Milestone = { kind: "level" | "rank"; from: string; to: string; reward: number };
export const makeNotice = (
  title: string,
  group: Group = "Sistema",
  extra: Partial<SystemNotice> = {},
): SystemNotice => ({ id: uid(), title, group, time: Date.now(), read: false, ...extra });

export function SystemWindow({
  title,
  kicker,
  children,
  close,
  kind = "",
}: {
  title: string;
  kicker: string;
  children: ReactNode;
  close: () => void;
  kind?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`system-window panel ${kind}`}
      aria-labelledby={id}
      onClose={() => {
        if (!ref.current?.open) close();
      }}
    >
      <div className="window-kicker eyebrow">{kicker}</div>
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}
export function Emblem({ rank = false }: { rank?: boolean }) {
  return (
    <svg
      className="system-emblem"
      viewBox="0 0 100 100"
      width="100"
      height="100"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
    >
      <circle cx="50" cy="50" r="45" strokeDasharray="2 5" />
      <path
        d={
          rank
            ? "m50 7 35 22v42L50 93 15 71V29z M27 38l23 22 23-22M27 52l23 22 23-22M50 23l8 9-8 9-8-9z"
            : "M50 14 85 75 50 63 15 75z M34 65l16-30 16 30 M50 75v11"
        }
        strokeWidth="2"
      />
    </svg>
  );
}
export function Awakening({ close, playerName }: { close: () => void; playerName?: string }) {
  const [step, setStep] = useState(1);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      const done = window.setTimeout(() => closeRef.current(), 450);
      return () => window.clearTimeout(done);
    }
    const t1 = window.setTimeout(() => setStep(2), 550);
    const t2 = window.setTimeout(() => setStep(3), 1200);
    const done = window.setTimeout(() => closeRef.current(), 2250);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(done);
    };
  }, []);
  const progress = step === 1 ? 34 : step === 2 ? 72 : 100;
  const statusText =
    step === 1
      ? "Validando sessão e perfil do jogador..."
      : step === 2
        ? "Sincronizando missões, hábitos e canal da comunidade..."
        : "Terminal pronto. Redirecionando para o painel...";
  return (
    <SystemWindow
      title={playerName ? `Bem-vindo, ${playerName}.` : "Bem-vindo ao ASCEND."}
      kicker="[ SYSTEM INITIALIZATION ]"
      kind="cinematic awakening"
      close={close}
    >
      <div className="particle-field" aria-hidden="true">
        <svg viewBox="0 0 720 420" preserveAspectRatio="xMidYMid slice">
          {Array.from({ length: 38 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 137 + 24) % 720}
              cy={(i * 71 + 32) % 420}
              r={i % 5 === 0 ? 2 : 1}
            />
          ))}
        </svg>
      </div>
      <div className="awakening-signal tech">
        <span className="signal" /> AUTENTICAÇÃO CONFIRMADA · ACESSO LIBERADO
      </div>
      <Emblem />
      <p>Sua jornada de evolução continua agora.</p>
      <div className="awakening-init" aria-live="polite">
        <span className="tech">{statusText}</span>
        <progress value={progress} max={100} aria-label="Progresso de inicialização do sistema" />
      </div>
      <div className="cinema-actions">
        <button type="button" className="secondary" autoFocus onClick={close}>
          Pular animação
        </button>
        <button type="button" className="cta" onClick={close}>
          Ir para o painel
        </button>
      </div>
    </SystemWindow>
  );
}
export function ProgressWindow({
  event,
  close,
  next,
}: {
  event: Milestone;
  close: () => void;
  next: boolean;
}) {
  const rank = event.kind === "rank";
  return (
    <SystemWindow
      title={rank ? "Classificação elevada" : "Você subiu de nível"}
      kicker={rank ? "[ PROMOÇÃO DE RANK ]" : "[ EVOLUÇÃO CONFIRMADA ]"}
      kind="cinematic"
      close={close}
    >
      <Emblem rank={rank} />
      <div className="milestone" aria-label={`Anterior: ${event.from}. Atual: ${event.to}.`}>
        <span>{event.from}</span>
        <span aria-hidden="true">→</span>
        <strong>{event.to}</strong>
      </div>
      <p>
        {rank
          ? "Novo emblema de classificação desbloqueado."
          : `Recompensa: +${event.reward} pontos de atributo.`}
      </p>
      <div className="cinema-actions">
        <button type="button" autoFocus className="cta" onClick={close}>
          {next ? "Próxima evolução" : "Continuar"}
        </button>
      </div>
    </SystemWindow>
  );
}
export function NotificationCenter({
  items,
  mark,
  markAll,
  close,
}: {
  items: SystemNotice[];
  mark: (id: string) => void;
  markAll: () => void;
  close: () => void;
}) {
  const [group, setGroup] = useState("Todas");
  const shown = items.filter((n) => group === "Todas" || n.group === group),
    unread = items.filter((x) => !x.read).length;
  return (
    <SystemWindow
      title="Central de notificações"
      kicker="// TRANSMISSÕES DO SISTEMA"
      kind="notification-window"
      close={close}
    >
      <div className="operation-toolbar">
        <span className="badge">{unread} NÃO LIDAS</span>
        <button type="button" className="secondary" disabled={!unread} onClick={markAll}>
          Marcar todas como lidas
        </button>
      </div>
      <Switcher
        label="Filtrar notificações"
        items={["Todas", ...groups]}
        value={group}
        onChange={setGroup}
      />
      <ul className="notice-list">
        {shown.map((n) => (
          <li className={`quest notice-record ${n.read ? "" : "unread"}`} key={n.id}>
            <div className="grow min-w-0">
              <div className="tech">
                {n.group} ·{" "}
                {new Date(n.time).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
              <strong>{n.title}</strong>
              {n.detail && <p>{n.detail}</p>}
            </div>
            {!n.read && (
              <button
                type="button"
                className="secondary"
                onClick={() => mark(n.id)}
                aria-label={`Marcar como lida: ${n.title}`}
              >
                Marcar lida
              </button>
            )}
          </li>
        ))}
      </ul>
      {!shown.length && <p className="empty-state">Nenhuma notificação nesta categoria.</p>}
      <div className="action-row">
        <button type="button" autoFocus className="cta" onClick={close}>
          Fechar central
        </button>
      </div>
    </SystemWindow>
  );
}

export function useAnimatedNumber(value: number, enabled: boolean) {
  const [display, setDisplay] = useState(value),
    current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (
      !enabled ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      from === value
    ) {
      current.current = value;
      setDisplay(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const animate = (now: number) => {
      const t = Math.min(1, (now - start) / 500);
      current.current = Math.round(from + (value - from) * (1 - (1 - t) ** 3));
      setDisplay(current.current);
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [value, enabled]);
  return display;
}
