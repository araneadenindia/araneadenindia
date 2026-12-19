import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useCms } from '../../cms/CmsContext';
import { EditableField } from '../../cms/components/EditableField/EditableField';
import { EditableMedia } from '../../cms/components/EditableMedia/EditableMedia';
import styles from './WhatWeDo.module.css';
import { VideoProductionVisual } from './ServiceVisuals';
import { ARANEA_REELS } from '../../data/reelsData';

gsap.registerPlugin(ScrollTrigger);

/* ─────────────────────────────────────────
   DATA TYPES
───────────────────────────────────────── */
interface ServiceChapter {
  id: string;
  number: string;
  slug: string;
  name: string;
  description: string;
  imageSrc?: string;
  visualComponent?: React.ReactNode;
}

/* ─────────────────────────────────────────
   AUTHENTIC ORB-WEAVER SPIDER WEB & TRUE ARC GEOMETRY
───────────────────────────────────────── */
const ARC_CX = -60;
const ARC_CY = 380;
const ARC_R = 465;
const ARC_TOP_X = ARC_CX + Math.sqrt(ARC_R * ARC_R - ARC_CY * ARC_CY); // ≈ 208.0

function buildOrbWeb(
  hubX: number,
  hubY: number,
  spokeAnglesDeg: number[],
  ringRadii: number[],
  sagFactor = 0.14
) {
  const rads = spokeAnglesDeg.map((d) => (d * Math.PI) / 180);
  const maxR = ringRadii[ringRadii.length - 1] + 22;

  const spokes = rads.map((a) => ({
    x1: hubX,
    y1: hubY,
    x2: Number((hubX + maxR * Math.cos(a)).toFixed(1)),
    y2: Number((hubY + maxR * Math.sin(a)).toFixed(1)),
  }));

  const rings: { d: string; accent: boolean; opacity: number }[] = [];
  ringRadii.forEach((r, rIdx) => {
    const segs: string[] = [];
    for (let i = 0; i < rads.length - 1; i++) {
      const a1 = rads[i];
      const a2 = rads[i + 1];
      // Deterministic tiny organic asymmetry per spoke/ring
      const r1 = r * (1 + ((i * 7 + rIdx * 3) % 5 - 2) * 0.015);
      const r2 = r * (1 + (((i + 1) * 7 + rIdx * 3) % 5 - 2) * 0.015);
      const x1 = hubX + r1 * Math.cos(a1);
      const y1 = hubY + r1 * Math.sin(a1);
      const x2 = hubX + r2 * Math.cos(a2);
      const y2 = hubY + r2 * Math.sin(a2);
      const midAngle = (a1 + a2) / 2;
      const midR = ((r1 + r2) / 2) * (1 - sagFactor);
      const cx = hubX + midR * Math.cos(midAngle);
      const cy = hubY + midR * Math.sin(midAngle);
      segs.push(
        i === 0
          ? `M ${x1.toFixed(1)},${y1.toFixed(1)} Q ${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`
          : `Q ${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`
      );
    }
    rings.push({
      d: segs.join(' '),
      accent: rIdx === 2 || rIdx === 4,
      opacity: Math.max(0.06, 0.16 - rIdx * 0.014),
    });
  });

  return { spokes, rings };
}

