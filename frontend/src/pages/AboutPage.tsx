import React from 'react';
import { Link } from 'react-router-dom';
import {
  BedDouble,
  Building2,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench
} from 'lucide-react';
import { PublicShell } from '../components/PublicShell';

export const AboutPage: React.FC = () => {
  const highlights = [
    {
      icon: Building2,
      title: 'Structured Property Hierarchy',
      desc: 'Track every Building, Floor, Room, and Bed with live occupancy rates, room types, amenities, and maintenance locks.'
    },
    {
      icon: ShieldCheck,
      title: 'Policy-Enforced Allocations',
      desc: 'Automatically prevents double-booking, enforces building/room gender policies, and records key & furniture handover checklists.'
    },
    {
      icon: Wrench,
      title: 'QR-Enabled Maintenance',
      desc: 'Every room has a unique QR badge so residents can report HVAC, plumbing, or electrical issues directly from their phone.'
    },
    {
      icon: Receipt,
      title: 'Prorated Monthly Billing',
      desc: 'Calculates exact partial-month rent by calendar days, plus utility charges, damage deductions, and payroll status.'
    },
    {
      icon: Sparkles,
      title: 'AI Planning & Smart Search',
      desc: 'Recommends the best bed by department and shift, supports natural-language team search, and forecasts 3-month occupancy.'
    },
    {
      icon: Users,
      title: 'Dedicated Role Portals',
      desc: 'Tailored workflows for Admins, Accommodation Managers, and Employees (Residents) with strict role-based access control.'
    }
  ];

  return (
    <PublicShell>
      <div className="max-w-5xl mx-auto w-full space-y-8">
        <div className="bg-white rounded-2xl shadow-xl p-6 sm:p-10 text-slate-900">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 text-brand-700 text-xs font-semibold mb-4">
            <BedDouble className="w-4 h-4" /> About HavenStaff
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Modern Corporate Staff Accommodation Management
          </h1>
          <p className="text-slate-600 mt-3 leading-relaxed max-w-3xl">
            HavenStaff replaces error-prone spreadsheets with one unified operations platform.
            Accommodation teams can oversee multi-building housing portfolios, automate compliance
            checks, coordinate maintenance technicians, and generate accurate prorated monthly
            statements—while giving staff residents a simple self-service portal.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-8">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="p-5 rounded-xl border border-slate-200 bg-slate-50/70"
                >
                  <div className="w-10 h-10 rounded-lg bg-brand-600 text-white flex items-center justify-center mb-3">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="font-semibold text-slate-900 text-base">{item.title}</h2>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-slate-600">
              Ready to access your housing dashboard or submit a maintenance request?
            </p>
            <div className="flex gap-3">
              <Link
                to="/contact"
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Contact Support
              </Link>
              <Link
                to="/login"
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
              >
                Go to Sign In
              </Link>
            </div>
          </div>
        </div>
      </div>
    </PublicShell>
  );
};
