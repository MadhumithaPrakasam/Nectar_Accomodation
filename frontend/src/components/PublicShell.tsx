import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BedDouble } from 'lucide-react';

export const PublicShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100 relative overflow-hidden">
      {/* Subtle ambient background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-32 w-[520px] h-[520px] rounded-full bg-brand-600/20 blur-3xl" />
        <div className="absolute -bottom-40 -right-32 w-[520px] h-[520px] rounded-full bg-indigo-600/20 blur-3xl" />
      </div>

      <header className="border-b border-white/10 bg-slate-950/60 backdrop-blur-xl sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <Link to="/login" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-brand-600/30 group-hover:scale-105 transition-transform">
              <BedDouble className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-base tracking-tight text-white leading-none">
                HavenStaff
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Staff Accommodation OS
              </div>
            </div>
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2">
            {[
              { to: '/login', label: 'Sign In' },
              { to: '/about', label: 'About Us' },
              { to: '/contact', label: 'Contact Us' }
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-brand-600 to-indigo-600 text-white shadow-md shadow-brand-600/25'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col justify-center px-4 py-8 sm:py-12">
        {children}
      </main>

      <footer className="relative z-10 border-t border-white/10 bg-slate-950/50 backdrop-blur-md py-4 px-4 text-xs text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© {new Date().getFullYear()} HavenStaff Accommodation Management System</span>
          <div className="flex items-center gap-5">
            <Link to="/about" className="hover:text-white transition-colors">
              About Us
            </Link>
            <Link to="/contact" className="hover:text-white transition-colors">
              Contact Us
            </Link>
            <Link to="/login" className="hover:text-white transition-colors">
              Portal Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
