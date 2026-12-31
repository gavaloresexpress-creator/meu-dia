import React, { useState } from 'react';
import {
  RoutineTask,
  TaskCategory,
  TaskRecurrence,
  getTodayKey,
  isTaskCompletedOnDate,
  isTaskScheduledForDate,
} from '@meu-dia/shared';
import { Check, Lock, Plus, Trash2 } from 'lucide-react';
import { CATEGORY_META } from '../services/defaults';

interface RoutineSectionProps {
  tasks: RoutineTask[];
  onSaveTask: (task: RoutineTask) => void;
  onDeleteTask: (id: string) => void;
}

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const RoutineSection: React.FC<RoutineSectionProps> = ({
  tasks,
  onSaveTask,
  onDeleteTask,
}) => {
  const today = new Date();
  const todayKey = getTodayKey(today);

  const [filterCat, setFilterCat] = useState<TaskCategory | 'todas'>('todas');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TaskCategory>('exercicios');
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('diaria');
  const [time, setTime] = useState('');
  const [date, setDate] = useState(todayKey);
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [requiredForUnlock, setRequiredForUnlock] = useState(true);

  const todayTasks = tasks
    .filter((t) => isTaskScheduledForDate(t, today))
    .filter((t) => (filterCat === 'todas' ? true : t.category === filterCat))
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const newTask: RoutineTask = {
      id: `task-${Date.now()}`,
      title: title.trim(),
      category,
      recurrence,
      time: time || undefined,
      date: recurrence === 'unica' ? date : undefined,
      weekdays: recurrence === 'semanal' ? weekdays : undefined,
      requiredForUnlock,
      completedDates: [],
      createdAt: Date.now(),
    };

    onSaveTask(newTask);
    setTitle('');
    setTime('');
  };

  const toggleTask = (task: RoutineTask) => {
    const done = isTaskCompletedOnDate(task, todayKey);
    const completedDates = done
      ? task.completedDates.filter((d) => d !== todayKey)
      : [...task.completedDates, todayKey];
    onSaveTask({ ...task, completedDates });
  };

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  return (
    <div>
      <div className="card">
        <div className="card-header">
          <h2>Nova Tarefa, Oração, Evento ou Compromisso</h2>
        </div>

        <form onSubmit={handleCreate}>
          <div className="form-grid">
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label>Descrição</label>
              <input
                type="text"
                placeholder="Ex: Terço, Treino de força, Estudar TypeScript, Pagar conta..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label>Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
              >
                {Object.entries(CATEGORY_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Frequência</label>
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
              >
                <option value="diaria">Todos os dias</option>
                <option value="semanal">Dias específicos da semana</option>
                <option value="unica">Data única (Evento / Compromisso)</option>
              </select>
            </div>

            <div className="field">
              <label>Horário (opcional)</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>

            {recurrence === 'unica' && (
              <div className="field">
                <label>Data</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
            )}
          </div>

          {recurrence === 'semanal' && (
            <div style={{ marginTop: 12 }}>
              <div className="muted" style={{ marginBottom: 6 }}>
                Dias da semana:
              </div>
              <div className="pill-group">
                {WEEKDAY_LABELS.map((label, idx) => (
                  <button
                    type="button"
                    key={label}
                    className={`pill ${weekdays.includes(idx) ? 'active' : ''}`}
                    onClick={() => toggleWeekday(idx)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 16,
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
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
                checked={requiredForUnlock}
                onChange={(e) => setRequiredForUnlock(e.target.checked)}
              />
              <Lock size={15} />
              Obrigatória para liberar apps bloqueados
            </label>

            <button type="submit" className="btn btn-primary">
              <Plus size={16} />
              Adicionar à rotina
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Rotina de Hoje ({todayKey})</h2>
          <div className="pill-group">
            <button
              className={`pill ${filterCat === 'todas' ? 'active' : ''}`}
              onClick={() => setFilterCat('todas')}
            >
              Todas
            </button>
            {Object.entries(CATEGORY_META).map(([key, meta]) => (
              <button
                key={key}
                className={`pill ${filterCat === key ? 'active' : ''}`}
                onClick={() => setFilterCat(key as TaskCategory)}
              >
                {meta.label}
              </button>
            ))}
          </div>
        </div>

        <div className="task-list">
          {todayTasks.length === 0 && (
            <p className="muted">Nenhuma tarefa agendada para este filtro hoje.</p>
          )}
          {todayTasks.map((task) => {
            const done = isTaskCompletedOnDate(task, todayKey);
            const cat = CATEGORY_META[task.category];
            return (
              <div key={task.id} className={`task-item ${done ? 'done' : ''}`}>
                <div className="task-left">
                  <button
                    type="button"
                    className={`task-check ${done ? 'checked' : ''}`}
                    onClick={() => toggleTask(task)}
                    title={done ? 'Desmarcar' : 'Concluir tarefa'}
                  >
                    {done && <Check size={14} />}
                  </button>
                  <div>
                    <div className="task-title">{task.title}</div>
                    <div className="task-meta">
                      <span
                        style={{
                          color: cat.color,
                          background: cat.bg,
                          padding: '1px 8px',
                          borderRadius: 999,
                          fontWeight: 600,
                        }}
                      >
                        {cat.label}
                      </span>
                      {task.time && <span>Horário: {task.time}</span>}
                      {task.requiredForUnlock && (
                        <span style={{ color: '#fbbf24' }}>
                          • Trava apps até concluir
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn"
                  onClick={() => onDeleteTask(task.id)}
                  title="Excluir"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
