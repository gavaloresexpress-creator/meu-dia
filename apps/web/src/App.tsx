import React, { useEffect, useMemo, useState } from 'react';
import {
  AppUsageState,
  BlockRule,
  EmergencyConfig,
  EmergencyState,
  RoutineTask,
  evaluateBlockRule,
  getTodayKey,
  isTaskCompletedOnDate,
  isTaskScheduledForDate,
} from '@meu-dia/shared';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  AlertTriangle,
  CalendarCheck,
  Cloud,
  Database,
  Settings,
  Shield,
} from 'lucide-react';
import { auth, isFirebaseConfigured } from './services/firebase';
import { MeuDiaStore } from './services/dataService';
import {
  DEFAULT_EMERGENCY_CONFIG,
  createInitialEmergencyState,
} from './services/defaults';
import { RoutineSection } from './components/RoutineSection';
import { BlockRulesSection } from './components/BlockRulesSection';
import { SettingsSection } from './components/SettingsSection';
import { EmergencyModal } from './components/EmergencyModal';
import { LoginScreen } from './components/LoginScreen';

type Tab = 'rotina' | 'bloqueios' | 'config';

export const App: React.FC = () => {
  const [tab, setTab] = useState<Tab>('rotina');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showEmergency, setShowEmergency] = useState(false);

  const [uid, setUid] = useState<string>('local-user');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!isFirebaseConfigured);
  const [skipLogin, setSkipLogin] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [tasks, setTasks] = useState<RoutineTask[]>([]);
  const [rules, setRules] = useState<BlockRule[]>([]);
  const [usageMap, setUsageMap] = useState<Record<string, AppUsageState>>({});
  const [emergencyConfig, setEmergencyConfig] = useState<EmergencyConfig>(
    DEFAULT_EMERGENCY_CONFIG
  );
  const [emergencyState, setEmergencyState] = useState<EmergencyState>(
    createInitialEmergencyState
  );

  // Relógio de 1 segundo para atualizar contadores de sessão, cooldown e emergência
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Auth listener (se Firebase estiver configurado)
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    getRedirectResult(auth).catch((err) => {
      setAuthError((err as Error).message);
    });
    return onAuthStateChanged(auth, (user) => {
      if (user) {
        setUid(user.uid);
        setUserEmail(user.email);
        setSkipLogin(false);
      } else {
        setUid('local-user');
        setUserEmail(null);
      }
      setAuthReady(true);
    });
  }, []);

  const store = useMemo(() => new MeuDiaStore(uid), [uid]);

  useEffect(() => {
    return store.subscribe((data) => {
      if (data.tasks) setTasks(data.tasks);
      if (data.rules) setRules(data.rules);
      if (data.usageMap) setUsageMap(data.usageMap);
      if (data.emergencyConfig) setEmergencyConfig(data.emergencyConfig);
      if (data.emergencyState) setEmergencyState(data.emergencyState);
    });
  }, [store]);

  const handleSaveTask = async (task: RoutineTask) => {
    try {
      setSyncError(null);
      const next = await store.saveTask(task, tasks);
      setTasks(next);
    } catch (err) {
      setSyncError(`Erro ao salvar tarefa: ${(err as Error).message}`);
    }
  };

  const handleDeleteTask = async (id: string) => {
    try {
      setSyncError(null);
      const next = await store.deleteTask(id, tasks);
      setTasks(next);
    } catch (err) {
      setSyncError(`Erro ao excluir tarefa: ${(err as Error).message}`);
    }
  };

  const handleSaveRule = async (rule: BlockRule) => {
    try {
      setSyncError(null);
      const next = await store.saveRule(rule, rules);
      setRules(next);
    } catch (err) {
      setSyncError(`Erro ao salvar regra: ${(err as Error).message}`);
    }
  };

  const handleDeleteRule = async (id: string) => {
    try {
      setSyncError(null);
      const next = await store.deleteRule(id, rules);
      setRules(next);
    } catch (err) {
      setSyncError(`Erro ao excluir regra: ${(err as Error).message}`);
    }
  };

  const handleStartSession = async (ruleId: string) => {
    const todayKey = getTodayKey(new Date(nowMs));
    const current = usageMap[ruleId];
    const baseSeconds =
      current && current.date === todayKey ? current.usedTodaySeconds : 0;

    const updated: AppUsageState = {
      ruleId,
      date: todayKey,
      usedTodaySeconds: baseSeconds,
      activeSessionStartedAt: nowMs,
      lastSessionEndedAt: current?.lastSessionEndedAt ?? null,
    };
    const next = await store.saveUsage(updated, usageMap);
    setUsageMap(next);
  };

  const handleEndSession = async (ruleId: string) => {
    const todayKey = getTodayKey(new Date(nowMs));
    const current = usageMap[ruleId];
    if (!current || current.date !== todayKey || current.activeSessionStartedAt == null) {
      return;
    }
    const elapsedSec = Math.max(
      1,
      Math.floor((nowMs - current.activeSessionStartedAt) / 1000)
    );
    const updated: AppUsageState = {
      ruleId,
      date: todayKey,
      usedTodaySeconds: current.usedTodaySeconds + elapsedSec,
      activeSessionStartedAt: null,
      lastSessionEndedAt: nowMs,
    };
    const next = await store.saveUsage(updated, usageMap);
    setUsageMap(next);
  };

  // Encerra automaticamente sessões que atingiram o limite contínuo ou diário
  useEffect(() => {
    const todayKey = getTodayKey(new Date(nowMs));
    for (const rule of rules) {
      const usage = usageMap[rule.id];
      if (!usage || usage.date !== todayKey || usage.activeSessionStartedAt == null) {
        continue;
      }
      const evalResult = evaluateBlockRule({
        rule,
        tasks,
        usage,
        emergency: emergencyState,
        nowMs,
      });
      if (
        evalResult.reasonCode === 'SESSION_LIMIT_REACHED' ||
        evalResult.reasonCode === 'DAILY_LIMIT_REACHED'
      ) {
        void handleEndSession(rule.id);
      }
    }
  }, [nowMs, rules, usageMap, tasks, emergencyState]);

  const handleCompleteEmergencyUnlock = async () => {
    const todayKey = getTodayKey();
    const updated: EmergencyState = {
      date: todayKey,
      usesToday:
        (emergencyState.date === todayKey ? emergencyState.usesToday : 0) + 1,
      activeUnlockUntil:
        Date.now() + emergencyConfig.grantDurationMinutes * 60 * 1000,
    };
    const saved = await store.saveEmergencyState(updated);
    setEmergencyState(saved);
    setShowEmergency(false);
  };

  const handleSignInGoogle = async () => {
    if (!auth) return;
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
        await signInWithRedirect(auth, provider);
      } else {
        setAuthError((err as Error).message);
      }
    }
  };

  const handleSignInEmail = async (email: string, pass: string) => {
    if (!auth) return;
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (err) {
      setAuthError((err as Error).message);
    }
  };

  const handleSignUpEmail = async (email: string, pass: string) => {
    if (!auth) return;
    setAuthError(null);
    try {
      await createUserWithEmailAndPassword(auth, email, pass);
    } catch (err) {
      setAuthError((err as Error).message);
    }
  };

  if (!authReady) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <p className="muted">Carregando sua conta...</p>
      </div>
    );
  }

  if (uid === 'local-user' && !skipLogin) {
    return (
      <LoginScreen
        isFirebaseConfigured={isFirebaseConfigured}
        onSignInGoogle={handleSignInGoogle}
        onSignIn={handleSignInEmail}
        onSignUp={handleSignUpEmail}
        onContinueLocal={() => setSkipLogin(true)}
        authError={authError}
      />
    );
  }

  const today = new Date(nowMs);
  const todayKey = getTodayKey(today);
  const todayTasks = tasks.filter((t) => isTaskScheduledForDate(t, today));
  const completedToday = todayTasks.filter((t) =>
    isTaskCompletedOnDate(t, todayKey)
  ).length;
  const blockedCount = rules.filter(
    (r) =>
      evaluateBlockRule({
        rule: r,
        tasks,
        usage: usageMap[r.id],
        emergency: emergencyState,
        nowMs,
      }).isBlocked
  ).length;

  const isEmergencyUnlocked =
    emergencyState.date === todayKey &&
    emergencyState.activeUnlockUntil != null &&
    emergencyState.activeUnlockUntil > nowMs;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>
            <Shield size={24} color="#6366f1" />
            Meu Dia
          </h1>
          <p>Rotina, Disciplina e Controle Anti-Procrastinação</p>
        </div>

        <div className="topbar-actions">
          <span
            className={`badge ${
              isFirebaseConfigured && uid !== 'local-user' ? 'cloud' : 'local'
            }`}
          >
            {isFirebaseConfigured && uid !== 'local-user' ? (
              <>
                <Cloud size={14} /> Firebase Sincronizado
              </>
            ) : (
              <>
                <Database size={14} /> Modo Local
              </>
            )}
          </span>

          <button
            type="button"
            className="btn btn-danger"
            onClick={() => setShowEmergency(true)}
          >
            <AlertTriangle size={16} />
            Emergência ({emergencyConfig.countdownMinutes} min)
          </button>
        </div>
      </header>

      {syncError && (
        <div
          className="card"
          style={{
            borderColor: 'rgba(239, 68, 68, 0.5)',
            background: 'rgba(239, 68, 68, 0.12)',
            color: '#fca5a5',
            marginBottom: 16,
          }}
        >
          {syncError}
        </div>
      )}

      <section className="grid-summary">
        <div className="stat-card">
          <div className="label">Tarefas de Hoje</div>
          <div className="value">
            {completedToday} / {todayTasks.length}
          </div>
        </div>
        <div className="stat-card">
          <div className="label">Apps / Regras Bloqueadas Agora</div>
          <div className="value" style={{ color: blockedCount > 0 ? '#fca5a5' : '#6ee7b7' }}>
            {blockedCount} / {rules.length}
          </div>
        </div>
        <div className="stat-card">
          <div className="label">Emergências Usadas Hoje</div>
          <div className="value">
            {emergencyState.date === todayKey ? emergencyState.usesToday : 0} /{' '}
            {emergencyConfig.dailyLimit}
          </div>
        </div>
        <div className="stat-card">
          <div className="label">Status de Emergência</div>
          <div className="value" style={{ fontSize: '1.05rem', marginTop: 10 }}>
            {isEmergencyUnlocked
              ? `Liberado até ${new Date(
                  emergencyState.activeUnlockUntil!
                ).toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : 'Modo Foco Normal'}
          </div>
        </div>
      </section>

      <nav className="tabs">
        <button
          type="button"
          className={`tab-btn ${tab === 'rotina' ? 'active' : ''}`}
          onClick={() => setTab('rotina')}
        >
          <CalendarCheck size={17} />
          Minha Rotina
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'bloqueios' ? 'active' : ''}`}
          onClick={() => setTab('bloqueios')}
        >
          <Shield size={17} />
          Bloqueios & Cotas
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'config' ? 'active' : ''}`}
          onClick={() => setTab('config')}
        >
          <Settings size={17} />
          Configurações & Firebase
        </button>
      </nav>

      {tab === 'rotina' && (
        <RoutineSection
          tasks={tasks}
          onSaveTask={handleSaveTask}
          onDeleteTask={handleDeleteTask}
        />
      )}

      {tab === 'bloqueios' && (
        <BlockRulesSection
          rules={rules}
          tasks={tasks}
          usageMap={usageMap}
          emergencyState={emergencyState}
          nowMs={nowMs}
          onSaveRule={handleSaveRule}
          onDeleteRule={handleDeleteRule}
          onStartSession={handleStartSession}
          onEndSession={handleEndSession}
        />
      )}

      {tab === 'config' && (
        <SettingsSection
          emergencyConfig={emergencyConfig}
          onSaveEmergencyConfig={async (cfg) => {
            const saved = await store.saveEmergencyConfig(cfg);
            setEmergencyConfig(saved);
          }}
          userEmail={userEmail}
          authError={authError}
          onSignInGoogle={handleSignInGoogle}
          onSignIn={handleSignInEmail}
          onSignUp={handleSignUpEmail}
          onSignOut={async () => {
            if (!auth) return;
            await signOut(auth);
            setSkipLogin(false);
          }}
        />
      )}

      {showEmergency && (
        <EmergencyModal
          config={emergencyConfig}
          state={emergencyState}
          onCompleteUnlock={handleCompleteEmergencyUnlock}
          onClose={() => setShowEmergency(false)}
        />
      )}
    </div>
  );
};
