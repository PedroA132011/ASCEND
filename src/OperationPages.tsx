import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  allDays,
  categories,
  dayKey,
  days,
  displayDay,
  habitRate,
  habitStreak,
  isDone,
  shift,
  shortDay,
  type Goal,
  type Habit,
  type Mission,
  type Reward,
} from "./operations";

export const uid = () => crypto.randomUUID();
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const safeNumber = (f: FormData, k: string, fallback: number, min: number, max: number) => {
  const n = Number(f.get(k));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const options = (items: readonly string[]) => items.map((x) => <option key={x}>{x}</option>);

export function Panel({
  title,
  code,
  children,
}: {
  title: string;
  code?: string;
  children: ReactNode;
}) {
  return (
    <section className="panel operation-panel">
      <div className="operation-heading">
        {code && <div className="eyebrow">{code}</div>}
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

export function Switcher({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: readonly string[];
  value: string;
  onChange: (x: string) => void;
}) {
  return (
    <div className="switcher" role="group" aria-label={label}>
      {items.map((x) => (
        <button type="button" key={x} aria-pressed={value === x} onClick={() => onChange(x)}>
          {x}
        </button>
      ))}
    </div>
  );
}

function Editor({
  title,
  children,
  close,
  save,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  save: (f: FormData) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!text(f, "name") || (f.has("description") && !text(f, "description"))) {
      setError("Preencha o nome e, quando solicitada, a descrição.");
      return;
    }
    save(f);
    ref.current?.close();
  }
  return (
    <dialog
      className="panel edit-dialog system-window"
      ref={ref}
      onClose={close}
      aria-labelledby="edit-title"
    >
      <div className="window-kicker eyebrow">// PROTOCOLO DE REGISTRO</div>
      <h2 id="edit-title">{title}</h2>
      <form
        onChange={() => {
          if (error) setError("");
        }}
        onSubmit={submit}
        className="operation-form"
      >
        {children}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="action-row">
          <button type="button" className="secondary" onClick={() => ref.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className="cta">
            Salvar
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="empty-state">{children}</p>;
}

export function Missions({
  items,
  save,
  remove,
  toggle,
}: {
  items: Mission[];
  save: (x: Mission) => void;
  remove: (id: string) => void;
  toggle: (m: Mission) => void;
}) {
  const [tab, setTab] = useState("Diárias");
  const [edit, setEdit] = useState<Mission | true | null>(null);
  const m = edit === true ? null : edit;
  const visible = items.filter((item) =>
    tab === "Concluídas"
      ? item.logs.length > 0
      : item.period === (tab === "Diárias" ? "Diária" : "Semanal"),
  );
  return (
    <>
      <div className="operation-toolbar">
        <Switcher
          label="Filtrar missões"
          items={["Diárias", "Semanais", "Concluídas"]}
          value={tab}
          onChange={setTab}
        />
        <button type="button" className="cta" onClick={() => setEdit(true)}>
          + Nova missão
        </button>
      </div>
      <div className="operation-grid">
        {visible.map((item) => (
          <article className="panel record" key={item.id}>
            <div className="record-top">
              <span className="badge">{item.category}</span>
              <span className="badge">{item.difficulty}</span>
            </div>
            <h2>{item.name}</h2>
            <p>
              {item.repeat ? `Recorrência ${item.period.toLowerCase()}` : item.period} ·{" "}
              {item.repeat && item.logs.length
                ? `Última conclusão: ${displayDay(item.logs.at(-1)!)}`
                : `Prazo inicial: ${displayDay(item.deadline)}`}
            </p>
            <div className="record-metrics">
              <span className="tech">+{item.xp} XP</span>
              <span>+{item.points} pontos de atributo</span>
            </div>
            {tab === "Concluídas" && (
              <p>
                {item.logs.length}{" "}
                {item.logs.length === 1 ? "conclusão registrada" : "conclusões registradas"}
              </p>
            )}
            <div className="action-row">
              <button type="button" className="secondary" onClick={() => setEdit(item)}>
                Editar
              </button>
              <button type="button" className="secondary danger" onClick={() => remove(item.id)}>
                Remover
              </button>
              <button
                type="button"
                className={isDone(item) ? "secondary" : "cta"}
                aria-pressed={isDone(item)}
                onClick={() => toggle(item)}
              >
                {isDone(item) ? "Desfazer" : "Concluir"}
              </button>
            </div>
          </article>
        ))}
      </div>
      {!visible.length && <Empty>Nenhuma missão neste filtro.</Empty>}
      {edit && (
        <Editor
          title={m ? "Editar missão" : "Nova missão"}
          close={() => setEdit(null)}
          save={(f) => {
            const period = text(f, "period") === "Semanal" ? "Semanal" : "Diária";
            save({
              id: m?.id ?? uid(),
              name: text(f, "name"),
              category: text(f, "category"),
              difficulty: text(f, "difficulty"),
              period,
              deadline: text(f, "deadline") || dayKey(),
              xp: safeNumber(f, "xp", 50, 0, 5000),
              points: safeNumber(f, "points", 1, 0, 20),
              repeat: f.has("repeat"),
              icon: m?.icon ?? "target",
              logs: m?.logs ?? [],
            });
            setTab(period === "Diária" ? "Diárias" : "Semanais");
          }}
        >
          <Field label="Título">
            <input name="name" required maxLength={72} defaultValue={m?.name} autoFocus />
          </Field>
          <div className="form-grid">
            <Field label="Categoria">
              <select name="category" defaultValue={m?.category}>
                {options(categories)}
              </select>
            </Field>
            <Field label="Dificuldade">
              <select name="difficulty" defaultValue={m?.difficulty}>
                {options(["Fácil", "Intermediária", "Difícil"])}
              </select>
            </Field>
            <Field label="Frequência">
              <select
                name="period"
                defaultValue={m?.period ?? (tab === "Semanais" ? "Semanal" : "Diária")}
              >
                {options(["Diária", "Semanal"])}
              </select>
            </Field>
            <Field label="Prazo inicial">
              <input required type="date" name="deadline" defaultValue={m?.deadline ?? dayKey()} />
            </Field>
            <Field label="XP">
              <input
                required
                type="number"
                name="xp"
                min={0}
                max={5000}
                defaultValue={m?.xp ?? 50}
              />
            </Field>
            <Field label="Pontos de atributo">
              <input
                required
                type="number"
                name="points"
                min={0}
                max={20}
                defaultValue={m?.points ?? 1}
              />
            </Field>
          </div>
          <label className="check-label">
            <input type="checkbox" name="repeat" defaultChecked={m?.repeat ?? false} /> Repetir a
            cada período
          </label>
        </Editor>
      )}
    </>
  );
}

export function GoalCard({
  goal,
  missions,
  actions,
}: {
  goal: Goal;
  missions: Mission[];
  actions?: ReactNode;
}) {
  const linked = missions.filter((m) => goal.links.includes(m.id));
  const count = linked.filter((m) => m.logs.length > 0).length;
  const percent = linked.length ? Math.round((100 * count) / linked.length) : 0;
  return (
    <article className="panel objective record">
      <div className="record-top">
        <span className="eyebrow">{actions ? "// OBJETIVO" : "02 // OBJETIVO PRINCIPAL"}</span>
        <span className="badge">
          {percent === 100 && linked.length ? "CONCLUÍDO" : "EM ANDAMENTO"}
        </span>
      </div>
      <h2>{goal.name}</h2>
      <p>{goal.description}</p>
      <div className="flex justify-between gap-2">
        <span>
          {count}/{linked.length} missões concluídas
        </span>
        <strong className="tech">{percent}%</strong>
      </div>
      <progress aria-label={`Progresso de ${goal.name}`} value={percent} max={100} />
      <p>Prazo: {displayDay(goal.deadline)}</p>
      {actions && (
        <>
          <div className="flex flex-wrap gap-2">
            {linked.map((m) => (
              <span className="badge" key={m.id}>
                {m.logs.length ? "✓ " : ""}
                {m.name}
              </span>
            ))}
            {!linked.length && <p>Nenhuma missão vinculada.</p>}
          </div>
          {actions}
        </>
      )}
    </article>
  );
}

export function Objectives({
  items,
  missions,
  save,
  remove,
}: {
  items: Goal[];
  missions: Mission[];
  save: (g: Goal) => void;
  remove: (id: string) => void;
}) {
  const [edit, setEdit] = useState<Goal | true | null>(null);
  const g = edit === true ? null : edit;
  return (
    <>
      <div className="operation-toolbar">
        <p>O progresso avança com a primeira conclusão de cada missão vinculada.</p>
        <button type="button" className="cta" onClick={() => setEdit(true)}>
          + Novo objetivo
        </button>
      </div>
      <div className="operation-grid">
        {items.map((x) => (
          <GoalCard
            key={x.id}
            goal={x}
            missions={missions}
            actions={
              <div className="action-row">
                <button type="button" className="secondary" onClick={() => setEdit(x)}>
                  Editar
                </button>
                <button type="button" className="secondary danger" onClick={() => remove(x.id)}>
                  Remover
                </button>
              </div>
            }
          />
        ))}
      </div>
      {!items.length && <Empty>Nenhum objetivo cadastrado.</Empty>}
      {edit && (
        <Editor
          title={g ? "Editar objetivo" : "Novo objetivo"}
          close={() => setEdit(null)}
          save={(f) =>
            save({
              id: g?.id ?? uid(),
              name: text(f, "name"),
              description: text(f, "description"),
              deadline: text(f, "deadline") || dayKey(shift(7)),
              links: f.getAll("links").map(String),
            })
          }
        >
          <Field label="Título">
            <input name="name" required maxLength={72} defaultValue={g?.name} autoFocus />
          </Field>
          <Field label="Descrição">
            <textarea name="description" required maxLength={320} defaultValue={g?.description} />
          </Field>
          <Field label="Prazo">
            <input
              type="date"
              name="deadline"
              required
              defaultValue={g?.deadline ?? dayKey(shift(7))}
            />
          </Field>
          <fieldset>
            <legend>Missões vinculadas</legend>
            {missions.length ? (
              missions.map((m) => (
                <label className="check-label" key={m.id}>
                  <input
                    type="checkbox"
                    name="links"
                    value={m.id}
                    defaultChecked={g?.links.includes(m.id)}
                  />
                  {m.name}
                </label>
              ))
            ) : (
              <p className="empty-state">
                Nenhuma missão criada ainda. Você pode salvar o objetivo agora e vincular missões
                depois.
              </p>
            )}
          </fieldset>
        </Editor>
      )}
    </>
  );
}

export function Habits({
  items,
  save,
  remove,
  toggle,
}: {
  items: Habit[];
  save: (h: Habit) => void;
  remove: (id: string) => void;
  toggle: (h: Habit, date: string) => void;
}) {
  const [view, setView] = useState("Diário");
  const [date, setDate] = useState(dayKey());
  const [edit, setEdit] = useState<Habit | true | null>(null);
  const h = edit === true ? null : edit;
  const selected = new Date(`${date}T12:00:00`);
  const monday = shift(-((selected.getDay() + 6) % 7), selected);
  const week = allDays.map((i) => shift(i, monday));
  const available = (habit: Habit, d: Date) =>
    habit.days.includes(d.getDay()) && dayKey(d) >= habit.since && dayKey(d) <= dayKey();
  return (
    <>
      <div className="operation-toolbar">
        <Switcher
          label="Agenda de hábitos"
          items={["Diário", "Semanal"]}
          value={view}
          onChange={setView}
        />
        <button type="button" className="cta" onClick={() => setEdit(true)}>
          + Novo hábito
        </button>
      </div>
      <Panel title="Calendário de execução" code="// ROTINA">
        <div className="flex flex-wrap items-end gap-3">
          <button
            type="button"
            className="secondary"
            aria-label="Semana anterior"
            onClick={() => setDate(dayKey(shift(-7, selected)))}
          >
            ←
          </button>
          <Field label="Data de referência">
            <input
              type="date"
              value={date}
              max={dayKey()}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value);
              }}
            />
          </Field>
          <button
            type="button"
            className="secondary"
            aria-label="Próxima semana"
            disabled={dayKey(shift(7, selected)) > dayKey()}
            onClick={() => setDate(dayKey(shift(7, selected)))}
          >
            →
          </button>
        </div>
        <div className="calendar-strip">
          {week.map((d) => (
            <button
              type="button"
              key={dayKey(d)}
              className="secondary"
              aria-pressed={dayKey(d) === date}
              disabled={dayKey(d) > dayKey()}
              onClick={() => setDate(dayKey(d))}
            >
              <span>{days[d.getDay()]}</span>
              <strong>{shortDay(d)}</strong>
            </button>
          ))}
        </div>
      </Panel>
      <div className="operation-grid mt-4">
        {items.map((x) => (
          <article key={x.id} className="panel record">
            <div className="record-top">
              <span className="badge">
                {x.time} · {x.days.length === 7 ? "DIÁRIO" : "SEMANAL"}
              </span>
              <span className="streak">{habitStreak(x)} na sequência</span>
            </div>
            <h2>{x.name}</h2>
            <p>{x.days.map((i) => days[i]).join(" · ")}</p>
            <div className="flex justify-between gap-2">
              <span>Consistência em 30 dias</span>
              <strong className="tech">{habitRate(x)}%</strong>
            </div>
            <progress value={habitRate(x)} max={100} aria-label={`Consistência de ${x.name}`} />
            {view === "Diário" ? (
              <button
                type="button"
                className="secondary"
                disabled={!available(x, selected)}
                aria-pressed={x.logs.includes(date)}
                onClick={() => toggle(x, date)}
              >
                {!available(x, selected)
                  ? "Não programado"
                  : x.logs.includes(date)
                    ? "✓ Concluído"
                    : "Marcar como concluído"}
              </button>
            ) : (
              <div className="calendar-strip">
                {week.map((d) => (
                  <button
                    type="button"
                    className="secondary"
                    key={dayKey(d)}
                    disabled={!available(x, d)}
                    aria-label={`${x.name}, ${displayDay(dayKey(d))}`}
                    aria-pressed={x.logs.includes(dayKey(d))}
                    onClick={() => toggle(x, dayKey(d))}
                  >
                    {days[d.getDay()]}
                    {x.logs.includes(dayKey(d)) ? " ✓" : ""}
                  </button>
                ))}
              </div>
            )}
            <div className="action-row">
              <button type="button" className="secondary" onClick={() => setEdit(x)}>
                Editar
              </button>
              <button type="button" className="secondary danger" onClick={() => remove(x.id)}>
                Remover
              </button>
            </div>
          </article>
        ))}
      </div>
      {!items.length && <Empty>Nenhum hábito programado.</Empty>}
      {edit && (
        <Editor
          title={h ? "Editar hábito" : "Novo hábito"}
          close={() => setEdit(null)}
          save={(f) => {
            const picked = f.getAll("days").map(Number);
            save({
              id: h?.id ?? uid(),
              name: text(f, "name"),
              time: text(f, "time") || "07:00",
              days: picked.length ? picked : allDays,
              since: h?.since ?? dayKey(),
              logs: h?.logs ?? [],
            });
          }}
        >
          <Field label="Nome">
            <input required name="name" maxLength={72} defaultValue={h?.name} autoFocus />
          </Field>
          <Field label="Horário">
            <input type="time" name="time" required defaultValue={h?.time ?? "07:00"} />
          </Field>
          <fieldset>
            <legend>Dias programados (nenhum selecionado = todos)</legend>
            <div className="flex flex-wrap gap-x-4">
              {days.map((d, i) => (
                <label className="check-label" key={d}>
                  <input
                    type="checkbox"
                    name="days"
                    value={i}
                    defaultChecked={h?.days.includes(i)}
                  />
                  {d}
                </label>
              ))}
            </div>
          </fieldset>
        </Editor>
      )}
    </>
  );
}

export type Redemption = { id: string; name: string; cost: number; date: string };

export function Rewards({
  items,
  balance,
  history,
  save,
  remove,
  redeem,
}: {
  items: Reward[];
  balance: number;
  history: Redemption[];
  save: (r: Reward) => void;
  remove: (id: string) => void;
  redeem: (r: Reward) => void;
}) {
  const [edit, setEdit] = useState<Reward | true | null>(null);
  const r = edit === true ? null : edit;
  return (
    <>
      <div className="operation-toolbar">
        <span className="badge">SALDO: {balance} PONTOS DE RECOMPENSA</span>
        <button type="button" className="cta" onClick={() => setEdit(true)}>
          + Nova recompensa
        </button>
      </div>
      <div className="operation-grid">
        {items.map((x) => (
          <article className="panel record" key={x.id}>
            <div className="record-top">
              <span className="badge">CATÁLOGO</span>
              <strong className="tech">{x.cost} PTS</strong>
            </div>
            <h2>{x.name}</h2>
            <p>{x.description}</p>
            <div className="action-row">
              <button type="button" className="secondary" onClick={() => setEdit(x)}>
                Editar
              </button>
              <button type="button" className="secondary danger" onClick={() => remove(x.id)}>
                Remover
              </button>
              <button
                type="button"
                className="cta"
                disabled={balance < x.cost}
                onClick={() => redeem(x)}
              >
                {balance < x.cost ? "Saldo insuficiente" : "Resgatar"}
              </button>
            </div>
          </article>
        ))}
      </div>
      {!items.length && <Empty>Nenhuma recompensa cadastrada ainda.</Empty>}
      <div className="mt-4">
        <Panel title="Histórico de resgates" code="// TRANSAÇÕES">
          {history.length ? (
            history.map((x) => (
              <div className="quest" key={x.id}>
                <strong className="grow">{x.name}</strong>
                <span>{displayDay(x.date)}</span>
                <span className="tech">−{x.cost} PTS</span>
              </div>
            ))
          ) : (
            <Empty>Nenhuma recompensa resgatada ainda.</Empty>
          )}
        </Panel>
      </div>
      {edit && (
        <Editor
          title={r ? "Editar recompensa" : "Nova recompensa"}
          close={() => setEdit(null)}
          save={(f) =>
            save({
              id: r?.id ?? uid(),
              name: text(f, "name"),
              description: text(f, "description"),
              cost: safeNumber(f, "cost", 3, 1, 999),
            })
          }
        >
          <Field label="Título">
            <input required name="name" maxLength={72} defaultValue={r?.name} autoFocus />
          </Field>
          <Field label="Descrição">
            <textarea required name="description" maxLength={240} defaultValue={r?.description} />
          </Field>
          <Field label="Custo em pontos">
            <input
              required
              type="number"
              min={1}
              max={999}
              name="cost"
              defaultValue={r?.cost ?? 3}
            />
          </Field>
        </Editor>
      )}
    </>
  );
}
