export type TaskCategory =
  | 'exercicios'
  | 'estudos'
  | 'domesticos'
  | 'oracoes'
  | 'eventos'
  | 'compromissos';

export type TaskRecurrence = 'diaria' | 'semanal' | 'unica';

export interface RoutineTask {
  id: string;
  title: string;
  category: TaskCategory;
  recurrence: TaskRecurrence;
  /** 0 (Domingo) a 6 (Sábado) para recorrência semanal */
  weekdays?: number[];
  /** YYYY-MM-DD para eventos/compromissos únicos */
  date?: string;
  /** HH:mm opcional */
  time?: string;
  /** Se true, precisa ser concluída hoje para liberar apps vinculados */
  requiredForUnlock: boolean;
  /** Datas (YYYY-MM-DD) em que a tarefa foi concluída */
  completedDates: string[];
  notes?: string;
  createdAt: number;
}

export type TargetPlatform = 'windows' | 'android' | 'ambos';

export interface BlockRule {
  id: string;
  name: string;
  platform: TargetPlatform;
  identifiers: {
    windowsProcess?: string;
    androidPackage?: string;
    webDomains?: string[];
  };
  enabled: boolean;
  /** Bloqueio por tarefas obrigatórias pendentes */
  requireTasksCompleted: boolean;
  /** Se vazio, exige todas as tarefas obrigatórias; se preenchido, filtra por categorias */
  requiredCategories: TaskCategory[];
  /** Janela de horário em que o app fica bloqueado (ex: 08:00 às 18:00) */
  blockedSchedule?: {
    enabled: boolean;
    startTime: string; // HH:mm
    endTime: string;   // HH:mm
    weekdays: number[];
  };
  /** Cotas granulares de uso */
  quotas: {
    /** Limite total diário em minutos (ex: 120 para 2h, 30 para 30min) */
    dailyLimitMinutes: number | null;
    /** Duração máxima de uma sessão contínua em minutos (ex: 5 min) */
    maxSessionMinutes: number | null;
    /** Intervalo mínimo obrigatório entre usos em minutos (ex: 40 min) */
    cooldownMinutes: number | null;
  };
  createdAt: number;
}

export interface AppUsageState {
  ruleId: string;
  date: string; // YYYY-MM-DD
  usedTodaySeconds: number;
  activeSessionStartedAt: number | null;
  lastSessionEndedAt: number | null;
}

export interface EmergencyConfig {
  countdownMinutes: number; // Padrão: 33
  dailyLimit: number;       // Padrão: 1
  grantDurationMinutes: number; // Padrão: 10
}

export interface EmergencyState {
  date: string; // YYYY-MM-DD
  usesToday: number;
  activeUnlockUntil: number | null; // timestamp ms
}

export type BlockReasonCode =
  | 'ALLOWED'
  | 'EMERGENCY_UNLOCKED'
  | 'TASKS_PENDING'
  | 'SCHEDULE_BLOCKED'
  | 'DAILY_LIMIT_REACHED'
  | 'SESSION_LIMIT_REACHED'
  | 'COOLDOWN_ACTIVE';

export interface BlockEvaluation {
  isBlocked: boolean;
  reasonCode: BlockReasonCode;
  reasonLabel: string;
  remainingDailySeconds: number | null;
  remainingSessionSeconds: number | null;
  cooldownRemainingSeconds: number | null;
}
