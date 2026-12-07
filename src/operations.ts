export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function shift(days: number, d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}
export const displayDay = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("pt-BR");
export const shortDay = (date: Date) =>
  date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
export type Mission = {
  id: string;
  name: string;
  category: string;
  difficulty: string;
  period: string;
  deadline: string;
  xp: number;
  points: number;
  repeat: boolean;
  icon: string;
  logs: string[];
};
export type Goal = {
  id: string;
  name: string;
  description: string;
  deadline: string;
  links: string[];
};
export type Habit = {
  id: string;
  name: string;
  time: string;
  days: number[];
  since: string;
  logs: string[];
};
export type Reward = { id: string; name: string; description: string; cost: number };
export type FocusLog = {
  id: string;
  category: string;
  mode: string;
  seconds: number;
  date: string;
};
export const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const allDays = [0, 1, 2, 3, 4, 5, 6];
export const categories = ["Treino", "Conhecimento", "Produtividade", "Bem-estar", "Pessoal"];
export const weekStart = (d: Date) => dayKey(shift(-((d.getDay() + 6) % 7), d));
export const isDone = (m: Mission, d = new Date()) =>
  m.repeat
    ? m.logs.some((key) =>
        m.period === "Diária" ? key === dayKey(d) : key >= weekStart(d) && key <= dayKey(d),
      )
    : m.logs.length > 0;
export const seedMissions: Mission[] = [
  {
    id: "m1",
    name: "Treino de resistência",
    category: "Treino",
    difficulty: "Intermediária",
    period: "Diária",
    deadline: dayKey(),
    xp: 80,
    points: 1,
    repeat: true,
    icon: "bolt",
    logs: [dayKey(shift(-1)), dayKey(shift(-3))],
  },
  {
    id: "m2",
    name: "Leitura focada",
    category: "Conhecimento",
    difficulty: "Fácil",
    period: "Diária",
    deadline: dayKey(),
    xp: 50,
    points: 0,
    repeat: true,
    icon: "book",
    logs: [dayKey(), dayKey(shift(-1)), dayKey(shift(-2))],
  },
  {
    id: "m3",
    name: "Bloco de trabalho profundo",
    category: "Produtividade",
    difficulty: "Difícil",
    period: "Diária",
    deadline: dayKey(),
    xp: 120,
    points: 2,
    repeat: true,
    icon: "target",
    logs: [],
  },
  {
    id: "m4",
    name: "Planejar a próxima semana",
    category: "Pessoal",
    difficulty: "Intermediária",
    period: "Semanal",
    deadline: dayKey(shift(6)),
    xp: 160,
    points: 2,
    repeat: true,
    icon: "flag",
    logs: [],
  },
];
export const seedGoals: Goal[] = [
  {
    id: "g1",
    name: "Projeto Despertar",
    description: "Consolide uma rotina de treino, estudo e foco completando as missões vinculadas.",
    deadline: dayKey(shift(12)),
    links: ["m1", "m2", "m3"],
  },
  {
    id: "g2",
    name: "Semana com intenção",
    description: "Reserve um momento para organizar prioridades e preparar a próxima semana.",
    deadline: dayKey(shift(6)),
    links: ["m4"],
  },
];
export const seedHabits: Habit[] = [
  {
    id: "h1",
    name: "Beber um copo de água",
    time: "07:00",
    days: allDays,
    since: dayKey(shift(-17)),
    logs: Array.from({ length: 13 }, (_, i) => dayKey(shift(-i))),
  },
  {
    id: "h2",
    name: "Meditar por 10 minutos",
    time: "07:30",
    days: allDays,
    since: dayKey(shift(-17)),
    logs: [1, 2, 3, 4, 5, 6, 9, 11].map((i) => dayKey(shift(-i))),
  },
  {
    id: "h3",
    name: "Revisar o dia",
    time: "21:00",
    days: [1, 3, 5],
    since: dayKey(shift(-17)),
    logs: Array.from({ length: 14 }, (_, i) => shift(-i - 1))
      .filter((d) => [1, 3, 5].includes(d.getDay()))
      .map(dayKey),
  },
];
export const seedRewards: Reward[] = [
  {
    id: "r1",
    name: "Pausa sem culpa",
    description: "Uma hora para jogar ou assistir ao seu episódio favorito.",
    cost: 2,
  },
  {
    id: "r2",
    name: "Café especial",
    description: "Experimente uma cafeteria ou um grão diferente.",
    cost: 3,
  },
  {
    id: "r3",
    name: "Livro da lista",
    description: "Escolha a próxima leitura da sua lista de desejos.",
    cost: 6,
  },
];
export const seedFocus: FocusLog[] = Array.from({ length: 18 }, (_, i) => ({
  id: `f${i}`,
  category: categories[i % categories.length],
  mode: i % 2 ? "Pomodoro" : "Cronômetro",
  seconds: [85, 70, 55, 80, 45, 60, 35, 25][i % 8] * 60,
  date: dayKey(shift(i < 8 ? -i : -i * 19)),
}));
export function habitRate(h: Habit, end = new Date(), length = 30) {
  let planned = 0,
    done = 0;
  for (let i = 0; i < length; i++) {
    const d = shift(-i, end),
      key = dayKey(d);
    if (key >= h.since && h.days.includes(d.getDay())) {
      planned++;
      if (h.logs.includes(key)) done++;
    }
  }
  return planned ? Math.round((100 * done) / planned) : 0;
}
export function habitStreak(h: Habit) {
  let count = 0;
  for (let i = 0; i < 370; i++) {
    const d = shift(-i),
      key = dayKey(d);
    if (key < h.since) break;
    if (!h.days.includes(d.getDay())) continue;
    if (h.logs.includes(key)) count++;
    else if (i > 0) break;
  }
  return count;
}
