import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  BlockRule,
  EmergencyConfig,
  EmergencyState,
  RoutineTask,
  getTodayKey,
  isTaskCompletedOnDate,
  isTaskScheduledForDate,
} from '@meu-dia/shared';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './services/firebase';
import {
  InstalledApp,
  PermissionStatus,
  nativeBlocker,
} from './services/nativeBlocker';
import { AppPickerModal } from './components/AppPickerModal';

const DEFAULT_EM_CFG: EmergencyConfig = {
  countdownMinutes: 5,
  dailyLimit: 1,
  grantDurationMinutes: 10,
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isFirebaseConfigured);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [tasks, setTasks] = useState<RoutineTask[]>([]);
  const [rules, setRules] = useState<BlockRule[]>([]);
  const [emergencyConfig, setEmergencyConfig] =
    useState<EmergencyConfig>(DEFAULT_EM_CFG);
  const [emergencyState, setEmergencyState] = useState<EmergencyState>({
    date: getTodayKey(),
    usesToday: 0,
    activeUnlockUntil: null,
  });

  const [permissions, setPermissions] = useState<PermissionStatus>({
    accessibility: false,
    overlay: false,
    usageStats: false,
    deviceAdmin: false,
  });
  const [antiTamper, setAntiTamper] = useState(true);
  const [installedApps, setInstalledApps] = useState<InstalledApp[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);

  const refreshPermissions = useCallback(async () => {
    const status = await nativeBlocker.getPermissionStatus();
    setPermissions(status);
  }, []);

  useEffect(() => {
    void refreshPermissions();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshPermissions();
      }
    });
    return () => sub.remove();
  }, [refreshPermissions]);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  // Sincronização em tempo real com o mesmo Firestore do Painel Web
  useEffect(() => {
    if (!db || !user) return;
    const base = `users/${user.uid}`;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(collection(db, `${base}/tasks`), (snap) => {
        setTasks(snap.docs.map((d) => d.data() as RoutineTask));
      })
    );
    unsubs.push(
      onSnapshot(collection(db, `${base}/blockRules`), (snap) => {
        setRules(snap.docs.map((d) => d.data() as BlockRule));
      })
    );
    unsubs.push(
      onSnapshot(doc(db, `${base}/settings/emergencyConfig`), (snap) => {
        if (snap.exists()) {
          setEmergencyConfig(snap.data() as EmergencyConfig);
        }
      })
    );
    unsubs.push(
      onSnapshot(doc(db, `${base}/settings/emergencyState`), (snap) => {
        if (snap.exists()) {
          setEmergencyState(snap.data() as EmergencyState);
        }
      })
    );

    return () => unsubs.forEach((u) => u());
  }, [user]);

  // Sempre que tarefas/regras/emergência mudam na nuvem, salva offline no módulo nativo Kotlin
  useEffect(() => {
    void nativeBlocker.syncState({
      tasks,
      rules,
      emergencyConfig,
      emergencyState,
    });
  }, [tasks, rules, emergencyConfig, emergencyState]);

  useEffect(() => {
    void nativeBlocker.setAntiTamper(antiTamper);
  }, [antiTamper]);

  const toggleTask = async (task: RoutineTask) => {
    if (!db || !user) return;
    const todayKey = getTodayKey();
    const done = isTaskCompletedOnDate(task, todayKey);
    const completedDates = done
      ? task.completedDates.filter((d) => d !== todayKey)
      : [...task.completedDates, todayKey];
    await setDoc(doc(db, `users/${user.uid}/tasks/${task.id}`), {
      ...task,
      completedDates,
    });
  };

  const openAppPicker = async () => {
    const apps = await nativeBlocker.getInstalledApps();
    setInstalledApps(apps);
    setPickerVisible(true);
  };

  const createQuickRuleForApp = async (selected: InstalledApp) => {
    setPickerVisible(false);
    if (!db || !user) return;
    const rule: BlockRule = {
      id: `rule-${Date.now()}`,
      name: selected.name,
      platform: 'android',
      identifiers: {
        androidPackage: selected.packageName,
      },
      enabled: true,
      requireTasksCompleted: true,
      requiredCategories: [],
      quotas: {
        dailyLimitMinutes: 30,
        maxSessionMinutes: 5,
        cooldownMinutes: 40,
      },
      createdAt: Date.now(),
    };
    await setDoc(doc(db, `users/${user.uid}/blockRules/${rule.id}`), rule);
  };

  if (!authReady) {
    return (
      <SafeAreaView style={styles.center}>
        <StatusBar style="light" />
        <Text style={styles.muted}>Carregando Meu Dia...</Text>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.center}>
        <StatusBar style="light" />
        <View style={styles.loginCard}>
          <Text style={styles.title}>Meu Dia (Android)</Text>
          <Text style={styles.muted}>
            Entre com a mesma conta do painel web para sincronizar seus bloqueios
            e tarefas.
          </Text>

          {!isFirebaseConfigured ? (
            <Text style={styles.errorText}>
              Configure as variáveis EXPO_PUBLIC_FIREBASE_* no arquivo .env antes
              de gerar o APK.
            </Text>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder="E-mail"
                placeholderTextColor="#64748b"
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
              <TextInput
                style={styles.input}
                placeholder="Senha"
                placeholderTextColor="#64748b"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
              {authError && <Text style={styles.errorText}>{authError}</Text>}
              <View style={styles.rowGap}>
                <TouchableOpacity
                  style={styles.btnPrimary}
                  onPress={async () => {
                    if (!auth) return;
                    setAuthError(null);
                    try {
                      await signInWithEmailAndPassword(auth, email, password);
                    } catch (e) {
                      setAuthError((e as Error).message);
                    }
                  }}
                >
                  <Text style={styles.btnText}>Entrar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.btnSecondary}
                  onPress={async () => {
                    if (!auth) return;
                    setAuthError(null);
                    try {
                      await createUserWithEmailAndPassword(
                        auth,
                        email,
                        password
                      );
                    } catch (e) {
                      setAuthError((e as Error).message);
                    }
                  }}
                >
                  <Text style={styles.btnText}>Criar conta</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const today = new Date();
  const todayKey = getTodayKey(today);
  const todayTasks = tasks.filter((t) => isTaskScheduledForDate(t, today));

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.topRow}>
          <View>
            <Text style={styles.title}>Meu Dia Bloqueador</Text>
            <Text style={styles.muted}>{user.email}</Text>
          </View>
          <TouchableOpacity
            style={styles.btnSecondary}
            onPress={() => auth && signOut(auth)}
          >
            <Text style={styles.btnText}>Sair</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>1. Permissões do Bloqueador</Text>
          <Text style={styles.muted}>
            Ative as 4 permissões abaixo para o bloqueio funcionar e impedir
            burlas:
          </Text>

          <PermissionRow
            label="Serviço de Acessibilidade (detecta apps)"
            active={permissions.accessibility}
            onPress={() => nativeBlocker.openAccessibilitySettings()}
          />
          <PermissionRow
            label="Sobrepor a outros apps (tela de bloqueio)"
            active={permissions.overlay}
            onPress={() => nativeBlocker.openOverlaySettings()}
          />
          <PermissionRow
            label="Acesso ao uso de apps"
            active={permissions.usageStats}
            onPress={() => nativeBlocker.openUsageAccessSettings()}
          />
          <PermissionRow
            label="Admin do dispositivo (impede desinstalar)"
            active={permissions.deviceAdmin}
            onPress={() => nativeBlocker.requestDeviceAdmin()}
          />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              Bloquear Configurações (anti-burla)
            </Text>
            <Switch value={antiTamper} onValueChange={setAntiTamper} />
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.topRow}>
            <Text style={styles.cardTitle}>2. Apps Bloqueados ({rules.length})</Text>
            <TouchableOpacity style={styles.btnPrimary} onPress={openAppPicker}>
              <Text style={styles.btnText}>+ Escolher App</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.muted}>
            Todas as cotas (2h/dia, 5 min seguidos, intervalo de 40 min) são
            sincronizadas automaticamente com o site!
          </Text>

          {rules.map((r) => (
            <View key={r.id} style={styles.itemRow}>
              <Text style={styles.itemTitle}>{r.name}</Text>
              <Text style={styles.muted}>
                {r.identifiers.androidPackage || 'Sem pacote Android vinculado'}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>3. Tarefas de Hoje ({todayTasks.length})</Text>
          {todayTasks.map((t) => {
            const done = isTaskCompletedOnDate(t, todayKey);
            return (
              <TouchableOpacity
                key={t.id}
                style={styles.itemRow}
                onPress={() => toggleTask(t)}
              >
                <Text
                  style={[
                    styles.itemTitle,
                    done && { textDecorationLine: 'line-through', opacity: 0.6 },
                  ]}
                >
                  {done ? '✓ ' : '○ '}
                  {t.title}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <AppPickerModal
        visible={pickerVisible}
        apps={installedApps}
        onSelect={createQuickRuleForApp}
        onClose={() => setPickerVisible(false)}
      />
    </SafeAreaView>
  );
}

const PermissionRow: React.FC<{
  label: string;
  active: boolean;
  onPress: () => void;
}> = ({ label, active, onPress }) => (
  <TouchableOpacity style={styles.permRow} onPress={onPress}>
    <Text style={styles.permLabel}>{label}</Text>
    <Text style={[styles.permBadge, active ? styles.permOk : styles.permWait]}>
      {active ? 'Ativo' : 'Ativar'}
    </Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b0f17' },
  scroll: { padding: 16, paddingBottom: 40 },
  center: {
    flex: 1,
    backgroundColor: '#0b0f17',
    justifyContent: 'center',
    padding: 20,
  },
  loginCard: {
    backgroundColor: '#172030',
    borderRadius: 16,
    padding: 22,
    borderWidth: 1,
    borderColor: '#263248',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: { color: '#f1f5f9', fontSize: 20, fontWeight: '800' },
  muted: { color: '#94a3b8', fontSize: 13, marginTop: 4 },
  card: {
    backgroundColor: '#172030',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#263248',
    marginBottom: 14,
  },
  cardTitle: { color: '#f1f5f9', fontSize: 16, fontWeight: '700' },
  input: {
    backgroundColor: '#131a27',
    borderColor: '#263248',
    borderWidth: 1,
    borderRadius: 10,
    color: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
  },
  rowGap: { flexDirection: 'row', gap: 10, marginTop: 14 },
  btnPrimary: {
    backgroundColor: '#6366f1',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnSecondary: {
    backgroundColor: '#131a27',
    borderWidth: 1,
    borderColor: '#263248',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  errorText: { color: '#fca5a5', marginTop: 10, fontSize: 13 },
  permRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#263248',
  },
  permLabel: { color: '#e2e8f0', fontSize: 13, flex: 1, paddingRight: 8 },
  permBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 12,
    fontWeight: '700',
  },
  permOk: { backgroundColor: 'rgba(16,185,129,0.2)', color: '#6ee7b7' },
  permWait: { backgroundColor: 'rgba(245,158,11,0.2)', color: '#fbbf24' },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  switchLabel: { color: '#f1f5f9', fontSize: 13, fontWeight: '600' },
  itemRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#263248',
  },
  itemTitle: { color: '#f1f5f9', fontSize: 14, fontWeight: '600' },
});
