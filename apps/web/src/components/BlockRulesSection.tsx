import React, { useState } from 'react';
import {
  AppUsageState,
  BlockRule,
  EmergencyState,
  RoutineTask,
  TargetPlatform,
  TaskCategory,
  evaluateBlockRule,
  getTodayKey,
} from '@meu-dia/shared';
import {
  Clock,
  Lock,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { CATEGORY_META } from '../services/defaults';

interface BlockRulesSectionProps {
  rules: BlockRule[];
  tasks: RoutineTask[];
  usageMap: Record<string, AppUsageState>;
  emergencyState: EmergencyState;
  nowMs: number;
  onSaveRule: (rule: BlockRule) => void;
  onDeleteRule: (id: string) => void;
  onStartSession: (ruleId: string) => void;
  onEndSession: (ruleId: string) => void;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export const BlockRulesSection: React.FC<BlockRulesSectionProps> = ({
  rules,
  tasks,
  usageMap,
  emergencyState,
  nowMs,
  onSaveRule,
  onDeleteRule,
  onStartSession,
  onEndSession,
}) => {
  const todayKey = getTodayKey(new Date(nowMs));

  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<TargetPlatform>('ambos');
  const [windowsProcess, setWindowsProcess] = useState('');
  const [androidPackage, setAndroidPackage] = useState('');
  const [webDomains, setWebDomains] = useState('');

  const [requireTasksCompleted, setRequireTasksCompleted] = useState(true);
  const [requiredCategories, setRequiredCategories] = useState<TaskCategory[]>([]);

  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('18:00');

  const [dailyLimitMinutes, setDailyLimitMinutes] = useState<string>('30');
  const [maxSessionMinutes, setMaxSessionMinutes] = useState<string>('5');
  const [cooldownMinutes, setCooldownMinutes] = useState<string>('40');

  const toggleReqCategory = (cat: TaskCategory) => {
    setRequiredCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const parseOptNum = (val: string): number | null => {
      const n = Number(val);
      return val.trim() !== '' && !Number.isNaN(n) && n > 0 ? n : null;
    };

    const newRule: BlockRule = {
      id: `rule-${Date.now()}`,
      name: name.trim(),
      platform,
      identifiers: {
        windowsProcess: windowsProcess.trim() || undefined,
        androidPackage: androidPackage.trim() || undefined,
        webDomains: webDomains
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      },
      enabled: true,
      requireTasksCompleted,
      requiredCategories,
      blockedSchedule: {
        enabled: scheduleEnabled,
        startTime,
        endTime,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
      },
      quotas: {
        dailyLimitMinutes: parseOptNum(dailyLimitMinutes),
        maxSessionMinutes: parseOptNum(maxSessionMinutes),
        cooldownMinutes: parseOptNum(cooldownMinutes),
      },
      createdAt: Date.now(),
    };

    onSaveRule(newRule);
    setName('');
    setWindowsProcess('');
    setAndroidPackage('');
    setWebDomains('');
  };

  return (
    <div>
      <div className="card">
        <div className="card-header">
          <h2>Nova Regra de Bloqueio e Cota de Uso</h2>
        </div>

        <form onSubmit={handleCreateRule}>
          <div className="form-grid">
            <div className="field">
              <label>Nome do App / Grupo</label>
              <input
                type="text"
                placeholder="Ex: Instagram, Jogos, YouTube"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label>Plataforma</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as TargetPlatform)}
              >
                <option value="ambos">Windows + Android</option>
                <option value="windows">Somente Windows (PC)</option>
                <option value="android">Somente Android (Celular)</option>
              </select>
            </div>

            <div className="field">
              <label>Processo Windows (.exe)</label>
              <input
                type="text"
                placeholder="Ex: steam.exe, discord.exe"
                value={windowsProcess}
                onChange={(e) => setWindowsProcess(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Pacote Android</label>
              <input
                type="text"
                placeholder="Ex: com.instagram.android"
                value={androidPackage}
                onChange={(e) => setAndroidPackage(e.target.value)}
              />
            </div>

            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label>Domínios Web (separados por vírgula)</label>
              <input
                type="text"
                placeholder="Ex: instagram.com, youtube.com, x.com"
                value={webDomains}
                onChange={(e) => setWebDomains(e.target.value)}
              />
            </div>
          </div>

          <h3 style={{ fontSize: '0.95rem', margin: '18px 0 10px' }}>
            Cotas Personalizadas (deixe vazio para sem limite)
          </h3>
          <div className="form-grid">
            <div className="field">
              <label>Limite diário total (minutos)</label>
              <input
                type="number"
                min={1}
                placeholder="Ex: 120 (2h) ou 30"
                value={dailyLimitMinutes}
                onChange={(e) => setDailyLimitMinutes(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Máximo por sessão contínua (min)</label>
              <input
                type="number"
                min={1}
                placeholder="Ex: 5 min seguidos"
                value={maxSessionMinutes}
                onChange={(e) => setMaxSessionMinutes(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Intervalo obrigatório entre usos (min)</label>
              <input
                type="number"
                min={1}
                placeholder="Ex: 40 min de pausa"
                value={cooldownMinutes}
                onChange={(e) => setCooldownMinutes(e.target.value)}
              />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                fontSize: '0.9rem',
              }}
            >
              <input
                type="checkbox"
                checked={requireTasksCompleted}
                onChange={(e) => setRequireTasksCompleted(e.target.checked)}
              />
              <Lock size={15} />
              Bloquear até concluir tarefas obrigatórias do dia
            </label>

            {requireTasksCompleted && (
              <div style={{ marginTop: 8 }}>
                <span className="muted">
                  Filtrar categorias (nenhuma marcada = exige todas as obrigatórias):
                </span>
                <div className="pill-group" style={{ marginTop: 6 }}>
                  {Object.entries(CATEGORY_META).map(([key, meta]) => (
                    <button
                      type="button"
                      key={key}
                      className={`pill ${
                        requiredCategories.includes(key as TaskCategory)
                          ? 'active'
                          : ''
                      }`}
                      onClick={() => toggleReqCategory(key as TaskCategory)}
                    >
                      {meta.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ marginTop: 14 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
                fontSize: '0.9rem',
              }}
            >
              <input
                type="checkbox"
                checked={scheduleEnabled}
                onChange={(e) => setScheduleEnabled(e.target.checked)}
              />
              <Clock size={15} />
              Bloquear também em janela de horário fixa
            </label>

            {scheduleEnabled && (
              <div className="form-grid" style={{ marginTop: 8, maxWidth: 360 }}>
                <div className="field">
                  <label>Início do bloqueio</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Fim do bloqueio</label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary">
              <Plus size={16} />
              Salvar Regra de Bloqueio
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Regras Ativas & Estado em Tempo Real</h2>
        </div>

        {rules.length === 0 && (
          <p className="muted">Nenhuma regra cadastrada ainda.</p>
        )}

        {rules.map((rule) => {
          const usage = usageMap[rule.id];
          const evaluation = evaluateBlockRule({
            rule,
            tasks,
            usage,
            emergency: emergencyState,
            nowMs,
          });
          const isSessionRunning =
            usage?.date === todayKey && usage?.activeSessionStartedAt != null;

          return (
            <div key={rule.id} className="rule-card">
              <div className="rule-top">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <strong style={{ fontSize: '1.05rem' }}>{rule.name}</strong>
                    <span className="badge">{rule.platform.toUpperCase()}</span>
                  </div>
                  <div className="muted" style={{ marginTop: 4 }}>
                    {rule.identifiers.windowsProcess &&
                      `Win: ${rule.identifiers.windowsProcess}  `}
                    {rule.identifiers.androidPackage &&
                      `Android: ${rule.identifiers.androidPackage}  `}
                    {rule.identifiers.webDomains &&
                      rule.identifiers.webDomains.length > 0 &&
                      `Web: ${rule.identifiers.webDomains.join(', ')}`}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    className={`status-chip ${
                      evaluation.isBlocked ? 'blocked' : 'allowed'
                    }`}
                  >
                    {evaluation.isBlocked ? (
                      <ShieldAlert size={14} />
                    ) : (
                      <ShieldCheck size={14} />
                    )}
                    {evaluation.reasonLabel}
                  </span>

                  <button
                    type="button"
                    className="btn"
                    onClick={() => onSaveRule({ ...rule, enabled: !rule.enabled })}
                  >
                    {rule.enabled ? 'Desativar' : 'Ativar'}
                  </button>

                  <button
                    type="button"
                    className="btn"
                    onClick={() => onDeleteRule(rule.id)}
                    title="Excluir regra"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <div className="quota-chips">
                {rule.quotas.dailyLimitMinutes !== null && (
                  <span className="quota-chip">
                    Diário: {rule.quotas.dailyLimitMinutes} min (restam{' '}
                    {formatSec(evaluation.remainingDailySeconds ?? 0)})
                  </span>
                )}
                {rule.quotas.maxSessionMinutes !== null && (
                  <span className="quota-chip">
                    Sessão máx: {rule.quotas.maxSessionMinutes} min
                    {isSessionRunning &&
                      evaluation.remainingSessionSeconds !== null &&
                      ` (restam ${formatSec(evaluation.remainingSessionSeconds)})`}
                  </span>
                )}
                {rule.quotas.cooldownMinutes !== null && (
                  <span className="quota-chip">
                    Intervalo: {rule.quotas.cooldownMinutes} min
                    {evaluation.cooldownRemainingSeconds !== null &&
                      ` (faltam ${formatSec(evaluation.cooldownRemainingSeconds)})`}
                  </span>
                )}
              </div>

              <div
                style={{
                  marginTop: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                {!isSessionRunning ? (
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={evaluation.isBlocked}
                    onClick={() => onStartSession(rule.id)}
                  >
                    <Play size={14} />
                    Simular abertura do app
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => onEndSession(rule.id)}
                  >
                    <Pause size={14} />
                    Encerrar sessão (inicia intervalo)
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
