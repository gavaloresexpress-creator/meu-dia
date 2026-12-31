import {
  AppUsageState,
  BlockEvaluation,
  BlockRule,
  EmergencyState,
  RoutineTask,
} from './types';

export function getTodayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isTaskScheduledForDate(task: RoutineTask, date: Date): boolean {
  const dateKey = getTodayKey(date);
  if (task.recurrence === 'diaria') return true;
  if (task.recurrence === 'semanal') {
    const day = date.getDay();
    return Boolean(task.weekdays?.includes(day));
  }
  return task.date === dateKey;
}

export function isTaskCompletedOnDate(task: RoutineTask, dateKey: string): boolean {
  return task.completedDates.includes(dateKey);
}

function parseMinutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function isInsideSchedule(
  schedule: NonNullable<BlockRule['blockedSchedule']>,
  now: Date
): boolean {
  if (!schedule.enabled) return false;
  const day = now.getDay();
  if (schedule.weekdays.length > 0 && !schedule.weekdays.includes(day)) {
    return false;
  }
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const start = parseMinutesOfDay(schedule.startTime);
  const end = parseMinutesOfDay(schedule.endTime);

  if (start <= end) {
    return currentMinutes >= start && currentMinutes < end;
  }
  // Janela que cruza a meia-noite (ex: 22:00 às 06:00)
  return currentMinutes >= start || currentMinutes < end;
}

export function evaluateBlockRule(params: {
  rule: BlockRule;
  tasks: RoutineTask[];
  usage?: AppUsageState;
  emergency?: EmergencyState;
  nowMs?: number;
}): BlockEvaluation {
  const { rule, tasks, usage, emergency, nowMs = Date.now() } = params;
  const nowDate = new Date(nowMs);
  const todayKey = getTodayKey(nowDate);

  const dailyLimitSec =
    rule.quotas.dailyLimitMinutes !== null
      ? rule.quotas.dailyLimitMinutes * 60
      : null;
  const maxSessionSec =
    rule.quotas.maxSessionMinutes !== null
      ? rule.quotas.maxSessionMinutes * 60
      : null;
  const cooldownSec =
    rule.quotas.cooldownMinutes !== null
      ? rule.quotas.cooldownMinutes * 60
      : null;

  const sameDayUsage = usage && usage.date === todayKey ? usage : undefined;
  const activeSessionSec =
    sameDayUsage?.activeSessionStartedAt != null
      ? Math.max(0, Math.floor((nowMs - sameDayUsage.activeSessionStartedAt) / 1000))
      : 0;
  const totalUsedSec = (sameDayUsage?.usedTodaySeconds ?? 0) + activeSessionSec;

  const remainingDailySeconds =
    dailyLimitSec !== null ? Math.max(0, dailyLimitSec - totalUsedSec) : null;

  const remainingSessionSeconds =
    maxSessionSec !== null
      ? Math.max(0, maxSessionSec - activeSessionSec)
      : null;

  let cooldownRemainingSeconds: number | null = null;
  if (
    cooldownSec !== null &&
    sameDayUsage?.lastSessionEndedAt != null &&
    sameDayUsage.activeSessionStartedAt == null
  ) {
    const elapsedSinceEnd = Math.floor(
      (nowMs - sameDayUsage.lastSessionEndedAt) / 1000
    );
    const rem = cooldownSec - elapsedSinceEnd;
    if (rem > 0) {
      cooldownRemainingSeconds = rem;
    }
  }

  if (!rule.enabled) {
    return {
      isBlocked: false,
      reasonCode: 'ALLOWED',
      reasonLabel: 'Regra desativada',
      remainingDailySeconds,
      remainingSessionSeconds,
      cooldownRemainingSeconds: null,
    };
  }

  // Emergência ativa libera temporariamente
  if (
    emergency &&
    emergency.date === todayKey &&
    emergency.activeUnlockUntil != null &&
    emergency.activeUnlockUntil > nowMs
  ) {
    const minsLeft = Math.ceil((emergency.activeUnlockUntil - nowMs) / 60000);
    return {
      isBlocked: false,
      reasonCode: 'EMERGENCY_UNLOCKED',
      reasonLabel: `Emergência ativa (${minsLeft} min restantes)`,
      remainingDailySeconds,
      remainingSessionSeconds,
      cooldownRemainingSeconds: null,
    };
  }

  // 1. Bloqueio por tarefas obrigatórias pendentes
  if (rule.requireTasksCompleted) {
    const pendingRequired = tasks.filter((t) => {
      if (!t.requiredForUnlock) return false;
      if (!isTaskScheduledForDate(t, nowDate)) return false;
      if (
        rule.requiredCategories.length > 0 &&
        !rule.requiredCategories.includes(t.category)
      ) {
        return false;
      }
      return !isTaskCompletedOnDate(t, todayKey);
    });

    if (pendingRequired.length > 0) {
      return {
        isBlocked: true,
        reasonCode: 'TASKS_PENDING',
        reasonLabel: `${pendingRequired.length} tarefa(s) obrigatória(s) pendente(s)`,
        remainingDailySeconds,
        remainingSessionSeconds,
        cooldownRemainingSeconds,
      };
    }
  }

  // 2. Bloqueio por janela de horário
  if (rule.blockedSchedule && isInsideSchedule(rule.blockedSchedule, nowDate)) {
    return {
      isBlocked: true,
      reasonCode: 'SCHEDULE_BLOCKED',
      reasonLabel: `Horário bloqueado (${rule.blockedSchedule.startTime}–${rule.blockedSchedule.endTime})`,
      remainingDailySeconds,
      remainingSessionSeconds,
      cooldownRemainingSeconds,
    };
  }

  // 3. Limite diário atingido
  if (remainingDailySeconds !== null && remainingDailySeconds <= 0) {
    return {
      isBlocked: true,
      reasonCode: 'DAILY_LIMIT_REACHED',
      reasonLabel: `Limite diário de ${rule.quotas.dailyLimitMinutes} min atingido`,
      remainingDailySeconds: 0,
      remainingSessionSeconds,
      cooldownRemainingSeconds,
    };
  }

  // 4. Sessão contínua máxima atingida
  if (
    sameDayUsage?.activeSessionStartedAt != null &&
    remainingSessionSeconds !== null &&
    remainingSessionSeconds <= 0
  ) {
    return {
      isBlocked: true,
      reasonCode: 'SESSION_LIMIT_REACHED',
      reasonLabel: `Limite de ${rule.quotas.maxSessionMinutes} min seguidos atingido`,
      remainingDailySeconds,
      remainingSessionSeconds: 0,
      cooldownRemainingSeconds,
    };
  }

  // 5. Intervalo obrigatório (cooldown) entre usos
  if (cooldownRemainingSeconds !== null && cooldownRemainingSeconds > 0) {
    const mins = Math.ceil(cooldownRemainingSeconds / 60);
    return {
      isBlocked: true,
      reasonCode: 'COOLDOWN_ACTIVE',
      reasonLabel: `Em intervalo obrigatório (${mins} min restantes)`,
      remainingDailySeconds,
      remainingSessionSeconds,
      cooldownRemainingSeconds,
    };
  }

  return {
    isBlocked: false,
    reasonCode: 'ALLOWED',
    reasonLabel: 'Uso permitido',
    remainingDailySeconds,
    remainingSessionSeconds,
    cooldownRemainingSeconds: null,
  };
}
