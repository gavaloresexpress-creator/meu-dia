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
    const next = allTasks.some((t) => t.id === task.id)
      ? allTasks.map((t) => (t.id === task.id ? task : t))
      : [...allTasks, task];

    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/tasks/${task.id}`), task);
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
    const next = allRules.some((r) => r.id === rule.id)
      ? allRules.map((r) => (r.id === rule.id ? rule : r))
      : [...allRules, rule];

    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/blockRules/${rule.id}`), rule);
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
    const next = { ...usageMap, [usage.ruleId]: usage };
    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/usage/${usage.ruleId}`), usage);
    } else {
      writeLocal(STORAGE_KEYS.usage, next);
    }
    return next;
  }

  async saveEmergencyConfig(config: EmergencyConfig): Promise<EmergencyConfig> {
    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/settings/emergencyConfig`), config);
    } else {
      writeLocal(STORAGE_KEYS.emergencyConfig, config);
    }
    return config;
  }

  async saveEmergencyState(state: EmergencyState): Promise<EmergencyState> {
    if (this.useCloud && db) {
      await setDoc(doc(db, `users/${this.uid}/settings/emergencyState`), state);
    } else {
      writeLocal(STORAGE_KEYS.emergencyState, state);
    }
    return state;
  }
}