/* ─────────────────────────────────────────
   8 SERVICES DATA
───────────────────────────────────────── */
const SERVICES_DATA: ServiceChapter[] = [
  {
    id: 'web-dev',
    number: '01',
    slug: 'web-development',
    name: 'WEB DEVELOPMENT',
    description:
      'Engineered for speed, durability, and computational elegance. We construct bespoke web platforms, web applications, and immersive digital flagships using clean architecture and modern rendering pipelines.',
    imageSrc: '/services/ad-web-development.jpg',
  },
  {
    id: 'mobile-app',
    number: '02',
    slug: 'mobile-development',
    name: 'MOBILE APP DEVELOPMENT',
    description:
      'Fluid native iOS and Android applications designed with tactile micro-interactions, uncompromising speed, and resilient offline-first architecture that seamlessly scale to millions of users.',
    imageSrc: '/services/ad-mobile-development.jpg',
  },
  {
    id: 'ui-ux',
    number: '03',
    slug: 'ui-ux-design',
    name: 'UI / UX DESIGN',
    description:
      'Disciplined design systems founded on structural harmony, typographic precision, and intuitive user psychology. We eliminate friction to create interfaces that feel natural, deliberate, and authoritative.',
    imageSrc: '/services/ad-ui-ux-design.jpg',
  },
  {
    id: 'digital-marketing',
    number: '04',
    slug: 'digital-marketing',
    name: 'DIGITAL MARKETING',
    description:
      'Data-informed growth strategies and omnichannel digital marketing that turn attention into sustained momentum. Every campaign is measured against real revenue and brand equity impact.',
    imageSrc: '/services/ad-digital-marketing.jpg',
  },
  {
    id: 'video-prod',
    number: '05',
    slug: 'video-production',
    name: 'VIDEO PRODUCTION',
    description:
      'High-impact cinematic reels, commercial brand films, and visual storytelling by AD Imperial Visuals engineered for viral reach and commanding brand presence.',
    visualComponent: <VideoProductionVisual />,
  },
  {
    id: 'graphic-design',
    number: '06',
    slug: 'graphic-design',
    name: 'GRAPHIC DESIGN',
    description:
      'Editorial poster design, custom typographic identities, and iconic brand visuals engineered with aesthetic rigor to command authority across print and digital media.',
    imageSrc: '/services/ad-graphic-design.jpg',
  },
  {
    id: 'software-hardware-solutions',
    number: '07',
    slug: 'software-hardware-solutions',
    name: 'SOFTWARE / HARDWARE SOLUTIONS',
    description:
      'Custom software architectures, rapid hardware prototyping, intensive hands-on workshops, and hackathon incubation that transform visionary concepts into high-performance realities.',
    imageSrc: '/services/ad-software-solutions.jpg',
  },
  {
    id: 'iot-hardware',
    number: '08',
    slug: 'iot-hardware-solutions',
    name: 'IOT / HARDWARE SOLUTIONS',
    description:
      'Industrial IoT systems, smart connected hardware, embedded sensor telemetry, and ultra-low latency edge computing built for high reliability and scalable real-world deployment.',
    imageSrc: '/services/ad-iot-hardware.jpg',
  },
  {
    id: 'live-streaming',
    number: '09',
    slug: 'live-streaming-broadcasting',
    name: 'LIVE STREAMING & BROADCASTING',
    description:
      'Studio-grade multi-camera live telecasts, hybrid summit streaming, ultra-low latency broadcasting, and real-time on-air telemetry engineered for global audiences.',
    imageSrc: '/services/ad-live-streaming.jpg',
  },
];

/* ─────────────────────────────────────────
   AUTOPLAY REEL CARD (Hardware-Accelerated 60FPS Video Card)
───────────────────────────────────────── */
interface AutoplayReelCardProps {
  reel: (typeof ARANEA_REELS)[0];
  isActive?: boolean;
  isHighlighted?: boolean;
  onFocus?: () => void;
}

const AutoplayReelCard: React.FC<AutoplayReelCardProps> = ({
  reel,
  isActive = true,
  isHighlighted = false,
  onFocus,
}) => {
  const cardRef = useRef<HTMLAnchorElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;

    if (!isActive) {
      video.pause();
      setIsPlaying(false);
      return;
    }

    const startPlayback = () => {
      video.muted = true;
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => setIsPlaying(true))
          .catch(() => {});
      }
    };

    startPlayback();
    video.addEventListener('loadeddata', startPlayback);
    video.addEventListener('canplay', startPlayback);

    const el = cardRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!isActive) return;
        if (entry.isIntersecting) {
          video.muted = true;
          video.play().catch(() => {});
          setIsPlaying(true);
        } else {
          video.pause();
          setIsPlaying(false);
        }
      },
      { rootMargin: '120px 60px 120px 60px', threshold: 0.05 }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      video.removeEventListener('loadeddata', startPlayback);
      video.removeEventListener('canplay', startPlayback);
    };
  }, [isActive, reel.videoSrc]);

  return (
    <a
      ref={cardRef}
      href={reel.instagramUrl}
      target="_blank"
      rel="noopener noreferrer"
      onMouseEnter={onFocus}
      onFocus={onFocus}
      className={`${styles.reelGridCard} ${isHighlighted ? styles.reelGridCardActive : ''}`}
      aria-label={`Watch reel: ${reel.title}`}
    >
      <div className={styles.reelMediaFrame}>
        <img
          src={reel.thumbnail}
          alt={reel.title}
          loading="lazy"
          className={styles.reelPosterImg}
        />
        <video
          ref={videoRef}
          src={isActive ? reel.videoSrc : undefined}
          poster={reel.thumbnail}
          loop
          muted
          playsInline
          preload={isActive ? 'metadata' : 'none'}
          className={`${styles.reelAutoplayVideo} ${isPlaying ? styles.videoPlaying : ''}`}
          onPlaying={() => setIsPlaying(true)}
        />
        <div className={styles.reelHoverPlayBtn} aria-hidden="true">
          <svg className={styles.reelPlayIcon} viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z" fill="currentColor" />
          </svg>
        </div>
        <div className={styles.reelBottomOverlay}>
          <div className={styles.reelBadgeClient}>{reel.client}</div>
          <div className={styles.reelCardTitle}>{reel.title}</div>
        </div>
      </div>
    </a>
  );
};

