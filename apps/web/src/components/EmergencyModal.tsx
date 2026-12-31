import React, { useEffect, useState } from 'react';
import { EmergencyConfig, EmergencyState } from '@meu-dia/shared';
import { AlertTriangle, ShieldOff, X } from 'lucide-react';

interface EmergencyModalProps {
  config: EmergencyConfig;
  state: EmergencyState;
  onCompleteUnlock: () => void;
  onClose: () => void;
}

export const EmergencyModal: React.FC<EmergencyModalProps> = ({
  config,
  state,
  onCompleteUnlock,
  onClose,
}) => {
  const totalSeconds = config.countdownMinutes * 60;
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);
  const [started, setStarted] = useState(false);

  const alreadyUsedToday = state.usesToday >= config.dailyLimit;

  useEffect(() => {
    if (!started || alreadyUsedToday) return;

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          onCompleteUnlock();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [started, alreadyUsedToday, onCompleteUnlock]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="modal-backdrop">
      <div className="modal-box">
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn"
            onClick={onClose}
            title="Cancelar e fechar"
          >
            <X size={16} />
          </button>
        </div>

        <AlertTriangle
          size={40}
          color="#fbbf24"
          style={{ margin: '4px auto 10px' }}
        />
        <h2 style={{ margin: '0 0 8px' }}>Desbloqueio de Emergência</h2>

        {alreadyUsedToday ? (
          <div>
            <p className="muted">
              Você já utilizou sua cota de <strong>{config.dailyLimit}</strong>{' '}
              emergência(s) hoje ({state.date}).
            </p>
            <p className="muted">
              O botão de emergência só será liberado novamente amanhã para evitar
              procrastinação.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 14 }}
              onClick={onClose}
            >
              Voltar para minhas tarefas
            </button>
          </div>
        ) : !started ? (
          <div>
            <p className="muted">
              Tem certeza que é uma emergência real? Você tem apenas{' '}
              <strong>{config.dailyLimit} uso por dia</strong>.
            </p>
            <p className="muted">
              Ao iniciar, você precisará aguardar{' '}
              <strong>{config.countdownMinutes} minutos</strong> nesta tela sem
              fechar. Se sair, a contagem será cancelada.
            </p>
            <div
              style={{
                display: 'flex',
                gap: 10,
                justifyContent: 'center',
                marginTop: 20,
              }}
            >
              <button type="button" className="btn" onClick={onClose}>
                Desistir (manter foco)
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setStarted(true)}
              >
                <ShieldOff size={16} />
                Iniciar contagem de {config.countdownMinutes} min
              </button>
            </div>
          </div>
        ) : (
          <div>
            <p className="muted">
              Aguarde o fim da contagem regressiva sem fechar esta janela.
              Quando terminar, os apps serão liberados por{' '}
              <strong>{config.grantDurationMinutes} minutos</strong>.
            </p>
            <div className="countdown-big">
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </div>
            <button type="button" className="btn" onClick={onClose}>
              Cancelar emergência e voltar ao foco
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
