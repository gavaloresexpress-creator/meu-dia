import React, { useState } from 'react';
import { LogIn, Mail, Shield, UserPlus } from 'lucide-react';

interface LoginScreenProps {
  isFirebaseConfigured: boolean;
  onSignInGoogle: () => Promise<void>;
  onSignIn: (email: string, pass: string) => Promise<void>;
  onSignUp: (email: string, pass: string) => Promise<void>;
  onContinueLocal: () => void;
  authError: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  isFirebaseConfigured,
  onSignInGoogle,
  onSignIn,
  onSignUp,
  onContinueLocal,
  authError,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const runAuth = async (fn: () => Promise<void>) => {
    setLoading(true);
    try {
      await fn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 440,
          padding: 28,
          marginBottom: 0,
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              background: 'rgba(99, 102, 241, 0.16)',
              border: '1px solid rgba(99, 102, 241, 0.4)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
            }}
          >
            <Shield size={28} color="#818cf8" />
          </div>
          <h1 style={{ margin: 0, fontSize: '1.6rem' }}>Meu Dia</h1>
          <p className="muted" style={{ margin: '6px 0 0' }}>
            Entre para sincronizar sua rotina, bloqueios e metas entre o
            computador e o celular.
          </p>
        </div>

        {isFirebaseConfigured ? (
          <>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', padding: '12px 16px', fontSize: '0.96rem' }}
              disabled={loading}
              onClick={() => runAuth(onSignInGoogle)}
            >
              <LogIn size={18} />
              {loading ? 'Conectando...' : 'Entrar com Google'}
            </button>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                margin: '18px 0',
              }}
            >
              <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              <span className="muted" style={{ fontSize: '0.78rem' }}>
                ou entre com e-mail e senha
              </span>
              <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAuth(() => onSignIn(email, password));
              }}
            >
              <div className="field" style={{ marginBottom: 12 }}>
                <label>E-mail</label>
                <input
                  type="email"
                  placeholder="seuemail@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="field" style={{ marginBottom: 14 }}>
                <label>Senha</label>
                <input
                  type="password"
                  placeholder="Mínimo 6 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              {authError && (
                <p
                  style={{
                    color: '#fca5a5',
                    fontSize: '0.84rem',
                    margin: '0 0 12px',
                  }}
                >
                  {authError}
                </p>
              )}

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="submit"
                  className="btn btn-success"
                  style={{ flex: 1 }}
                  disabled={loading}
                >
                  <Mail size={16} />
                  Entrar
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ flex: 1 }}
                  disabled={loading}
                  onClick={() => runAuth(() => onSignUp(email, password))}
                >
                  <UserPlus size={16} />
                  Criar conta
                </button>
              </div>
            </form>

            <div style={{ marginTop: 18, textAlign: 'center' }}>
              <button
                type="button"
                className="btn"
                style={{
                  width: '100%',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  fontSize: '0.83rem',
                }}
                onClick={onContinueLocal}
              >
                Usar apenas neste aparelho (sem sincronizar)
              </button>
            </div>
          </>
        ) : (
          <div style={{ textAlign: 'center' }}>
            <p className="muted" style={{ marginBottom: 16 }}>
              O Firebase ainda não foi configurado neste ambiente (variáveis{' '}
              <code>VITE_FIREBASE_*</code> ausentes). Você pode usar o modo
              local ou configurar o Firebase na Vercel.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              onClick={onContinueLocal}
            >
              Continuar em Modo Local
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
