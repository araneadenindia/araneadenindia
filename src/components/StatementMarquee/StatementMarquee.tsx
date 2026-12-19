import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useCms } from '../../cms/CmsContext';
import { EditableField } from '../../cms/components/EditableField/EditableField';
import styles from './StatementMarquee.module.css';

gsap.registerPlugin(ScrollTrigger);

export const StatementMarquee: React.FC = () => {
  const { activeContent } = useCms();
  const statementText = activeContent.home?.marqueeText?.[0] || 'WE WEAVE YOUR DIGITAL EXCELLENCE';
  const marqueeItems = Array.from({ length: 8 }, (_, i) => ({
    id: `statement-${i}`,
    text: statementText,
  }));

  const sectionRef = useRef<HTMLElement>(null);
  const tickerRef = useRef<HTMLDivElement>(null);
  const tweenRef = useRef<gsap.core.Tween | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const ticker = tickerRef.current;
    if (!section || !ticker) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    // ── Base continuous ticker scroll (buttery linear) ──
    tweenRef.current = gsap.to(ticker, {
      xPercent: -50,
      ease: 'none',
      duration: 30,
      repeat: -1,
    });

    // ── Cinematic entrance: section fades + slides up ──
    gsap.fromTo(
      section,
      { opacity: 0, y: 40 },
      {
        opacity: 1,
        y: 0,
        duration: 0.9,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: section,
          start: 'top 88%',
          toggleActions: 'play none none none',
        },
      }
    );

    // ── Scroll-velocity speed boost: strictly scoped to section visibility (zero global spam) ──
    let resetTimer: number | null = null;
    const velocityTrigger = ScrollTrigger.create({
      trigger: section,
      start: 'top bottom',
      end: 'bottom top',
      onUpdate: (self) => {
        if (!tweenRef.current) return;
        const vel = Math.abs(self.getVelocity() / 450);
        const targetScale = 1 + Math.min(vel, 2.2);
        tweenRef.current.timeScale(targetScale);
        if (resetTimer !== null) window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          if (tweenRef.current) {
            gsap.to(tweenRef.current, {
              timeScale: 1,
              duration: 0.8,
              ease: 'power2.out',
              overwrite: 'auto',
            });
          }
        }, 120);
      },
    });

    // ── Offscreen Pause (CPU/GPU-friendly, no textShadow repaint tweening) ──
    const pulseTrigger = ScrollTrigger.create({
      trigger: section,
      start: 'top bottom',
      end: 'bottom top',
      onEnter: () => tweenRef.current?.resume(),
      onLeave: () => tweenRef.current?.pause(),
      onEnterBack: () => tweenRef.current?.resume(),
      onLeaveBack: () => tweenRef.current?.pause(),
    });

    return () => {
      if (resetTimer !== null) window.clearTimeout(resetTimer);
      tweenRef.current?.kill();
      velocityTrigger.kill();
      pulseTrigger.kill();
    };
  }, []);

  return (
    <section ref={sectionRef} className={styles.section} aria-label="Brand Statement Marquee">
      <div className={styles.inner}>
        <div ref={tickerRef} className={styles.ticker}>
          {marqueeItems.map((item, idx) => (
            <div key={item.id} className={styles.statementItem}>
              {/* Crisp Red Glowing Brand Emblem */}
              <div className={styles.glowingEmblem} aria-hidden="true">
                <img
                  src="/AD Transparent SVG.svg"
                  alt="Aranea Den Brandmark"
                  className={styles.glowingLogo}
                  loading="lazy"
                />
              </div>

              {/* Cinematic Red Glow Typography */}
              {idx === 0 ? (
                <EditableField
                  fieldPath="home.marqueeText.0"
                  fieldLabel="Marquee Statement"
                  value={statementText}
                >
                  <span className={styles.glowingText}>{item.text}</span>
                </EditableField>
              ) : (
                <span className={styles.glowingText}>{item.text}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default StatementMarquee;
