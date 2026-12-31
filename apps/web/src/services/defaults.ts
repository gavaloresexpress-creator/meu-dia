import {
  BlockRule,
  EmergencyConfig,
  EmergencyState,
  RoutineTask,
  TaskCategory,
  getTodayKey,
} from '@meu-dia/shared';

export const CATEGORY_META: Record<
  TaskCategory,
  { label: string; color: string; bg: string }
> = {
  exercicios: { label: 'Exercícios', color: '#10b981', bg: 'rgba(16, 185, 129, 0.14)' },
  estudos: { label: 'Estudos', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.14)' },
  domesticos: { label: 'Afazeres Domésticos', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.14)' },
  oracoes: { label: 'Orações', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.14)' },
  eventos: { label: 'Eventos', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.14)' },
  compromissos: { label: 'Compromissos', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.14)' },
};

export const DEFAULT_EMERGENCY_CONFIG: EmergencyConfig = {
  countdownMinutes: 5,
  dailyLimit: 1,
  grantDurationMinutes: 10,
};

export function createInitialEmergencyState(): EmergencyState {
  return {
    date: getTodayKey(),
    usesToday: 0,
    activeUnlockUntil: null,
  };
}

export const INITIAL_TASKS: RoutineTask[] = [
  {
    id: 'task-oracao-manha',
    title: 'Oração da manhã e leitura diária',
    category: 'oracoes',
    recurrence: 'diaria',
    time: '06:30',
    requiredForUnlock: true,
    completedDates: [],
    createdAt: Date.now(),
  },
  {
    id: 'task-treino',
    title: 'Treino / Exercício físico (45 min)',
    category: 'exercicios',
    recurrence: 'diaria',
    time: '07:15',
    requiredForUnlock: true,
    completedDates: [],
    createdAt: Date.now(),
  },
  {
    id: 'task-estudos',
    title: 'Bloco de estudos focado (1h)',
    category: 'estudos',
    recurrence: 'diaria',
    time: '09:00',
    requiredForUnlock: true,
    completedDates: [],
    createdAt: Date.now(),
  },
  {
    id: 'task-casa',
    title: 'Organizar quarto e louça',
    category: 'domesticos',
    recurrence: 'diaria',
    time: '12:30',
    requiredForUnlock: false,
    completedDates: [],
    createdAt: Date.now(),
  },
];

export const INITIAL_RULES: BlockRule[] = [
  {
    id: 'rule-redes-sociais',
    name: 'Redes Sociais (Instagram / TikTok)',
    platform: 'ambos',
    identifiers: {
      androidPackage: 'com.instagram.android',
      webDomains: ['instagram.com', 'tiktok.com'],
    },
    enabled: true,
    requireTasksCompleted: true,
    requiredCategories: [],
    blockedSchedule: {
      enabled: false,
      startTime: '08:00',
      endTime: '18:00',
      weekdays: [1, 2, 3, 4, 5],
    },
    quotas: {
      dailyLimitMinutes: 30,
      maxSessionMinutes: 5,
      cooldownMinutes: 40,
    },
    createdAt: Date.now(),
  },
  {
    id: 'rule-youtube',
    name: 'YouTube / Entretenimento',
    platform: 'ambos',
    identifiers: {
      androidPackage: 'com.google.android.youtube',
      webDomains: ['youtube.com'],
    },
    enabled: true,
    requireTasksCompleted: true,
    requiredCategories: ['estudos'],
    blockedSchedule: {
      enabled: false,
      startTime: '08:00',
      endTime: '12:00',
      weekdays: [1, 2, 3, 4, 5],
    },
    quotas: {
      dailyLimitMinutes: 120,
      maxSessionMinutes: null,
      cooldownMinutes: null,
    },
    createdAt: Date.now(),
  },
];
