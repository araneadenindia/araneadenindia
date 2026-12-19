import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { PreloaderProvider, usePreloader } from './context/PreloaderContext';
import { SmoothScrollProvider, useSmoothScroll } from './context/SmoothScrollContext';
import { UniversalPreloader } from './components/UniversalPreloader';
import { AraneaDenNavbar } from './components/AraneaDenNavbar';
import { AraneaDenFooter } from './components/AraneaDenFooter';
import { BackToTop } from './components/BackToTop';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { CurtainOpener } from './components/CurtainOpener';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { LaunchPage } from './pages/LaunchPage';
import { ServicesPage } from './pages/ServicesPage';
import { TeamPage } from './pages/TeamPage';
import { PortfolioPage } from './pages/PortfolioPage';
import { ContactPage } from './pages/ContactPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { TermsPage } from './pages/TermsPage';
import { AdminApp } from './admin/AdminApp';
import { ConnectApp } from './connect/ConnectApp';
import { AdConnectPage } from './pages/AdConnectPage';
import { CmsProvider } from './cms/CmsContext';

import './styles/globals.css';

const isAdConnectDownloadPath = (pathname: string): boolean => {
  try {
    const normalized = decodeURIComponent(pathname).toLowerCase().replace(/\/+$/, '');
    return (
      normalized === '/ad connect' ||
      normalized === '/ad-connect' ||
      normalized === '/adconnect'
    );
  } catch {
    return false;
  }
};

const getPageTitle = (pathname: string): string => {
  if (isAdConnectDownloadPath(pathname)) {
    return 'ARANEA DEN CONNECT — Download Android App';
  }
  const path = pathname.toLowerCase().replace(/\/$/, '') || '/';

  if (path === '/') {
    return 'ARANEA DEN | Digital Experiences. Built to Connect.';
  }
  if (path === '/about') {
    return 'ABOUT — ARANEA DEN | Born on 20th July 2025';
  }
  if (path === '/services') {
    return 'SERVICES — ARANEA DEN | Digital Experiences. Built to Connect.';
  }
  if (path.startsWith('/services/')) {
    const slug = path.replace('/services/', '');
    const titles: Record<string, string> = {
      'web-development': 'WEB DEVELOPMENT — ARANEA DEN',
      'mobile-development': 'MOBILE APP DEVELOPMENT — ARANEA DEN',
      'ui-ux-design': 'UI / UX DESIGN — ARANEA DEN',
      'digital-marketing': 'DIGITAL MARKETING — ARANEA DEN',
      'video-production': 'VIDEO PRODUCTION — ARANEA DEN',
      'graphic-design': 'GRAPHIC DESIGN — ARANEA DEN',
      'live-streaming-broadcasting': 'LIVE STREAMING & BROADCASTING — ARANEA DEN',
      'software-hardware-solutions': 'SOFTWARE & HARDWARE SOLUTIONS — ARANEA DEN',
      'iot-hardware-solutions': 'IOT & HARDWARE SOLUTIONS — ARANEA DEN',
      'seo': 'SEO ARCHITECTURE — ARANEA DEN',
      'cloud-solutions': 'CLOUD SOLUTIONS — ARANEA DEN',
    };
    return titles[slug] || 'SERVICES — ARANEA DEN | Digital Experiences';
  }
  if (path === '/portfolio' || path === '/work') {
    return 'PORTFOLIO — ARANEA DEN | Selected Work & Client Archive';
  }
  if (path === '/team') {
    return 'THE POWERHOUSE — ARANEA DEN | Team & Leadership';
  }
  if (path === '/contact') {
    return 'CONTACT — ARANEA DEN | Start a Project With Us';
  }
  if (path === '/announcements') {
    return 'ANNOUNCEMENTS — ARANEA DEN | News & Opportunities';
  }
  if (path === '/launch') {
    return 'ARANEA DEN — Studio Launch Portal';
  }
  if (path === '/privacy') {
    return 'PRIVACY POLICY — ARANEA DEN';
  }
  if (path === '/terms') {
    return 'TERMS OF SERVICE — ARANEA DEN';
  }
  if (path.startsWith('/admin')) {
    return 'ADMIN PORTAL — ARANEA DEN';
  }
  if (path.startsWith('/connect')) {
    return 'ARANEA CONNECT — Team & Operations';
  }

  return 'ARANEA DEN — We Weave Your Digital Excellence';
};

/**
 * AppContent Component
 * Connected to PreloaderContext and SmoothScroll for unified 3D preloader orchestration and fluid scrolling
 */
