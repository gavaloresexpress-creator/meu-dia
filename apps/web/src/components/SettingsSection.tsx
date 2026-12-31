import React, { useState } from 'react';
import { EmergencyConfig } from '@meu-dia/shared';
import { Cloud, Database, Save } from 'lucide-react';
import { isFirebaseConfigured } from '../services/firebase';

interface SettingsSectionProps {
  emergencyConfig: EmergencyConfig;
  onSaveEmergencyConfig: (cfg: EmergencyConfig) => void;
  userEmail: string | null;
  onSignInGoogle: () => Promise<void>;
  onSignIn: (email: string, pass: string) => Promise<void>;
  onSignUp: (email: string, pass: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  authError: string | null;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  emergencyConfig,
  onSaveEmergencyConfig,
  userEmail,
  onSignInGoogle,
  onSignIn,
  onSignUp,
  onSignOut,
  authError,
}) => {
  const [countdownMinutes, setCountdownMinutes] = useState(
    String(emergencyConfig.countdownMinutes)
  );
  const [dailyLimit, setDailyLimit] = useState(String(emergencyConfig.dailyLimit));
  const [grantDurationMinutes, setGrantDurationMinutes] = useState(
    String(emergencyConfig.grantDurationMinutes)
  );
  const [savedMsg, setSavedMsg] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveEmergencyConfig({
      countdownMinutes: Math.max(1, Number(countdownMinutes) || 5),
      dailyLimit: Math.max(1, Number(dailyLimit) || 1),
      grantDurationMinutes: Math.max(1, Number(grantDurationMinutes) || 10),
    });
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 2500);
  };

  return (
    <div>
      <div className="card">
        <div className="card-header">
          <h2>Configurações da Emergência</h2>
        </div>

        <form onSubmit={handleSave}>
          <div className="form-grid">
            <div className="field">
              <label>Contagem regressiva obrigatória (minutos)</label>
              <input
                type="number"
                min={1}
                value={countdownMinutes}
                onChange={(e) => setCountdownMinutes(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Usos permitidos por dia</label>
              <input
                type="number"
                min={1}
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Tempo liberado após a contagem (minutos)</label>
              <input
                type="number"
                min={1}
                value={grantDurationMinutes}
                onChange={(e) => setGrantDurationMinutes(e.target.value)}
              />
            </div>
          </div>

          <div
            style={{
              marginTop: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <button type="submit" className="btn btn-primary">
              <Save size={16} />
              Salvar Configurações
            </button>
            {savedMsg && (
              <span style={{ color: '#34d399', fontSize: '0.88rem' }}>
                Configurações salvas!
              </span>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Sincronização Firebase (PC + Android)</h2>
          <span className={`badge ${isFirebaseConfigured ? 'cloud' : 'local'}`}>
            {isFirebaseConfigured ? <Cloud size={14} /> : <Database size={14} />}
            {isFirebaseConfigured
              ? 'Firebase Configurado'
              : 'Modo Local (Offline)'}
          </span>
        </div>

        {!isFirebaseConfigured ? (
          <div className="muted">
            <p>
              O app está rodando em <strong>Modo Local</strong> (salvando no
              navegador) para você já testar tudo.
            </p>
            <p>
              Para ativar a sincronização em tempo real com seu{' '}
              <strong>Firebase</strong>:
            </p>
            <ol style={{ paddingLeft: 18 }}>
              <li>
                Copie <code>apps/web/.env.example</code> para{' '}
                <code>apps/web/.env</code>.
              </li>
              <li>
                Preencha as chaves <code>VITE_FIREBASE_*</code> do seu projeto
                no Firebase Console.
              </li>
              <li>
                Ative <strong>Authentication (Email/Senha)</strong> e{' '}
                <strong>Cloud Firestore</strong> no Firebase.
              </li>
              <li>Reinicie o servidor de desenvolvimento.</li>
            </ol>
          </div>
        ) : userEmail ? (
          <div>
            <p className="muted">
              Conectado como: <strong>{userEmail}</strong>
            </p>
            <button type="button" className="btn" onClick={onSignOut}>
              Sair da conta
            </button>
          </div>
        ) : (
          <div>
            <p className="muted">
              Entre com sua conta Google ou e-mail para sincronizar tarefas e
              bloqueios entre Windows e Android.
            </p>
            <div style={{ marginBottom: 16 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={onSignInGoogle}
              >
                Entrar com Google
              </button>
            </div>
            <div className="form-grid" style={{ maxWidth: 520 }}>
              <div className="field">
                <label>E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Senha</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>
            {authError && (
              <p style={{ color: '#fca5a5', fontSize: '0.85rem' }}>{authError}</p>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onSignIn(email, password)}
              >
                Entrar
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => onSignUp(email, password)}
              >
                Criar conta
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
