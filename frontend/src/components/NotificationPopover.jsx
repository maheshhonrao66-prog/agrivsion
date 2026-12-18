import React, { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, Check, AlertTriangle, AlertCircle, Info, ExternalLink } from 'lucide-react';
import { aiService } from '../services/api';
import { useFarm } from '../context/FarmContext';
import { Link } from 'react-router-dom';

const READ_KEY = 'agrivision_read_alerts';
const today = () => new Date().toISOString().slice(0, 10);

function loadRead() {
  try {
    const stored = JSON.parse(localStorage.getItem(READ_KEY) || '{}');
    return stored.date === today() ? new Set(stored.ids || []) : new Set();
  } catch {
    return new Set();
  }
}

/**
 * NotificationPopover - shows today's urgent and high-priority items from the
 * farm copilot (weather, disease follow-ups, harvest, tasks) for the selected farm.
 * "Read" state is kept per device for the current day.
 */
export default function NotificationPopover() {
  const [isOpen, setIsOpen] = useState(false);
  const [readIds, setReadIds] = useState(loadRead);
  const containerRef = useRef(null);
  const { selectedFarmId } = useFarm();

  const { data } = useQuery({
    queryKey: ['copilot-alerts', selectedFarmId],
    queryFn: () => aiService.getCopilot(selectedFarmId),
    enabled: Boolean(selectedFarmId),
    refetchInterval: 15 * 60 * 1000,
  });

  const notifications = (data?.copilot?.recommendations || [])
    .filter((r) => r.priority === 'urgent' || r.priority === 'high')
    .map((r) => ({
      id: r.id,
      severity: r.priority === 'urgent' ? 'critical' : 'warning',
      title: r.title,
      message: r.action,
      action_url: r.actionLink,
      created_at: data?.copilot?.generatedAt,
      is_read: readIds.has(r.id),
    }));
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markReadMutation = {
    mutate: (id) => {
      const next = new Set(readIds);
      next.add(id);
      setReadIds(next);
      localStorage.setItem(READ_KEY, JSON.stringify({ date: today(), ids: [...next] }));
    },
  };

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getSeverityIcon = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'critical':
      case 'urgent':
        return <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />;
      default:
        return <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />;
    }
  };

  const getSeverityBadge = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'critical':
      case 'urgent':
        return 'text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/60';
      case 'warning':
        return 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/60';
      default:
        return 'text-sky-800 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800/60';
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none"
        title="Notifications"
        aria-label="Open notifications"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-600 rounded-full ring-2 ring-white dark:ring-slate-900" />
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-xl shadow-lg border border-slate-200 dark:border-slate-800 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Farm Alerts & Updates
              </span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded-full border border-emerald-200/50 dark:border-emerald-800/50">
                  {unreadCount} new
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">From the farm copilot</span>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {notifications.length > 0 ? (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                    !notif.is_read ? 'bg-emerald-50/20 dark:bg-emerald-950/20' : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {getSeverityIcon(notif.severity)}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border uppercase ${getSeverityBadge(notif.severity)}`}>
                          {notif.severity || 'INFO'}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                          {notif.created_at ? new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                        </span>
                      </div>
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                        {notif.title}
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        {notif.message}
                      </p>

                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        {notif.action_url && (
                          <Link
                            to={notif.action_url}
                            onClick={() => setIsOpen(false)}
                            className="font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 flex items-center gap-1"
                          >
                            <span>Open details</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                        {!notif.is_read && (
                          <button
                            type="button"
                            onClick={() => markReadMutation.mutate(notif.id)}
                            className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 ml-auto flex items-center gap-1"
                          >
                            <Check className="w-3 h-3" />
                            <span>Mark read</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-slate-400 dark:text-slate-500">
                {selectedFarmId ? 'No urgent alerts for this farm today.' : 'Add a farm to receive weather and crop alerts.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