/* ─────────────────────────────────────────
   INFINITE AUTO-SCROLLING IMPERIAL VISUALS REEL CAROUSEL
───────────────────────────────────────── */
interface AutoplayReelMarqueeProps {
  isActive?: boolean;
}

const AutoplayReelMarquee: React.FC<AutoplayReelMarqueeProps> = ({ isActive = true }) => {
  const [isPaused, setIsPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [shiftOffset, setShiftOffset] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const reelCount = ARANEA_REELS.length;

  // Duplicate once for seamless infinite horizontal carousel looping
  const loopedReels = useMemo(() => [...ARANEA_REELS, ...ARANEA_REELS], []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsInView(entry.isIntersecting),
      { rootMargin: '150px 0px', threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const effectiveActive = isActive && isInView;
  const shouldPause = isPaused || isHovered || !effectiveActive;

  // Keep bottom indicator dash synced while auto-scrolling
  useEffect(() => {
    if (shouldPause || reelCount <= 1) return;
    const timer = window.setInterval(() => {
      setFocusedIndex((prev) => (prev + 1) % reelCount);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [shouldPause, reelCount]);

  const handlePrev = () => {
    setFocusedIndex((prev) => (prev - 1 + reelCount) % reelCount);
    setShiftOffset((prev) => prev + 1);
  };

  const handleNext = () => {
    setFocusedIndex((prev) => (prev + 1) % reelCount);
    setShiftOffset((prev) => prev - 1);
  };

  return (
    <div
      ref={containerRef}
      className={styles.reelMarqueeContainer}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className={styles.marqueeControlBar}>
        <div className={styles.marqueeStatus}>
          <span className={styles.livePulseDot} aria-hidden="true" />
          <span className={styles.marqueeStatusText}>
            Cinematic reels, founder stories &amp; brand films crafted to stop the scroll.
          </span>
        </div>

        <div className={styles.reelControlsGroup}>
          <button
            type="button"
            className={styles.reelCircleBtn}
            onClick={handlePrev}
            aria-label="Previous reel"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5" />
              <path d="M12 19l-7-7 7-7" />
            </svg>
          </button>
          <button
            type="button"
            className={`${styles.reelCircleBtn} ${styles.reelCircleBtnAccent}`}
            onClick={() => setIsPaused((prev) => !prev)}
            aria-label={isPaused ? 'Resume Carousel' : 'Pause Carousel'}
          >
            {isPaused ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5V19L19 12L8 5Z" />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 19H10V5H6V19ZM14 5V19H18V5H14Z" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className={styles.reelCircleBtn}
            onClick={handleNext}
            aria-label="Next reel"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14" />
              <path d="M12 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Infinite Auto-Scrolling Carousel Track */}
      <div className={styles.reelCarouselViewport}>
        <div
          className={styles.reelCarouselShift}
          style={{
            transform: `translate3d(${((shiftOffset % reelCount) * 238)}px, 0, 0)`,
          }}
        >
          <div
            className={`${styles.reelCarouselTrack} ${shouldPause ? styles.reelCarouselTrackPaused : ''}`}
          >
            {loopedReels.map((reel, idx) => {
              const realIdx = idx % reelCount;
              return (
                <AutoplayReelCard
                  key={`${reel.id}-${idx}`}
                  reel={reel}
                  isActive={effectiveActive}
                  isHighlighted={realIdx === focusedIndex}
                  onFocus={() => setFocusedIndex(realIdx)}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Indicator Dashes */}
      <div className={styles.reelIndicatorRow} role="tablist" aria-label="Select featured reel">
        {ARANEA_REELS.map((reel, idx) => (
          <button
            key={`ind-${reel.id}`}
            type="button"
            role="tab"
            aria-selected={idx === focusedIndex}
            aria-label={`Highlight ${reel.client}`}
            onClick={() => {
              setFocusedIndex(idx);
              setShiftOffset(-idx);
            }}
            className={`${styles.reelIndicatorDash} ${
              idx === focusedIndex ? styles.reelIndicatorDashActive : ''
            }`}
          />
        ))}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────
   MAIN COMPONENT
───────────────────────────────────────── */
export const WhatWeDo: React.FC = () => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<(HTMLDivElement | null)[]>([]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [mobileActiveIndex, setMobileActiveIndex] = useState(0);
  const [isMobileLayout, setIsMobileLayout] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 960 : false
  );
  const mobileCardsRef = useRef<(HTMLElement | null)[]>([]);
  const mobileNavTrackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 960px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobileLayout(e.matches);
    setIsMobileLayout(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const { activeContent } = useCms();
  const whatWeDo = activeContent?.home?.whatWeDo;
  const rawServices = useMemo(
    () => (whatWeDo?.items?.length ? whatWeDo.items : SERVICES_DATA),
    [whatWeDo?.items]
  );

  // Authentic procedural orb-weaver corner webs (clipped neatly inside the curved alcove)
  const orbWebs = useMemo(() => {
    const top = buildOrbWeb(
      -20,
      -20,
      [4, 15, 27, 40, 53, 66, 78, 90],
      [62, 102, 146, 192, 240, 290],
      0.14
    );
    const bottom = buildOrbWeb(
      -20,
      780,
      [-88, -74, -60, -45, -30, -16, -4],
      [60, 98, 140, 184, 232],
      0.14
    );
    return { top, bottom };
  }, []);

  // Exact circular-arc positions for every service node dot & curved row anchor
  const curveNodes = useMemo(() => {
    const count = rawServices.length || 1;
    const yStart = count <= 1 ? ARC_CY : 178;
    const yEnd = count <= 1 ? ARC_CY : 604;
    const peakX = ARC_CX + ARC_R; // 405
    return rawServices.map((_, idx) => {
      const t = count <= 1 ? 0.5 : idx / (count - 1);
      const y = yStart + t * (yEnd - yStart);
      const dy = y - ARC_CY;
      const dx = Math.sqrt(Math.max(0, ARC_R * ARC_R - dy * dy));
      const x = ARC_CX + dx;
      const shiftX = Math.round(x - peakX);
      const topPct = Number(((y / 760) * 100).toFixed(3));
      const rightPct = Number((((460 - x) / 460) * 100).toFixed(3));
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), shiftX, topPct, rightPct };
    });
  }, [rawServices]);

  // Direct click on service in directory (Desktop)
  const handleServiceClick = useCallback((index: number) => {
    setActiveIndex(index);

    const st = ScrollTrigger.getById('services-pin');
    if (st) {
      const count = rawServices.length || 1;
      const targetProgress = (index + 0.5) / count;
      const targetScroll = st.start + (st.end - st.start) * targetProgress;
      if ((window as any).lenis) {
        (window as any).lenis.scrollTo(targetScroll, { duration: 0.8 });
      } else {
        window.scrollTo({ top: targetScroll, behavior: 'smooth' });
      }
    }
  }, [rawServices.length]);

  // Desktop GSAP Pinning & Sync
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const section = sectionRef.current;
    if (!wrapper || !section) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const serviceCount = rawServices.length || 1;
    let lastActiveIdx = 0;
    const mm = gsap.matchMedia();

    mm.add('(min-width: 961px)', () => {
      const trigger = ScrollTrigger.create({
        id: 'services-pin',
        trigger: wrapper,
        start: 'top top',
        end: '+=135%',
        pin: section,
        pinSpacing: true,
        anticipatePin: 1,
        scrub: 0.15,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const progress = self.progress;
          const idx = Math.min(Math.floor(progress * serviceCount), serviceCount - 1);
          if (idx !== lastActiveIdx) {
            lastActiveIdx = idx;
            setActiveIndex(idx);
          }

          // GPU-accelerated Progress Bar (Zero Reflow)
          if (progressBarRef.current) {
            const minScale = 1 / serviceCount;
            const scale = Math.max(minScale, progress);
            progressBarRef.current.style.transform = `scaleX(${scale})`;
          }
        },
      });

      // Pause continuous marquee when WhatWeDo wrapper leaves viewport to save GPU/CPU cycles
      const pauseTrigger = ScrollTrigger.create({
        trigger: wrapper,
        start: 'top bottom',
        end: 'bottom top',
        onEnter: () => section.classList.remove(styles.isPaused),
        onLeave: () => section.classList.add(styles.isPaused),
        onEnterBack: () => section.classList.remove(styles.isPaused),
        onLeaveBack: () => section.classList.add(styles.isPaused),
      });

      return () => {
        trigger.kill();
        pauseTrigger.kill();
      };
    });

    return () => {
      mm.revert();
    };
  }, [rawServices.length]);

  // Subtle card entrance reveal when activeIndex changes (Desktop)
  useEffect(() => {
    cardsRef.current.forEach((card, idx) => {
      if (!card) return;
      if (idx === activeIndex) {
        gsap.fromTo(
          card,
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', clearProps: 'transform' }
        );
      }
    });
  }, [activeIndex]);

  // Synchronize active mobile card on scroll
  useEffect(() => {
    const cards = mobileCardsRef.current;
    if (!cards || cards.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = cards.findIndex((el) => el === entry.target);
            if (idx !== -1) {
              setMobileActiveIndex(idx);
            }
          }
        });
      },
      {
        rootMargin: '-20% 0px -50% 0px',
        threshold: 0.1,
      }
    );

    cards.forEach((card) => {
      if (card) observer.observe(card);
    });

    return () => observer.disconnect();
  }, []);

  // Smoothly center the active pill in the horizontal sticky track
  useEffect(() => {
    const track = mobileNavTrackRef.current;
    if (!track) return;
    const activePill = track.children[mobileActiveIndex] as HTMLElement;
    if (activePill) {
      const trackWidth = track.clientWidth;
      const pillLeft = activePill.offsetLeft;
      const pillWidth = activePill.clientWidth;
      track.scrollTo({
        left: pillLeft - trackWidth / 2 + pillWidth / 2,
        behavior: 'smooth',
      });
    }
  }, [mobileActiveIndex]);

  // Click on pill to smoothly scroll directly to that service card
  const scrollToMobileCard = useCallback((index: number) => {
    setMobileActiveIndex(index);
    const card = mobileCardsRef.current[index];
    if (card) {
      const yOffset = window.innerWidth <= 768 ? -120 : -136; // fixed navbar + sticky pill bar offset
      const y = card.getBoundingClientRect().top + window.pageYOffset + yOffset;
      if ((window as any).lenis) {
        (window as any).lenis.scrollTo(y, { duration: 0.65 });
      } else {
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    }
  }, []);

  return (
    <div ref={wrapperRef} className={styles.servicesWrapper}>
      <section ref={sectionRef} id="services" className={styles.servicesSection} aria-label="What We Do">
        {/* Desktop: True Circular Arc ")" Boundary, Authentic Orb-Weaver Web & Suspended Red Spider */}
        <div className={styles.curvedAlcoveBackdrop} aria-hidden="true">
          <svg
            className={styles.curvedAlcoveSvg}
            viewBox="0 0 460 760"
            fill="none"
            preserveAspectRatio="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <clipPath id="adArcClip">
                <path d={`M 0,0 L ${ARC_TOP_X.toFixed(1)},0 A ${ARC_R},${ARC_R} 0 0,1 ${ARC_TOP_X.toFixed(1)},760 L 0,760 Z`} />
              </clipPath>
              <linearGradient id="adCurveFill" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#F5F5F2" stopOpacity="0.98" />
                <stop offset="72%" stopColor="#FFFFFF" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.88" />
              </linearGradient>
              <linearGradient id="adCurveStroke" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#df2531" stopOpacity="0.12" />
                <stop offset="14%" stopColor="#b91622" stopOpacity="0.78" />
                <stop offset="50%" stopColor="#df2531" stopOpacity="0.96" />
                <stop offset="86%" stopColor="#b91622" stopOpacity="0.78" />
                <stop offset="100%" stopColor="#df2531" stopOpacity="0.1" />
              </linearGradient>
              <filter id="adCurveGlow" x="-20%" y="-5%" width="140%" height="110%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* True semi-circular inward-facing alcove ")" */}
            <path
              d={`M 0,0 L ${ARC_TOP_X.toFixed(1)},0 A ${ARC_R},${ARC_R} 0 0,1 ${ARC_TOP_X.toFixed(1)},760 L 0,760 Z`}
              fill="url(#adCurveFill)"
            />

            {/* Authentic Procedural Orb-Weaver Spider Webs (clipped cleanly to the arc) */}
            <g clipPath="url(#adArcClip)">
              {/* Top-left orb web */}
              <g>
                {orbWebs.top.spokes.map((s, i) => (
                  <line
                    key={`ts-${i}`}
                    x1={s.x1}
                    y1={s.y1}
                    x2={s.x2}
                    y2={s.y2}
                    stroke={i % 3 === 1 ? 'rgba(223,37,49,0.14)' : 'rgba(25,25,30,0.11)'}
                    strokeWidth={i % 3 === 1 ? 0.72 : 0.6}
                  />
                ))}
                {orbWebs.top.rings.map((r, i) => (
                  <path
                    key={`tr-${i}`}
                    d={r.d}
                    fill="none"
                    stroke={r.accent ? 'rgba(223,37,49,0.22)' : `rgba(25,25,30,${r.opacity.toFixed(3)})`}
                    strokeWidth={r.accent ? 0.78 : 0.6}
                  />
                ))}
              </g>

              {/* Bottom-left orb web */}
              <g>
                {orbWebs.bottom.spokes.map((s, i) => (
                  <line
                    key={`bs-${i}`}
                    x1={s.x1}
                    y1={s.y1}
                    x2={s.x2}
                    y2={s.y2}
                    stroke={i % 3 === 0 ? 'rgba(223,37,49,0.12)' : 'rgba(25,25,30,0.095)'}
                    strokeWidth="0.6"
                  />
                ))}
                {orbWebs.bottom.rings.map((r, i) => (
                  <path
                    key={`br-${i}`}
                    d={r.d}
                    fill="none"
                    stroke={r.accent ? 'rgba(223,37,49,0.18)' : `rgba(25,25,30,${(r.opacity * 0.85).toFixed(3)})`}
                    strokeWidth={r.accent ? 0.72 : 0.55}
                  />
                ))}
              </g>
            </g>

            {/* True Semi-Circular Red Arc Boundary ")" */}
            <path
              d={`M ${ARC_TOP_X.toFixed(1)},0 A ${ARC_R},${ARC_R} 0 0,1 ${ARC_TOP_X.toFixed(1)},760`}
              stroke="rgba(223,37,49,0.16)"
              strokeWidth="4.5"
              strokeLinecap="round"
              filter="url(#adCurveGlow)"
            />
            <path
              d={`M ${ARC_TOP_X.toFixed(1)},0 A ${ARC_R},${ARC_R} 0 0,1 ${ARC_TOP_X.toFixed(1)},760`}
              stroke="url(#adCurveStroke)"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>

          {/* Perfectly Round Small Interactive Service Dots Directly On The Curve ")" */}
          {curveNodes.map((node, idx) => {
            const isCurrent = idx === activeIndex;
            const leftPct = Number(((node.x / 460) * 100).toFixed(3));
            return (
              <button
                key={`arc-dot-${idx}`}
                type="button"
                aria-label={`Jump to service ${idx + 1}`}
                onClick={() => handleServiceClick(idx)}
                style={{
                  top: `${node.topPct}%`,
                  left: `${leftPct}%`,
                }}
                className={`${styles.arcCurveDot} ${isCurrent ? styles.arcCurveDotActive : ''}`}
              />
            );
          })}

          {/* Small Suspended Red Spider Detail */}
          <div className={styles.hangingSpiderWrap}>
            <div className={styles.spiderSilkThread} />
            <svg
              className={styles.hangingSpiderIcon}
              width="22"
              height="26"
              viewBox="0 0 24 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <ellipse cx="12" cy="10" rx="2.4" ry="2.2" fill="#df2531" />
              <ellipse cx="12" cy="16.2" rx="3.5" ry="4.4" fill="#c91825" />
              <ellipse cx="11.1" cy="14.8" rx="1.1" ry="1.8" fill="rgba(255,255,255,0.2)" />
              <path d="M10.2 9.2 L6.2 5.4 L3.5 7.2" stroke="#df2531" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.7 10.6 L4.8 9.2 L2.8 11.8" stroke="#df2531" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.6 12.2 L4.8 13.8 L3.2 17.2" stroke="#df2531" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.8 13.8 L5.8 17.4 L5.2 21.4" stroke="#df2531" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M13.8 9.2 L17.8 5.4 L20.5 7.2" stroke="#df2531" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M14.3 10.6 L19.2 9.2 L21.2 11.8" stroke="#df2531" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M14.4 12.2 L19.2 13.8 L20.8 17.2" stroke="#df2531" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M14.2 13.8 L18.2 17.4 L18.8 21.4" stroke="#df2531" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>

          {/* Curved Service Navigation List locked to the EXACT arc dot positions */}
          <nav className={styles.arcNavList} aria-label="Services List">
            {rawServices.map((srv, idx) => {
              const distance = Math.abs(idx - activeIndex);
              const isCurrent = idx === activeIndex;
              const node = curveNodes[idx];

              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => handleServiceClick(idx)}
                  style={{
                    top: `${node?.topPct ?? 50}%`,
                    right: `calc(${node?.rightPct ?? 12}% + 18px)`,
                  }}
                  className={`${styles.arcNavItem} ${isCurrent ? styles.active : ''} ${
                    distance === 1 ? styles.nearActive : ''
                  } ${distance === 2 ? styles.midActive : ''} ${
                    distance >= 3 ? styles.farActive : ''
                  }`}
                  aria-selected={isCurrent}
                  role="tab"
                >
                  <span className={styles.arcNavTitle}>{srv.name}</span>
                  <span className={styles.arcNavNumber}>{srv.number}</span>
                  <span className={styles.arcNavTick} aria-hidden="true" />
                </button>
              );
            })}
          </nav>

          {/* Minimal Bottom-Left Red Scroll Progress Indicator */}
          <div className={styles.navProgressTrack} aria-hidden="true">
            <div ref={progressBarRef} className={styles.navProgressBar} />
          </div>
        </div>

        <div className={styles.container}>
          {/* Top Header Bar */}
          <div className={styles.topBar}>
            <div className={styles.eyebrow}>
              <span className={styles.marker} aria-hidden="true" />
              <EditableField
                fieldPath="home.whatWeDo.eyebrow"
                fieldLabel="Section Eyebrow"
                value={whatWeDo?.eyebrow && whatWeDo.eyebrow !== 'DISCIPLINES // 04' ? whatWeDo.eyebrow : 'SERVICES'}
              >
                <h2 className={styles.eyebrowText}>
                  {whatWeDo?.eyebrow && whatWeDo.eyebrow !== 'DISCIPLINES // 04' ? whatWeDo.eyebrow : 'SERVICES'}
                </h2>
              </EditableField>
            </div>
          </div>

          {/* ── DESKTOP STAGE: Spacer for Curved Arc Rail | Right Showcase Card ── */}
          <div className={styles.stageGrid}>
            <div className={styles.navCol} aria-hidden="true" />

            {/* Right Column: Active Service Display */}
            <div className={styles.cardCol}>
              {rawServices.map((srv, idx) => {
                const isCurrent = idx === activeIndex;
                const isVideoProd = srv.id === 'video-prod' || srv.id === 'reels-production' || srv.number === '05';
                const displayImageSrc =
                  (srv.id === 'web-dev' || srv.number === '01') &&
                  (!srv.imageSrc || srv.imageSrc === '/services/ad-web-dev-showcase.jpg')
                    ? '/services/ad-web-development.jpg'
                    : (srv.id === 'mobile-app' || srv.number === '02') &&
                      (!srv.imageSrc || srv.imageSrc === '/services/ad-mobile-dev-showcase.jpg')
                    ? '/services/ad-mobile-development.jpg'
                    : srv.imageSrc;

                return (
                  <div
                    key={srv.id}
                    ref={(el) => {
                      cardsRef.current[idx] = el;
                    }}
                    className={`${styles.serviceCard} ${isVideoProd ? styles.serviceCardMedia : ''} ${
                      isCurrent ? styles.cardActive : ''
                    }`}
                  >
                    {isVideoProd ? (
                      /* Service 05: Dedicated Video Production Media Panel (Exact 9:16 4-Reel Showcase) */
                      <div className={styles.mediaPanel}>
                        <div className={styles.mediaPanelHeader}>
                          <div className={styles.mediaPanelTitleGroup}>
                            <div className={styles.mediaEyebrowRow}>
                              <span className={styles.cardNumber}>SERVICE {srv.number}</span>
                              <span className={styles.mediaEyebrowRule} aria-hidden="true" />
                            </div>
                            <h3 className={styles.mediaTitle}>
                              <img
                                src="/AD Transparent SVG.svg"
                                alt="Aranea Den"
                                className={styles.mediaTitleLogo}
                              />
                              <span className={styles.mediaTitlePipe} aria-hidden="true" />
                              <span className={styles.imperialText}>
                                Imperial <span className={styles.imperialVisualsRed}>Visuals</span>
                              </span>
                            </h3>
                          </div>
                          <Link to={`/services/${srv.slug}`} className={styles.mediaExplorePill}>
                            <span>EXPLORE FULL SERVICE</span>
                            <span aria-hidden="true">&rarr;</span>
                          </Link>
                        </div>

                        {/* Exact 9:16 4-Reel Showcase */}
                        {!isMobileLayout && <AutoplayReelMarquee isActive={isCurrent} />}
                      </div>
                    ) : (
                      /* Services 01-04, 06-08: Split Layout (Text Left + Bespoke Visual Right) */
                      <div className={styles.cardInnerSplit}>
                        <div className={styles.cardContentCol}>
                          <div className={styles.cardHeaderGroup}>
                            <span className={styles.cardNumber}>SERVICE {srv.number}</span>
                            <EditableField
                              fieldPath={`home.whatWeDo.items.${idx}.name`}
                              fieldLabel="Service Name"
                              value={srv.name}
                            >
                              <h3 className={styles.cardTitle}>{srv.name}</h3>
                            </EditableField>
                            <span className={styles.cardAccentRule} aria-hidden="true" />
                            <EditableField
                              fieldPath={`home.whatWeDo.items.${idx}.description`}
                              fieldLabel="Service Description"
                              value={srv.description}
                              isTextarea={true}
                              isBlock={true}
                            >
                              <p className={styles.cardDescription}>{srv.description}</p>
                            </EditableField>
                          </div>
                          <Link to={`/services/${srv.slug}`} className={styles.exploreLink}>
                            <span>EXPLORE FULL SERVICE</span>
                            <span className={styles.exploreArrow} aria-hidden="true">&rarr;</span>
                          </Link>
                        </div>

                        {/* Visual Stage on Right (Direct Crisp Image, No White Gradient) */}
                        <div className={styles.cardVisualCol}>
                          {displayImageSrc ? (
                            <div className={styles.imageContainer}>
                              <EditableMedia
                                mediaPath={`home.whatWeDo.items.${idx}.imageSrc`}
                                mediaLabel={`${srv.name} Image`}
                                media={{ type: 'image', url: displayImageSrc }}
                                supportedTypes={['image']}
                              >
                                <img
                                  src={displayImageSrc}
                                  alt={srv.name}
                                  className={styles.cardVisualImage}
                                  loading={idx === 0 ? 'eager' : 'lazy'}
                                />
                              </EditableMedia>
                              <div className={styles.imageOverlayGlow} aria-hidden="true" />
                            </div>
                          ) : (
                            (srv as any).visualComponent
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── MOBILE EDITORIAL STREAM: Engaging, Luxury Vertical Cards & Sticky Nav ── */}
          <div className={styles.mobileStream}>
            {/* Sticky Category Pill Bar */}
            <div className={styles.mobileNavSticky}>
              <div className={styles.mobileNavPillTrack} ref={mobileNavTrackRef}>
                {rawServices.map((srv, idx) => (
                  <button
                    key={srv.id}
                    type="button"
                    className={`${styles.mobileNavPill} ${
                      idx === mobileActiveIndex ? styles.mobileNavPillActive : ''
                    }`}
                    onClick={() => scrollToMobileCard(idx)}
                    aria-label={`Jump to ${srv.name}`}
                  >
                    <span className={styles.mobileNavPillNum}>{srv.number}</span>
                    <span className={styles.mobileNavPillText}>{srv.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Editorial Service Cards */}
            <div className={styles.mobileCardsList}>
              {rawServices.map((srv, idx) => {
                const isVideoProd = srv.id === 'video-prod' || srv.id === 'reels-production' || srv.number === '05';

                return (
                  <article
                    key={srv.id}
                    id={`mobile-service-${idx}`}
                    ref={(el) => {
                      mobileCardsRef.current[idx] = el;
                    }}
                    className={`${styles.mobileCard} ${isVideoProd ? styles.mobileCardVideoProd : ''}`}
                  >
                    <div className={styles.mobileCardHeader}>
                      <span className={styles.mobileCardNumber}>
                        SERVICE {srv.number} / {rawServices.length.toString().padStart(2, '0')}
                      </span>
                      <h3 className={styles.mobileCardTitle}>
                        {isVideoProd ? (
                          <span className={styles.mobileTitleWithLogo}>
                            <img
                              src="/AD Transparent SVG.svg"
                              alt="Aranea Den"
                              className={styles.mediaTitleLogo}
                            />
                            <span className={styles.imperialText}>Imperial Visuals</span>
                          </span>
                        ) : (
                          srv.name
                        )}
                      </h3>
                      <p className={styles.mobileCardDescription}>{srv.description}</p>
                    </div>

                    {/* Visual Showcase */}
                    <div className={styles.mobileCardVisualContainer}>
                      {isVideoProd ? (
                        isMobileLayout ? <AutoplayReelMarquee isActive={true} /> : null
                      ) : srv.imageSrc ? (
                        <img
                          src={srv.imageSrc}
                          alt={srv.name}
                          className={styles.mobileVisualImage}
                          loading="lazy"
                        />
                      ) : (
                        <div className={styles.mobileVisualWrapper}>
                          {(srv as any).visualComponent}
                        </div>
                      )}
                    </div>

                    <div className={styles.mobileCardFooter}>
                      <Link to={`/services/${srv.slug}`} className={styles.exploreLink}>
                        EXPLORE FULL SERVICE &rarr;
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Desktop Progress Bar */}
          <div className={styles.bottomProgress}>
            <div ref={progressBarRef} className={styles.progressBar} />
          </div>
        </div>
      </section>
    </div>
  );
};

export default WhatWeDo;
