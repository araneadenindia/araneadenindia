import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useCms } from '../../cms/CmsContext';
import { EditableField } from '../../cms/components/EditableField/EditableField';
import styles from './AraneaSystem.module.css';

gsap.registerPlugin(ScrollTrigger);

interface PhilosophyStage {
  number: string;
  name: string;
  summary: string;
}

const DEFAULT_STAGES: PhilosophyStage[] = [
  {
    number: '01',
    name: 'STRATEGY',
    summary: 'Understand the business, identify opportunities, and define a clear digital direction.',
  },
  {
    number: '02',
    name: 'DESIGN',
    summary: 'Create intuitive, distinctive experiences that connect with people.',
  },
  {
    number: '03',
    name: 'BUILD',
    summary: 'Develop scalable websites, applications, and digital solutions with precision.',
  },
  {
    number: '04',
    name: 'GROW',
    summary: 'Improve performance, strengthen visibility, and evolve through continuous refinement.',
  },
];

const StageIcon: React.FC<{ index: number }> = ({ index }) => {
  switch (index) {
    case 0:
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="12 3 3 8 12 13 21 8 12 3" />
          <polyline points="3 12.5 12 17.5 21 12.5" />
          <polyline points="3 17 12 22 21 17" />
        </svg>
      );
    case 1:
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 19l7-7 3 3-7 7-3-3z" />
          <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
          <path d="M2 2l7.586 7.586" />
          <circle cx="11" cy="11" r="2" />
        </svg>
      );
    case 2:
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
          <line x1="14" y1="4" x2="10" y2="20" />
        </svg>
      );
    default:
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="15" width="3" height="5" rx="0.5" />
          <rect x="8.5" y="12" width="3" height="8" rx="0.5" />
          <rect x="13.5" y="8.5" width="3" height="11.5" rx="0.5" />
          <rect x="18.5" y="4.5" width="3" height="15.5" rx="0.5" />
        </svg>
      );
  }
};

/**
 * Generates layered flowing silk-strand ribbons for the background SVG
 */
function buildFlowingWebPaths(
  count: number,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  spread: number
) {
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const offset = (t - 0.5) * spread;
    const c1x = startX + (endX - startX) * 0.28 + offset * 0.9;
    const c1y = startY + (endY - startY) * 0.62 - offset * 0.55;
    const c2x = startX + (endX - startX) * 0.68 - offset * 0.45;
    const c2y = startY + (endY - startY) * 0.22 + offset * 0.7;
    return {
      d: `M ${startX + offset * 0.2},${startY - offset * 0.1} C ${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${endX - offset * 0.35},${endY + offset * 0.2}`,
      isAccent: i === Math.floor(count * 0.3) || i === Math.floor(count * 0.72),
      opacity: Number((0.06 + (1 - Math.abs(t - 0.5) * 2) * 0.16).toFixed(3)),
    };
  });
}

function buildOrbArcs(hubX: number, hubY: number, spokesDeg: number[], radii: number[]) {
  const rads = spokesDeg.map((d) => (d * Math.PI) / 180);
  const maxR = radii[radii.length - 1] + 80;
  const spokes = rads.map((a) => ({
    x1: hubX,
    y1: hubY,
    x2: Number((hubX + maxR * Math.cos(a)).toFixed(1)),
    y2: Number((hubY + maxR * Math.sin(a)).toFixed(1)),
  }));
  const rings = radii.map((r, rIdx) => {
    const segs: string[] = [];
    for (let i = 0; i < rads.length - 1; i++) {
      const a1 = rads[i];
      const a2 = rads[i + 1];
      const x1 = hubX + r * Math.cos(a1);
      const y1 = hubY + r * Math.sin(a1);
      const x2 = hubX + r * Math.cos(a2);
      const y2 = hubY + r * Math.sin(a2);
      const midA = (a1 + a2) / 2;
      const sagR = r * 0.86;
      const cx = hubX + sagR * Math.cos(midA);
      const cy = hubY + sagR * Math.sin(midA);
      segs.push(
        i === 0
          ? `M ${x1.toFixed(1)},${y1.toFixed(1)} Q ${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`
          : `Q ${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`
      );
    }
    return {
      d: segs.join(' '),
      accent: rIdx === 2 || rIdx === 4,
      opacity: Number(Math.max(0.05, 0.14 - rIdx * 0.015).toFixed(3)),
    };
  });
  return { spokes, rings };
}

