import React, { useEffect, useState } from 'react';
import { CheckCheck, Mail, MailOpen } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState } from '../components/EmptyState';

interface EmailNotification {
  id: string;
  recipientEmail: string;
  subject: string;
  body: string;
  type: string;
  deliveryStatus: string;
  isRead: boolean;
  createdAt: string;
  resident?: {
    id: string;
    fullName: string;
    employeeId: string;
    email: string;
  };
}

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [notifications, setNotifications] = useState<EmailNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/notifications');
      setNotifications(res.data.notifications);
      setUnreadCount(res.data.unreadCount);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkRead = async (id: string) => {
    try {
      await apiClient.patch(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiClient.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isStaff ? 'Sent Booking Notifications' : 'My Booking Notifications'}
          </h1>
          <p className="text-sm text-slate-500">
            {isStaff
              ? 'Automatic booking, transfer, and check-out confirmation messages delivered to residents.'
              : 'Booking confirmations, room transfers, and check-out notices for your accommodation.'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start"
          >
            <CheckCheck className="w-4 h-4 text-brand-600" /> Mark All Read ({unreadCount})
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading messages...</div>
      ) : notifications.length === 0 ? (
        <EmptyState
          title="No Notifications Yet"
          description={
            isStaff
              ? 'Booking confirmation messages will appear here as soon as you allocate a bed.'
              : 'When a Manager or Admin books a room for you, your confirmation message will appear here.'
          }
        />
      ) : (
        <div className="space-y-4">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-5 shadow-sm transition-all ${
                n.isRead
                  ? 'bg-white border-slate-200'
                  : 'bg-brand-50/40 border-brand-200 ring-1 ring-brand-100'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      n.isRead
                        ? 'bg-slate-100 text-slate-500'
                        : 'bg-brand-600 text-white shadow-sm'
                    }`}
                  >
                    {n.isRead ? <MailOpen className="w-5 h-5" /> : <Mail className="w-5 h-5" />}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900 text-base">{n.subject}</h3>
                      {!n.isRead && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-brand-600 text-white">
                          New
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-3">
                      <span>To: {n.recipientEmail}</span>
                      <span>· {new Date(n.createdAt).toLocaleString()}</span>
                      <span className="text-emerald-700 font-medium">
                        Delivered in HavenStaff
                      </span>
                    </div>
                  </div>
                </div>

                {!n.isRead && (
                  <button
                    onClick={() => handleMarkRead(n.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 self-start"
                  >
                    Mark Read
                  </button>
                )}
              </div>

              <pre className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-sm text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                {n.body}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
