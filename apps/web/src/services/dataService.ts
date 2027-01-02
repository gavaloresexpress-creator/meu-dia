import {
  AppUsageState,
  BlockRule,
  EmergencyConfig,
  EmergencyState,
  RoutineTask,
  getTodayKey,
} from '@meu-dia/shared';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase';
import {
  DEFAULT_EMERGENCY_CONFIG,
  INITIAL_RULES,
  INITIAL_TASKS,
  createInitialEmergencyState,
} from './defaults';

const STORAGE_KEYS = {
  tasks: 'meu_dia_tasks_v1',
  rules: 'meu_dia_rules_v1',
  usage: 'meu_dia_usage_v1',
  emergencyConfig: 'meu_dia_emergency_config_v1',
  emergencyState: 'meu_dia_emergency_state_v1',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

/** Remove campos `undefined` recursivamente porque o Firestore rejeita valores `undefined` no setDoc */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export interface DataSnapshot {
  tasks: RoutineTask[];
  rules: BlockRule[];
  usageMap: Record<string, AppUsageState>;
  emergencyConfig: EmergencyConfig;
  emergencyState: EmergencyState;
}

export class MeuDiaStore {
  private uid: string;

  constructor(uid: string = 'local-user') {
    this.uid = uid;
  }

  private get useCloud(): boolean {
    return isFirebaseConfigured && db !== null && this.uid !== 'local-user';
  }

  subscribe(onUpdate: (data: Partial<DataSnapshot>) => void): () => void {
    if (!this.useCloud || !db) {
      const tasks = readLocal<RoutineTask[]>(STORAGE_KEYS.tasks, INITIAL_TASKS);
      const rules = readLocal<BlockRule[]>(STORAGE_KEYS.rules, INITIAL_RULES);
      const usageMap = readLocal<Record<string, AppUsageState>>(STORAGE_KEYS.usage, {});
      const emergencyConfig = readLocal<EmergencyConfig>(
        STORAGE_KEYS.emergencyConfig,
        DEFAULT_EMERGENCY_CONFIG
      );
      let emergencyState = readLocal<EmergencyState>(
        STORAGE_KEYS.emergencyState,
        createInitialEmergencyState()
      );
      if (emergencyState.date !== getTodayKey()) {
        emergencyState = createInitialEmergencyState();
        writeLocal(STORAGE_KEYS.emergencyState, emergencyState);
      }
      onUpdate({ tasks, rules, usageMap, emergencyConfig, emergencyState });
      return () => {};
    }

    const base = `users/${this.uid}`;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(collection(db, `${base}/tasks`), (snap) => {
        const tasks = snap.docs.map((d) => d.data() as RoutineTask);
        onUpdate({ tasks });
      })
    );

    unsubs.push(
      onSnapshot(collection(db, `${base}/blockRules`), (snap) => {
        const rules = snap.docs.map((d) => d.data() as BlockRule);
        onUpdate({ rules });
      })
    );

    unsubs.push(
      onSnapshot(collection(db, `${base}/usage`), (snap) => {
        const usageMap: Record<string, AppUsageState> = {};
        for (const d of snap.docs) {
          usageMap[d.id] = d.data() as AppUsageState;
        }
        onUpdate({ usageMap });
      })
    );

    unsubs.push(
      onSnapshot(doc(db, `${base}/settings/emergencyConfig`), (snap) => {
        if (snap.exists()) {
          onUpdate({ emergencyConfig: snap.data() as EmergencyConfig });
        } else {
          onUpdate({ emergencyConfig: DEFAULT_EMERGENCY_CONFIG });
        }
      })
    );

    unsubs.push(
      onSnapshot(doc(db, `${base}/settings/emergencyState`), (snap) => {
        if (snap.exists()) {
          const st = snap.data() as EmergencyState;
          if (st.date !== getTodayKey()) {
            onUpdate({ emergencyState: createInitialEmergencyState() });
          } else {
            onUpdate({ emergencyState: st });
          }
        } else {
          onUpdate({ emergencyState: createInitialEmergencyState() });
        }
      })
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }

  async saveTask(task: RoutineTask, allTasks: RoutineTask[]): Promise<RoutineTask[]> {
    const cleanTask = stripUndefined(task);
    const next = allTasks.some((t) => t.id === cleanTask.id)
      ? allTasks.map((t) => (t.id === cleanTask.id ? cleanTask : t))
      : [...allTasks, cleanTask];

    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/tasks/${cleanTask.id}`), cleanTask);
    } else {
      writeLocal(STORAGE_KEYS.tasks, next);
    }
    return next;
  }

  async deleteTask(taskId: string, allTasks: RoutineTask[]): Promise<RoutineTask[]> {
    const next = allTasks.filter((t) => t.id !== taskId);
    if (this.useCloud && db) {
      await deleteDoc(doc(db, `users/${this.uid}/tasks/${taskId}`));
    } else {
      writeLocal(STORAGE_KEYS.tasks, next);
    }
    return next;
  }

  async saveRule(rule: BlockRule, allRules: BlockRule[]): Promise<BlockRule[]> {
    const cleanRule = stripUndefined(rule);
    const next = allRules.some((r) => r.id === cleanRule.id)
      ? allRules.map((r) => (r.id === cleanRule.id ? cleanRule : r))
      : [...allRules, cleanRule];

    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/blockRules/${cleanRule.id}`), cleanRule);
    } else {
      writeLocal(STORAGE_KEYS.rules, next);
    }
    return next;
  }

  async deleteRule(ruleId: string, allRules: BlockRule[]): Promise<BlockRule[]> {
    const next = allRules.filter((r) => r.id !== ruleId);
    if (this.useCloud && db) {
      await deleteDoc(doc(db, `users/${this.uid}/blockRules/${ruleId}`));
    } else {
      writeLocal(STORAGE_KEYS.rules, next);
    }
    return next;
  }

  async saveUsage(
    usage: AppUsageState,
    usageMap: Record<string, AppUsageState>
  ): Promise<Record<string, AppUsageState>> {
    const cleanUsage = stripUndefined(usage);
    const next = { ...usageMap, [cleanUsage.ruleId]: cleanUsage };
    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/usage/${cleanUsage.ruleId}`), cleanUsage);
    } else {
      writeLocal(STORAGE_KEYS.usage, next);
    }
    return next;
  }

  async saveEmergencyConfig(config: EmergencyConfig): Promise<EmergencyConfig> {
    const clean = stripUndefined(config);
    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/settings/emergencyConfig`), clean);
    } else {
      writeLocal(STORAGE_KEYS.emergencyConfig, clean);
    }
    return clean;
  }

  async saveEmergencyState(state: EmergencyState): Promise<EmergencyState> {
    const clean = stripUndefined(state);
    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/settings/emergencyState`), clean);
    } else {
      writeLocal(STORAGE_KEYS.emergencyState, clean);
    }
    return clean;
  }
}