function renderEcosystemHeadline(rawTitle: string): React.ReactNode {
  const upper = (rawTitle || 'A CONNECTED APPROACH TO DIGITAL EXCELLENCE').trim();
  const key = 'DIGITAL EXCELLENCE';
  const idx = upper.toUpperCase().indexOf(key);
  if (idx !== -1) {
    const before = upper.slice(0, idx).trim();
    const match = upper.slice(idx, idx + key.length);
    const after = upper.slice(idx + key.length).trim();
    return (
      <>
        {before && <span className={styles.headlineLine}>{before}</span>}
        <span className={`${styles.headlineLine} ${styles.headlineAccent}`}>
          {match}
          {after ? ` ${after}` : ''}
        </span>
      </>
    );
  }
  const words = upper.split(/\s+/);
  if (words.length <= 2) return <span className={styles.headlineAccent}>{upper}</span>;
  return (
    <>
      <span className={styles.headlineLine}>{words.slice(0, -2).join(' ')}</span>
      <span className={`${styles.headlineLine} ${styles.headlineAccent}`}>
        {words.slice(-2).join(' ')}
      </span>
    </>
  );
}

export const AraneaSystem: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const webLayerRef = useRef<SVGSVGElement>(null);
  const timelineLineRef = useRef<HTMLDivElement>(null);
  const spiderRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const { activeContent } = useCms();
  const phil = activeContent?.home?.philosophy;
  const stages = (phil?.stages?.length ? phil.stages : DEFAULT_STAGES).slice(0, 4);

  const eyebrowText = phil?.eyebrow || 'THE ARANEA ECOSYSTEM';
  const headlineText = phil?.title || 'A CONNECTED APPROACH TO DIGITAL EXCELLENCE';
  const subtitleText =
    phil?.subtitle ||
    'Disciplines do not live in silos. From high-throughput web engineering to cinematic brand media, we connect strategy, craft, and technology into an enduring digital presence.';

  // Layered procedural SVG web geometry (zero external assets, ultra-lightweight)
  const webGeometry = useMemo(() => {
    const sweepMain = buildFlowingWebPaths(11, 1460, -30, 520, 470, 220);
    const sweepLower = buildFlowingWebPaths(7, -40, 620, 460, 810, 140);
    const upperRightOrb = buildOrbArcs(
      1180,
      -40,
      [112, 128, 144, 160, 176, 192],
      [120, 185, 255, 330, 410]
    );
    return { sweepMain, sweepLower, upperRightOrb };
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      // Staggered editorial header reveal
      gsap.fromTo(
        `.${styles.revealHeader}`,
        { opacity: 0, y: 22 },
        {
          opacity: 1,
          y: 0,
          duration: 0.72,
          stagger: 0.1,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: section,
            start: 'top 80%',
            once: true,
          },
        }
      );

      // Progressive connecting timeline line draw
      if (timelineLineRef.current) {
        gsap.fromTo(
          timelineLineRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 1.05,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: `.${styles.timelineWrap}`,
              start: 'top 86%',
              once: true,
            },
          }
        );
      }

      // Sequential node illumination
      gsap.fromTo(
        `.${styles.timelineNode}`,
        { opacity: 0, scale: 0.5 },
        {
          opacity: 1,
          scale: 1,
          duration: 0.45,
          stagger: 0.14,
          ease: 'back.out(1.6)',
          scrollTrigger: {
            trigger: `.${styles.timelineWrap}`,
            start: 'top 86%',
            once: true,
          },
        }
      );

      // Sequential card entrance with subtle vertical lift
      gsap.fromTo(
        `.${styles.stageCard}`,
        { opacity: 0, y: 26 },
        {
          opacity: 1,
          y: 0,
          duration: 0.65,
          stagger: 0.11,
          ease: 'power3.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: `.${styles.cardsGrid}`,
            start: 'top 88%',
            once: true,
          },
        }
      );

      // Gentle scroll-linked vertical parallax on background web & suspended spider
      if (webLayerRef.current) {
        gsap.to(webLayerRef.current, {
          y: -28,
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.2,
          },
        });
      }

      if (spiderRef.current) {
        gsap.to(spiderRef.current, {
          y: 42,
          ease: 'none',
          scrollTrigger: {
            trigger: section,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.25,
          },
        });
      }
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="philosophy"
      className={styles.section}
      aria-labelledby="aranea-ecosystem-heading"
    >
      {/* Signature Multi-Layer SVG Spider Web Environment */}
      <div className={styles.bgEnvironment} aria-hidden="true">
        <svg
          ref={webLayerRef}
          className={styles.webSvg}
          viewBox="0 0 1440 820"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="ecoSilkRed" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#df2531" stopOpacity="0.68" />
              <stop offset="48%" stopColor="#df2531" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#df2531" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="ecoSilkSilver" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#C8C9D2" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <filter id="ecoWebGlow" x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Upper-right delicate orb-weaver depth layer */}
          <g>
            {webGeometry.upperRightOrb.spokes.map((s, i) => (
              <line
                key={`us-${i}`}
                x1={s.x1}
                y1={s.y1}
                x2={s.x2}
                y2={s.y2}
                stroke={i % 2 === 0 ? 'rgba(223,37,49,0.16)' : 'rgba(255,255,255,0.08)'}
                strokeWidth="0.7"
              />
            ))}
            {webGeometry.upperRightOrb.rings.map((r, i) => (
              <path
                key={`ur-${i}`}
                d={r.d}
                stroke={r.accent ? 'rgba(223,37,49,0.22)' : `rgba(255,255,255,${r.opacity})`}
                strokeWidth={r.accent ? '0.85' : '0.65'}
              />
            ))}
          </g>

          {/* Flowing diagonal silk-strand sweep behind timeline */}
          <g className={styles.webBreathGroup}>
            {webGeometry.sweepMain.map((strand, i) => (
              <path
                key={`sm-${i}`}
                d={strand.d}
                stroke={strand.isAccent ? 'url(#ecoSilkRed)' : 'url(#ecoSilkSilver)'}
                strokeWidth={strand.isAccent ? '1.2' : '0.75'}
                opacity={strand.isAccent ? 0.92 : strand.opacity * 2.1}
                filter={strand.isAccent ? 'url(#ecoWebGlow)' : undefined}
              />
            ))}
          </g>

          {/* Subtle lower-left balancing silk sweep */}
          <g>
            {webGeometry.sweepLower.map((strand, i) => (
              <path
                key={`sl-${i}`}
                d={strand.d}
                stroke={strand.isAccent ? 'rgba(223,37,49,0.16)' : 'rgba(255,255,255,0.065)'}
                strokeWidth={strand.isAccent ? '0.85' : '0.6'}
              />
            ))}
          </g>
        </svg>

        {/* Restrained ambient upper-right glow */}
        <div className={styles.ambientCrimsonGlow} />

        {/* Subtle bottom architectural floor horizon */}
        <div className={styles.bottomHorizonLine} />
      </div>

      {/* Restrained Suspended Spider near upper-right */}
      <div ref={spiderRef} className={styles.hangingSpiderWrap} aria-hidden="true">
        <div className={styles.spiderSilkThread} />
        <div className={styles.spiderSway}>
          <svg width="46" height="52" viewBox="0 0 48 54" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="ecoSpiderBody" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ff4754" />
                <stop offset="42%" stopColor="#b91622" />
                <stop offset="100%" stopColor="#260508" />
              </linearGradient>
              <linearGradient id="ecoSpiderHead" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#52525c" />
                <stop offset="55%" stopColor="#18181c" />
                <stop offset="100%" stopColor="#09090b" />
              </linearGradient>
            </defs>
            {/* 8 Jointed legs */}
            <g stroke="#df2531" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20.5 22 L12.5 14.5 L8.5 7.5" />
              <path d="M27.5 22 L35.5 14.5 L39.5 7.5" />
              <path d="M19.5 24 L8.5 20.5 L4 26.5" />
              <path d="M28.5 24 L39.5 20.5 L44 26.5" />
              <path d="M19.5 26.5 L9.5 30 L5.5 38.5" />
              <path d="M28.5 26.5 L38.5 30 L42.5 38.5" />
              <path d="M20.5 28.5 L12.5 38 L10.5 47" />
              <path d="M27.5 28.5 L35.5 38 L37.5 47" />
            </g>
            {/* Abdomen */}
            <ellipse cx="24" cy="31.5" rx="6.6" ry="8.4" fill="url(#ecoSpiderBody)" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
            <ellipse cx="22.1" cy="28.2" rx="1.8" ry="3.2" fill="rgba(255,255,255,0.28)" transform="rotate(-12 22.1 28.2)" />
            {/* Cephalothorax */}
            <ellipse cx="24" cy="21" rx="4.4" ry="4.1" fill="url(#ecoSpiderHead)" stroke="#df2531" strokeWidth="0.6" />
            {/* Subtle glowing eyes */}
            <circle cx="22.4" cy="18.6" r="0.85" fill="#ff4d5a" />
            <circle cx="25.6" cy="18.6" r="0.85" fill="#ff4d5a" />
          </svg>
        </div>
      </div>

      {/* Main Content Container */}
      <div className={styles.container}>
        {/* 1. Editorial Header */}
        <div className={styles.headerBlock}>
          <div className={`${styles.eyebrow} ${styles.revealHeader}`}>
            <span className={styles.marker} aria-hidden="true" />
            <EditableField
              fieldPath="home.philosophy.eyebrow"
              fieldLabel="Philosophy Eyebrow"
              value={eyebrowText}
            >
              <span className={styles.eyebrowText}>{eyebrowText}</span>
            </EditableField>
            <span className={styles.eyebrowLine} aria-hidden="true" />
          </div>

          <EditableField
            fieldPath="home.philosophy.title"
            fieldLabel="Philosophy Headline"
            value={headlineText}
          >
            <h2
              id="aranea-ecosystem-heading"
              className={`${styles.headline} ${styles.revealHeader}`}
            >
              {renderEcosystemHeadline(headlineText)}
            </h2>
          </EditableField>

          <EditableField
            fieldPath="home.philosophy.subtitle"
            fieldLabel="Philosophy Subtext"
            value={subtitleText}
            isTextarea={true}
            isBlock={true}
          >
            <p className={`${styles.subtext} ${styles.revealHeader}`}>{subtitleText}</p>
          </EditableField>
        </div>

        {/* 2. Connecting Horizontal Timeline (Desktop: 4 nodes centered above each card) */}
        <div className={styles.timelineWrap} aria-hidden="true">
          <div className={styles.timelineTrack} />
          <div ref={timelineLineRef} className={styles.timelineProgressLine} />
          <div className={styles.timelineNodesGrid}>
            {stages.map((stage, idx) => {
              const isHighlighted = idx === activeIndex;
              return (
                <div key={`node-${stage.number}`} className={styles.timelineNodeSlot}>
                  <span
                    className={`${styles.timelineNode} ${
                      isHighlighted ? styles.timelineNodeActive : ''
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Four Equally Sized Ecosystem Stage Cards */}
        <div className={styles.cardsGrid}>
          {stages.map((stage, idx) => {
            const isHighlighted = idx === activeIndex;

            return (
              <article
                key={stage.number}
                onMouseEnter={() => setActiveIndex(idx)}
                onFocus={() => setActiveIndex(idx)}
                tabIndex={0}
                className={`${styles.stageCard} ${isHighlighted ? styles.stageCardActive : ''}`}
              >
                {/* Mobile-only vertical timeline node */}
                <span className={styles.mobileTimelineDot} aria-hidden="true" />

                <div className={styles.cardTop}>
                  <span className={styles.stageNumber}>{stage.number}</span>
                  <div className={styles.iconWrap}>
                    <StageIcon index={idx} />
                  </div>
                </div>

                <div className={styles.cardBody}>
                  <EditableField
                    fieldPath={`home.philosophy.stages.${idx}.name`}
                    fieldLabel="Stage Name"
                    value={stage.name}
                  >
                    <h3 className={styles.stageName}>{stage.name}</h3>
                  </EditableField>

                  <EditableField
                    fieldPath={`home.philosophy.stages.${idx}.summary`}
                    fieldLabel="Stage Summary"
                    value={stage.summary}
                    isTextarea={true}
                    isBlock={true}
                  >
                    <p className={styles.stageSummary}>{stage.summary}</p>
                  </EditableField>
                </div>

                <div className={styles.cardFooter} aria-hidden="true">
                  <span className={styles.stageArrow}>&rarr;</span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default AraneaSystem;
