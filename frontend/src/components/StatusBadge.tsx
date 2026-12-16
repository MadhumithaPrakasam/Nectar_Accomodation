import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  AVAILABLE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ACTIVE: 'bg-blue-50 text-blue-700 border-blue-200',
  OCCUPIED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  RESERVED: 'bg-amber-50 text-amber-700 border-amber-200',
  UNDER_MAINTENANCE: 'bg-rose-50 text-rose-700 border-rose-200',
  CHECKED_OUT: 'bg-slate-100 text-slate-600 border-slate-200',
  TRANSFERRED: 'bg-purple-50 text-purple-700 border-purple-200',

  OPEN: 'bg-rose-50 text-rose-700 border-rose-200',
  ASSIGNED: 'bg-amber-50 text-amber-700 border-amber-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CLOSED: 'bg-slate-100 text-slate-600 border-slate-200',

  LOW: 'bg-slate-100 text-slate-600 border-slate-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  URGENT: 'bg-rose-100 text-rose-800 border-rose-300',

  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  DEDUCTED_FROM_PAYROLL: 'bg-indigo-50 text-indigo-700 border-indigo-200',

  EXPIRED: 'bg-rose-100 text-rose-800 border-rose-300',
  EXPIRING_SOON: 'bg-amber-50 text-amber-700 border-amber-200',
  VALID: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  HEALTHY: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  HIGH_UTILIZATION: 'bg-amber-50 text-amber-700 border-amber-200',
  OVERCAPACITY_RISK: 'bg-rose-100 text-rose-800 border-rose-300',

  MALE_ONLY: 'bg-sky-50 text-sky-700 border-sky-200',
  FEMALE_ONLY: 'bg-pink-50 text-pink-700 border-pink-200',
  MIXED: 'bg-violet-50 text-violet-700 border-violet-200',
  MALE: 'bg-sky-50 text-sky-700 border-sky-200',
  FEMALE: 'bg-pink-50 text-pink-700 border-pink-200',
  ANY: 'bg-slate-100 text-slate-700 border-slate-200'
};

export const StatusBadge: React.FC<{ value: string; className?: string }> = ({
  value,
  className = ''
}) => {
  const style = STATUS_STYLES[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style} ${className}`}
    >
      {value.replace(/_/g, ' ')}
    </span>
  );
};
