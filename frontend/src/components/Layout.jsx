import React, { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import BottomNav from './BottomNav';

export default function Layout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const location = useLocation();
  const closeSidebar = useCallback(() => setIsSidebarOpen(false), []);

  // Start each page at the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  // Stop the page behind the mobile drawer from scrolling.
  useEffect(() => {
    document.body.style.overflow = isSidebarOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isSidebarOpen]);

  return (
    <div className="min-h-screen bg-cream dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased transition-colors duration-200">
      <Sidebar isOpen={isSidebarOpen} onClose={closeSidebar} />

      <div className="lg:pl-[272px] flex flex-col min-h-screen min-w-0 overflow-x-clip">
        <Navbar onMenuToggle={() => setIsSidebarOpen((v) => !v)} isSidebarOpen={isSidebarOpen} />

        <main className="flex-1 min-w-0 pb-28 lg:pb-14">
          <div key={location.pathname} className="max-w-[1180px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