const AppContent: React.FC = () => {
  const { isActive, mode, finishPreloader, isInitialIntroComplete } = usePreloader();
  const { lenis } = useSmoothScroll();
  const location = useLocation();

  const isLaunchPage = location.pathname === '/launch';
  const isAdminPage = location.pathname.startsWith('/admin');
  const isAdConnectDownloadPage = isAdConnectDownloadPath(location.pathname);
  const isNativeApp =
    typeof window !== 'undefined' &&
    Boolean((window as any).Capacitor?.isNativePlatform?.());
  const isConnectPage = location.pathname.startsWith('/connect') || isNativeApp;
  const isFromCurtainLaunch =
    (location.state as any)?.fromCurtainLaunch ||
    sessionStorage.getItem('aranea_curtain_launch') === 'true';

  // Ensure public pages never have CMS admin offset or toolbar classes
  useEffect(() => {
    if (!isAdminPage) {
      document.documentElement.style.setProperty('--cms-admin-offset', '0px');
      document.body.classList.remove('has-cms-admin-toolbar');
    }
  }, [isAdminPage]);

  // If arriving from the /launch curtain transition, bypass standard preloader to reveal via physical curtains
  useEffect(() => {
    if (isFromCurtainLaunch && location.pathname === '/') {
      finishPreloader();
      sessionStorage.removeItem('aranea_curtain_launch');
    }
  }, [isFromCurtainLaunch, location.pathname, finishPreloader]);

  // Halt smooth scroll when preloader is actively screening or on standalone/admin/connect routes; resume & recalibrate upon dismissal
  useEffect(() => {
    if (!lenis) return;
    if (isAdminPage || isConnectPage || isAdConnectDownloadPage || (isActive && !isFromCurtainLaunch)) {
      lenis.stop();
    } else {
      lenis.start();
      lenis.resize();
      ScrollTrigger.refresh();
    }
  }, [isActive, isFromCurtainLaunch, lenis, isAdminPage, isConnectPage, isAdConnectDownloadPage]);

  // On route change: dynamically update browser document title, reset scroll to top, and clear orphaned pin-spacers
  useEffect(() => {
    document.title = getPageTitle(location.pathname);

    const main = document.querySelector('main');
    if (main) {
      const orphans = main.querySelectorAll(':scope > #collective-network, :scope > .pin-spacer');
      orphans.forEach((el) => el.remove());
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    if (lenis) {
      lenis.scrollTo(0, { immediate: true });
    }
  }, [location.pathname, lenis]);

  // Dedicated CMS admin routes — rendered in isolation at /admin/*
  if (isAdminPage) {
    return (
      <Routes>
        <Route path="/admin/*" element={<AdminApp />} />
      </Routes>
    );
  }

  // Simple standalone APK download page at /AD Connect, /ad-connect, /adconnect
  if (isAdConnectDownloadPage) {
    return <AdConnectPage />;
  }

  // Dedicated Aranea Connect platform — rendered in isolation at /connect/* (and as root inside Android APK)
  if (isConnectPage) {
    return (
      <Routes>
        <Route path="/connect/*" element={<ConnectApp />} />
        <Route path="*" element={<ConnectApp />} />
      </Routes>
    );
  }

  return (
    <div
      style={{
        minHeight: '100dvh',
        backgroundColor: 'var(--color-black, #0B0B0C)',
        color: 'var(--color-text-primary, #0B0B0C)',
        position: 'relative',
      }}
    >
      {/* Cinematic Curtain Opener when arriving from /launch */}
      {isFromCurtainLaunch && location.pathname === '/' && <CurtainOpener />}

      {/* The Single Universal Cinematic 3D Preloader (Bypassed on standalone /launch or curtain transition) */}
      {!isLaunchPage && !isFromCurtainLaunch && (
        <UniversalPreloader
          isActive={isActive}
          mode={mode}
          onComplete={finishPreloader}
        />
      )}

      {/* Global Editorial Navigation (Hidden on standalone /launch portal) */}
      {!isLaunchPage && <AraneaDenNavbar isVisible={isInitialIntroComplete || isFromCurtainLaunch} />}

      {/* Multi-Page Dynamic Route Engine */}
      <main
        style={{
          minHeight: '100dvh',
          position: 'relative',
          backgroundColor: isLaunchPage ? '#0B0B0E' : 'var(--color-bg-primary, #F7F7F4)',
        }}
      >
        <Routes>
          {/* Primary Experience Routes */}
          <Route path="/" element={<HomePage isVisible={isInitialIntroComplete} />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/launch" element={<LaunchPage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/services/web-development" element={<ServicesPage />} />
          <Route path="/services/mobile-development" element={<ServicesPage />} />
          <Route path="/services/ui-ux-design" element={<ServicesPage />} />
          <Route path="/services/digital-marketing" element={<ServicesPage />} />
          <Route path="/services/video-production" element={<ServicesPage />} />
          <Route path="/services/graphic-design" element={<ServicesPage />} />
          <Route path="/services/live-streaming-broadcasting" element={<ServicesPage />} />
          <Route path="/services/software-hardware-solutions" element={<ServicesPage />} />
          <Route path="/services/iot-hardware-solutions" element={<ServicesPage />} />
          <Route path="/services/seo" element={<ServicesPage />} />
          <Route path="/services/cloud-solutions" element={<ServicesPage />} />
          <Route path="/team" element={<TeamPage />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/admin/*" element={<AdminApp />} />

          {/* Legacy & Fallback Redirects */}
          <Route path="/work" element={<Navigate to="/portfolio" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Global Editorial Footer (Hidden on standalone /launch portal) */}
      {!isLaunchPage && <AraneaDenFooter />}

      {/* Floating Back To Top Indicator (Hidden on standalone /launch portal) */}
      {!isLaunchPage && <BackToTop />}
    </div>
  );
};

/**
 * Root Application Component
 * Multi-Page Creative Technology Architecture for Aranea Den
 */
export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <CmsProvider>
        <PreloaderProvider>
          <SmoothScrollProvider>
            <AppContent />
          </SmoothScrollProvider>
        </PreloaderProvider>
      </CmsProvider>
    </BrowserRouter>
  );
};

export default App;
