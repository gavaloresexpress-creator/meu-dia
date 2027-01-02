import React, { useState } from 'react';
import {
  RoutineTask,
  TaskCategory,
  TaskRecurrence,
  getTodayKey,
  isTaskCompletedOnDate,
  isTaskScheduledForDate,
} from '@meu-dia/shared';
import { Calendar, Check, Lock, Plus, Trash2 } from 'lucide-react';
import { CATEGORY_META } from '../services/defaults';

interface RoutineSectionProps {
  tasks: RoutineTask[];
  onSaveTask: (task: RoutineTask) => void;
  onDeleteTask: (id: string) => void;
}

type ViewMode = 'dia' | 'semana' | 'todas';

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function parseLocalDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatDayHeading(date: Date, todayKey: string): string {
  const key = getTodayKey(date);
  const weekday = WEEKDAY_LABELS[date.getDay()];
  const formatted = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
  if (key === todayKey) return `Hoje — ${weekday} (${formatted})`;
  return `${weekday} (${formatted})`;
}

export const RoutineSection: React.FC<RoutineSectionProps> = ({
  tasks,
  onSaveTask,
  onDeleteTask,
}) => {
  const today = new Date();
  const todayKey = getTodayKey(today);

  const [viewMode, setViewMode] = useState<ViewMode>('dia');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [filterCat, setFilterCat] = useState<TaskCategory | 'todas'>('todas');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TaskCategory>('exercicios');
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('diaria');
  const [time, setTime] = useState('');
  const [date, setDate] = useState(todayKey);
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [requiredForUnlock, setRequiredForUnlock] = useState(true);

  const selectedDate = parseLocalDate(selectedDateKey);

  const filterAndSort = (list: RoutineTask[]) =>
    list
      .filter((t) => (filterCat === 'todas' ? true : t.category === filterCat))
      .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));

  const dayTasks = filterAndSort(
    tasks.filter((t) => isTaskScheduledForDate(t, selectedDate))
  );

  const next7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const key = getTodayKey(d);
    return {
      date: d,
      key,
      items: filterAndSort(tasks.filter((t) => isTaskScheduledForDate(t, d))),
    };
  });

  const allTasksSorted = filterAndSort(tasks);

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

  const toggleTask = (task: RoutineTask, targetDateKey: string) => {
    const done = isTaskCompletedOnDate(task, targetDateKey);
    const completedDates = done
      ? task.completedDates.filter((d) => d !== targetDateKey)
      : [...task.completedDates, targetDateKey];
    onSaveTask({ ...task, completedDates });
  };

  const formatRecurrenceLabel = (task: RoutineTask): string => {
    if (task.recurrence === 'diaria') return 'Todos os dias';
    if (task.recurrence === 'semanal') {
      const days = (task.weekdays ?? []).map((d) => WEEKDAY_LABELS[d]).join(', ');
      return days ? `Semanal: ${days}` : 'Semanal';
    }
    return task.date ? `Data: ${task.date}` : 'Data única';
  };

  const renderTaskRow = (task: RoutineTask, dateKeyForCheck?: string) => {
    const checkKey = dateKeyForCheck ?? todayKey;
    const done = isTaskCompletedOnDate(task, checkKey);
    const cat = CATEGORY_META[task.category];
    return (
      <div key={`${task.id}-${checkKey}`} className={`task-item ${done ? 'done' : ''}`}>
        <div className="task-left">
          {dateKeyForCheck ? (
            <button
              type="button"
              className={`task-check ${done ? 'checked' : ''}`}
              onClick={() => toggleTask(task, checkKey)}
              title={done ? 'Desmarcar' : 'Concluir tarefa'}
            >
              {done && <Check size={14} />}
            </button>
          ) : null}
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
              <span>{formatRecurrenceLabel(task)}</span>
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
            <div className="field field-wide">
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
          <h2>
            {viewMode === 'dia' &&
              `Agenda: ${formatDayHeading(selectedDate, todayKey)}`}
            {viewMode === 'semana' && 'Próximos 7 dias'}
            {viewMode === 'todas' && `Todas as Tarefas & Eventos (${allTasksSorted.length})`}
          </h2>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div className="pill-group">
              <button
                type="button"
                className={`pill ${viewMode === 'dia' ? 'active' : ''}`}
                onClick={() => setViewMode('dia')}
              >
                Por Dia
              </button>
              <button
                type="button"
                className={`pill ${viewMode === 'semana' ? 'active' : ''}`}
                onClick={() => setViewMode('semana')}
              >
                Próximos 7 dias
              </button>
              <button
                type="button"
                className={`pill ${viewMode === 'todas' ? 'active' : ''}`}
                onClick={() => setViewMode('todas')}
              >
                Todas cadastradas
              </button>
            </div>

            {viewMode === 'dia' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={15} color="#94a3b8" />
                <input
                  type="date"
                  value={selectedDateKey}
                  onChange={(e) => setSelectedDateKey(e.target.value || todayKey)}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '5px 9px',
                    fontSize: '0.85rem',
                  }}
                />
                {selectedDateKey !== todayKey && (
                  <button
                    type="button"
                    className="pill"
                    onClick={() => setSelectedDateKey(todayKey)}
                  >
                    Ir para Hoje
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="pill-group" style={{ marginBottom: 14 }}>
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

        {viewMode === 'dia' && (
          <div className="task-list">
            {dayTasks.length === 0 && (
              <p className="muted">
                Nenhuma tarefa ou evento agendado para este dia neste filtro.
              </p>
            )}
            {dayTasks.map((task) => renderTaskRow(task, selectedDateKey))}
          </div>
        )}

        {viewMode === 'semana' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {next7Days.map((day) => (
              <div key={day.key}>
                <div
                  style={{
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    color: day.key === todayKey ? '#818cf8' : 'var(--text)',
                    marginBottom: 8,
                  }}
                >
                  {formatDayHeading(day.date, todayKey)}
                </div>
                <div className="task-list">
                  {day.items.length === 0 ? (
                    <p className="muted" style={{ margin: '2px 0 4px' }}>
                      Sem tarefas agendadas.
                    </p>
                  ) : (
                    day.items.map((task) => renderTaskRow(task, day.key))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {viewMode === 'todas' && (
          <div className="task-list">
            {allTasksSorted.length === 0 && (
              <p className="muted">Nenhuma tarefa cadastrada neste filtro.</p>
            )}
            {allTasksSorted.map((task) => renderTaskRow(task))}
          </div>
        )}
      </div>
    </div>
  );
};
