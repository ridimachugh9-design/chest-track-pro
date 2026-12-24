import React, { useState } from 'react';
import { NotificationDrawer } from './components/NotificationDrawer';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { AppProvider, useApp } from './context/AppContext';
import { AthleteProfilePage } from './pages/AthleteProfilePage';
import { ConnectivityPage } from './pages/ConnectivityPage';
import { FatiguePage } from './pages/FatiguePage';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { OverviewPage } from './pages/OverviewPage';
import { PerformancePage } from './pages/PerformancePage';
import { RecoveryPage } from './pages/RecoveryPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { WorkoutHistoryPage } from './pages/WorkoutHistoryPage';

const Shell: React.FC = () => {
  const { nav, toast } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderPage = () => {
    switch (nav) {
      case 'overview':
        return <OverviewPage />;
      case 'live':
        return <LiveMonitoringPage />;
      case 'wifi':
        return <ConnectivityPage />;
      case 'performance':
        return <PerformancePage />;
      case 'fatigue':
        return <FatiguePage />;
      case 'recovery':
        return <RecoveryPage />;
      case 'history':
        return <WorkoutHistoryPage />;
      case 'reports':
        return <ReportsPage />;
      case 'profile':
        return <AthleteProfilePage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <OverviewPage />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#050A18] text-slate-100">
      <Sidebar mobileOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar onOpenMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {renderPage()}
        </main>
      </div>
      <NotificationDrawer />
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl text-xs font-semibold shadow-2xl border backdrop-blur-md ${
            toast.kind === 'success'
              ? 'bg-emerald-950/90 border-emerald-400/50 text-emerald-200'
              : toast.kind === 'error'
                ? 'bg-rose-950/90 border-rose-400/50 text-rose-200'
                : 'bg-[#0B1733]/95 border-cyan-400/40 text-cyan-200'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
