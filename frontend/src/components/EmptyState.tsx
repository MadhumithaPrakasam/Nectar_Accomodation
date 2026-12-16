import React from 'react';
import { Inbox } from 'lucide-react';

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center flex flex-col items-center justify-center">
    <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
      <Inbox className="w-6 h-6" />
    </div>
    <h3 className="text-base font-semibold text-slate-800">{title}</h3>
    <p className="text-sm text-slate-500 max-w-md mt-1">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
