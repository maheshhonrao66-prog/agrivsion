import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Calendar as CalendarIcon, PlusCircle, CheckCircle2, Clock, 
  Trash2, AlertCircle, Droplets, FlaskConical, Stethoscope, 
  Sparkles, Check, ChevronRight, X, Sprout, RefreshCw,
  Layers, ArrowRight
} from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useLanguage } from '../context/LanguageContext';
import { farmService } from '../services/api';
import LoadingSpinner from '../components/LoadingSpinner';

const CATEGORIES = [
  { id: 'all', label: 'All Operations', emoji: '📋' },
  { id: 'irrigation', label: 'Irrigation', emoji: '💧' },
  { id: 'fertilizer', label: 'Fertilizer', emoji: '🧪' },
  { id: 'pest_control', label: 'Pest & Spraying', emoji: '🩺' },
  { id: 'harvest', label: 'Harvesting', emoji: '🌾' },
  { id: 'scouting', label: 'Field Scouting', emoji: '🔍' },
  { id: 'general', label: 'General Care', emoji: '🚜' },
];

export default function FarmingCalendar() {
  const { selectedFarmId, farmContext, selectedFarm } = useFarm();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const [showAddForm, setShowAddForm] = useState(false);
  const [filterCategory, setFilterCategory] = useState('all');
  const [toastMessage, setToastMessage] = useState('');

  const todayStr = new Date().toISOString().split('T')[0];

  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    category: 'irrigation',
    due_date: todayStr,
    priority: 'medium',
  });

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  // 1. Fetch Calendar Tasks
  const { data, isLoading } = useQuery({
    queryKey: ['tasks', selectedFarmId],
    queryFn: () => farmService.getTasks(selectedFarmId),
    enabled: !!selectedFarmId,
  });

  // 2. Create Task Mutation (with guaranteed farm_id and medium priority)
  const createTaskMutation = useMutation({
    mutationFn: (task) => farmService.createTask(selectedFarmId, {
      ...task,
      farm_id: selectedFarmId,
      priority: task.priority === 'normal' ? 'medium' : task.priority,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['tasks', selectedFarmId]);
      setShowAddForm(false);
      setNewTask({
        title: '',
        description: '',
        category: 'irrigation',
        due_date: todayStr,
        priority: 'medium',
      });
      showToast('Task added to farm calendar successfully.');
    },
    onError: (err) => {
      showToast(`Error saving task: ${err.message}`);
    }
  });

  // 3. Generate Calendar Tasks Mutation
  const generateTasksMutation = useMutation({
    mutationFn: () => farmService.generateCalendarTasks(selectedFarmId),
    onSuccess: (res) => {
      queryClient.invalidateQueries(['tasks', selectedFarmId]);
      showToast(res?.message || 'Generated AI crop operations schedule!');
    },
    onError: (err) => {
      showToast(`Error generating calendar: ${err.message}`);
    }
  });

  // 4. Update Task Mutation
  const updateTaskMutation = useMutation({
    mutationFn: ({ taskId, status }) => farmService.updateTask(selectedFarmId, taskId, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries(['tasks', selectedFarmId]);
    },
  });

  // 5. Delete Task Mutation
  const deleteTaskMutation = useMutation({
    mutationFn: (taskId) => farmService.deleteTask(selectedFarmId, taskId),
    onSuccess: () => {
      queryClient.invalidateQueries(['tasks', selectedFarmId]);
      showToast('Task deleted from calendar.');
    },
  });

  const activeCrop = farmContext?.activeCrop;
  const tasks = data?.tasks || [];
  const filteredTasks = filterCategory === 'all' 
    ? tasks 
    : tasks.filter((t) => t.category === filterCategory);

  const pendingTasks = filteredTasks.filter((t) => t.status !== 'completed');
  const completedTasks = filteredTasks.filter((t) => t.status === 'completed');

  const getCategoryEmoji = (category) => {
    switch (category) {
      case 'irrigation': return '💧';
      case 'fertilizer': return '🧪';
      case 'pest_control': return '🩺';
      case 'harvest': return '🌾';
      case 'scouting': return '🔍';
      default: return '📋';
    }
  };

  const getCategoryColor = (category) => {
    switch (category) {
      case 'irrigation': return 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800/60';
      case 'fertilizer': return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60';
      case 'pest_control': return 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800/60';
      case 'harvest': return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60';
      case 'scouting': return 'bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800/60';
      default: return 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl text-emerald-900 dark:text-emerald-300 text-xs font-semibold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button type="button" onClick={() => setToastMessage('')} className="text-emerald-700 dark:text-emerald-400">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 shadow-sm transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/50">
                Farm Management Plan
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">ICAR & FAO-56 Phenology</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
              Farm Calendar & Operations
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Scheduled irrigation, fertilizer splits, IPM pest protection, and harvesting for {selectedFarm?.name || 'your farm'}.
            </p>

            {/* Active Crop Context Chip */}
            {activeCrop && (
              <div className="mt-2.5 inline-flex items-center gap-2 px-2.5 py-1 bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/50 rounded-lg text-xs font-medium text-emerald-900 dark:text-emerald-300">
                <Sprout className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Active Crop: <strong>{activeCrop.cropName || activeCrop.crop_name}</strong> {activeCrop.cropVariety ? `(${activeCrop.cropVariety})` : ''} • Stage: <strong>{activeCrop.growthStage || 'Vegetative'}</strong>
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
            {/* AI Generate Schedule Button */}
            <button
              type="button"
              disabled={generateTasksMutation.isPending}
              onClick={() => generateTasksMutation.mutate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg text-xs font-bold shadow-xs transition-colors"
              title="Generate tailored operations based on active crop stage and weather"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 animate-pulse" />
              <span>{generateTasksMutation.isPending ? 'Generating...' : '⚡ Generate AI Crop Calendar'}</span>
            </button>

            {/* Add Custom Task Button */}
            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              {showAddForm ? <X className="w-3.5 h-3.5" /> : <PlusCircle className="w-3.5 h-3.5" />}
              <span>{showAddForm ? 'Close Form' : '+ Add Farm Task'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Add Task Form Modal / Expanded Panel */}
      {showAddForm && (
        <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-sm space-y-4 animate-in fade-in transition-colors">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <span>✍️ Schedule New Farm Action</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold"
            >
              Cancel
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createTaskMutation.mutate(newTask);
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Operation Title
              </label>
              <input
                type="text"
                required
                value={newTask.title}
                onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                placeholder="e.g. Turn on drip irrigation for 45 minutes"
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Instructions or Notes (Optional)
              </label>
              <textarea
                value={newTask.description}
                onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                placeholder="Dosage, specific field plot, or timing instructions..."
                rows={2}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Operation Category
                </label>
                <select
                  value={newTask.category}
                  onChange={(e) => setNewTask({ ...newTask, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs font-bold"
                >
                  <option value="irrigation">💧 Watering / Irrigation</option>
                  <option value="fertilizer">🧪 Fertilizer / Top-dressing</option>
                  <option value="pest_control">🩺 Spraying / Pest Control</option>
                  <option value="harvest">🌾 Harvesting</option>
                  <option value="scouting">🔍 Field Scouting</option>
                  <option value="general">🚜 General Work</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  required
                  value={newTask.due_date}
                  onChange={(e) => setNewTask({ ...newTask, due_date: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Priority
                </label>
                <select
                  value={newTask.priority}
                  onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg text-xs font-bold"
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                  <option value="urgent">🚨 Urgent</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={createTaskMutation.isPending}
              className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs transition-colors mt-2"
            >
              {createTaskMutation.isPending ? 'Saving...' : 'Save Task to Calendar'}
            </button>
          </form>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => {
          const isSelected = filterCategory === cat.id;
          const count = cat.id === 'all' 
            ? tasks.length 
            : tasks.filter(t => t.category === cat.id).length;

          return (
            <button
              key={cat.id}
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 border ${
                isSelected
                  ? 'bg-emerald-700 dark:bg-emerald-600 text-white border-emerald-700 dark:border-emerald-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span>{cat.emoji}</span>
              <span>{cat.label}</span>
              {count > 0 && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tasks List */}
      {isLoading ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl p-12 text-center border border-slate-200 dark:border-slate-800">
          <LoadingSpinner message="Loading farm calendar operations..." />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Pending Tasks */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4 transition-colors">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>📋 Scheduled Operations</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-800/50">
                  {pendingTasks.length} Pending
                </span>
              </h2>

              {pendingTasks.length > 0 && (
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                  Today: {todayStr}
                </span>
              )}
            </div>

            {pendingTasks.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingTasks.map((task) => {
                  const isDueToday = task.due_date === todayStr;
                  const isOverdue = task.due_date < todayStr;

                  return (
                    <div
                      key={task.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3 group hover:bg-slate-50/60 dark:hover:bg-slate-800/40 p-2 rounded-xl transition-colors"
                    >
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        {/* Checkbox Button */}
                        <button
                          type="button"
                          onClick={() => updateTaskMutation.mutate({ taskId: task.id, status: 'completed' })}
                          className="mt-0.5 w-5 h-5 rounded-md border-2 border-slate-300 dark:border-slate-600 hover:border-emerald-600 dark:hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-center transition-colors shrink-0"
                          title="Mark task completed"
                        >
                          <span className="opacity-0 group-hover:opacity-100 text-emerald-600 dark:text-emerald-400 font-bold text-xs">✓</span>
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm">{getCategoryEmoji(task.category)}</span>
                            <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                              {task.title}
                            </h3>

                            {task.priority === 'urgent' && (
                              <span className="text-[10px] bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 px-1.5 py-0.2 rounded font-bold border border-rose-200/50 dark:border-rose-800/50">
                                🚨 Urgent
                              </span>
                            )}
                            {task.priority === 'high' && (
                              <span className="text-[10px] bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-1.5 py-0.2 rounded font-bold border border-amber-200/50 dark:border-amber-800/50">
                                High
                              </span>
                            )}
                            {task.is_ai_generated && (
                              <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.2 rounded font-bold flex items-center gap-1 border border-emerald-200/50 dark:border-emerald-800/50">
                                <Sparkles className="w-2.5 h-2.5" />
                                <span>AI Copilot</span>
                              </span>
                            )}
                          </div>

                          {task.description && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed pl-6">
                              {task.description}
                            </p>
                          )}

                          <div className="flex items-center gap-2 mt-2 pl-6 flex-wrap">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase ${getCategoryColor(task.category)}`}>
                              {task.category?.replace('_', ' ')}
                            </span>

                            <span className={`text-[11px] font-semibold flex items-center gap-1 ${
                              isOverdue ? 'text-rose-600 dark:text-rose-400 font-bold' : isDueToday ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-slate-400 dark:text-slate-500'
                            }`}>
                              <Clock className="w-3 h-3" />
                              <span>{isDueToday ? 'Due Today' : isOverdue ? `Overdue (${task.due_date})` : `Due: ${task.due_date}`}</span>
                            </span>

                            {task.evidence_source && (
                              <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate max-w-xs font-mono">
                                • {task.evidence_source}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => deleteTaskMutation.mutate(task.id)}
                        className="text-slate-300 dark:text-slate-600 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 transition-colors opacity-60 group-hover:opacity-100 shrink-0"
                        title="Delete task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center space-y-3">
                <span className="text-4xl">🌱</span>
                <div>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No pending farm tasks!</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 max-w-md mx-auto mt-0.5">
                    Your agricultural operations are up to date. You can generate an automated schedule based on your active crop or add manual actions.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={generateTasksMutation.isPending}
                  onClick={() => generateTasksMutation.mutate()}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{generateTasksMutation.isPending ? 'Generating Schedule...' : 'Generate AI Crop Operations Now'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Completed Tasks */}
          {completedTasks.length > 0 && (
            <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-800 p-5 space-y-3 transition-colors">
              <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Completed Tasks ({completedTasks.length})</span>
              </h2>

              <div className="divide-y divide-slate-200/60 dark:divide-slate-800">
                {completedTasks.map((task) => (
                  <div key={task.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 text-slate-400 dark:text-slate-500 line-through">
                      <button
                        type="button"
                        onClick={() => updateTaskMutation.mutate({ taskId: task.id, status: 'pending' })}
                        className="w-4 h-4 rounded bg-emerald-600 dark:bg-emerald-500 text-white flex items-center justify-center shrink-0"
                        title="Reopen task"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <span className="font-medium text-slate-500 dark:text-slate-400">{task.title}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteTaskMutation.mutate(task.id)}
                      className="text-slate-300 dark:text-slate-600 hover:text-rose-500 dark:hover:text-rose-400 transition-colors"
                      title="Delete completed task"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
