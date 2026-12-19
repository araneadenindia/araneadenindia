import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useCms } from '../../cms/CmsContext';
import { EditableField } from '../../cms/components/EditableField/EditableField';
import { EditableMedia } from '../../cms/components/EditableMedia/EditableMedia';
import { EditableCollection } from '../../cms/components/EditableCollection/EditableCollection';
import styles from './AdExperiencesSection.module.css';

gsap.registerPlugin(ScrollTrigger);

export interface ShowcaseExperience {
  id: string;
  client: string;
  tag: string;
  title: string;
  matter: string;
  imageSrc: string;
  linkUrl: string;
  isExternal?: boolean;
}

export const SHOWCASE_DATA: ShowcaseExperience[] = [
  {
    id: 'exp-pooja',
    client: 'Pooja Productions',
    tag: 'FILM & ENTERTAINMENT',
    title: 'Pooja Productions',
    matter:
      'Responsive film production flagship and streaming preview archive engineered for fast media playback, crisp typography, and effortless catalog browsing.',
    imageSrc: '/portfolio-thumbs/pooja.jpg',
    linkUrl: 'https://poojaproductions.com',
    isExternal: true,
  },
  {
    id: 'exp-ceo-expos',
    client: 'CEO Expos',
    tag: 'EXHIBITIONS & SUMMITS',
    title: 'CEO Expos',
    matter:
      'End-to-end digital infrastructure powering exhibitor booth bookings, visitor registration, dynamic pass generation, and live summit coverage across Andhra Pradesh.',
    imageSrc: '/portfolio-thumbs/creators.jpg',
    linkUrl: 'https://creatorseventsorganization.vercel.app/',
    isExternal: true,
  },
  {
    id: 'exp-meghana',
    client: 'Meghana Builders',
    tag: 'REAL ESTATE & INFRASTRUCTURE',
    title: 'Meghana Builders',
    matter:
      'Property showcase and client inquiry platform built with Next.js, featuring interactive floor plan views, project specifications, and fast mobile navigation.',
    imageSrc: '/portfolio-thumbs/meghana.jpg',
    linkUrl: 'https://meghanabuilders.com',
    isExternal: true,
  },
  {
    id: 'exp-jk-restaurant',
    client: 'Thor Indian Cuisine',
    tag: 'HOSPITALITY & DINING',
    title: 'Thor Indian Cuisine',
    matter:
      'Synchronized digital dining presence with visual menu architecture, table reservation flows, and geo-targeted campaigns designed to drive restaurant footfall.',
    imageSrc: '/portfolio-thumbs/thor.jpg',
    linkUrl: 'https://thor-indian-cuisinse.firebaseapp.com',
    isExternal: true,
  },
];

function formatHostLabel(url: string): string {
  try {
    if (url.startsWith('http')) {
      return new URL(url).hostname.replace(/^www\./, '');
    }
    return `araneaden.com${url}`;
  } catch {
    return 'araneaden.com';
  }
}

export const AdExperiencesSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      if (headerRef.current) {
        gsap.fromTo(
          headerRef.current,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.75,
            ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
            scrollTrigger: {
              trigger: headerRef.current,
              start: 'top 86%',
            },
          }
        );
      }

      const cards = section.querySelectorAll(`.${styles.showcaseCard}`);
      cards.forEach((card) => {
        gsap.fromTo(
          card,
          { opacity: 0, y: 28 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
            scrollTrigger: {
              trigger: card,
              start: 'top 88%',
            },
          }
        );
      });
    }, section);

    return () => ctx.revert();
  }, []);

  const { activeContent } = useCms();
  const expData = activeContent?.home?.experiences;
  const rawItems = expData?.items?.length ? expData.items : SHOWCASE_DATA;
  const items = rawItems.map((item, idx) => {
    const fallback = SHOWCASE_DATA[idx];
    const cleanImage =
      item.id === 'exp-jk-restaurant' && item.imageSrc === '/portfolio-thumbs/cornercraft.jpg'
        ? '/portfolio-thumbs/thor.jpg'
        : item.imageSrc;
    return {
      ...item,
      imageSrc: cleanImage || fallback?.imageSrc || '/portfolio-thumbs/pooja.jpg',
    };
  });

  const cleanEyebrow =
    !expData?.eyebrow || expData.eyebrow === 'CASE STUDIES // 2026'
      ? 'SELECTED WORK'
      : expData.eyebrow;

  const cleanTitle =
    !expData?.title || expData.title === 'AD EXPERIENCES SHOWCASE'
      ? 'AD EXPERIENCES'
      : expData.title;

  const cleanSubtitle =
    !expData?.subtitle ||
    expData.subtitle.startsWith('Editorial deep-dives into recent flagships')
      ? 'Flagship web platforms, digital systems, and brand experiences crafted for ambitious businesses.'
      : expData.subtitle;

  const createDefaultExperience = () => ({
    id: `exp-${Date.now()}`,
    client: 'New Client',
    tag: 'DIGITAL PLATFORM',
    title: 'New Flagship Project',
    matter:
      'Designed and engineered a clean, high-performance digital platform connecting brand strategy with modern web architecture.',
    imageSrc: '/portfolio-thumbs/pooja.jpg',
    linkUrl: 'https://araneaden.com',
    isExternal: true,
  });

  return (
    <section
      ref={sectionRef}
      id="work"
      className={styles.section}
      aria-labelledby="ad-experiences-heading"
    >
      <div className={styles.container}>
        {/* Clean Editorial Header */}
        <div ref={headerRef} className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.eyebrow}>
              <span className={styles.marker} aria-hidden="true" />
              <EditableField
                fieldPath="home.experiences.eyebrow"
                fieldLabel="Section Eyebrow"
                value={cleanEyebrow}
              >
                <span className={styles.eyebrowText}>{cleanEyebrow}</span>
              </EditableField>
            </div>

            <EditableField
              fieldPath="home.experiences.title"
              fieldLabel="Section Title"
              value={cleanTitle}
            >
              <h2 id="ad-experiences-heading" className={styles.heading}>
                {cleanTitle}
              </h2>
            </EditableField>

            <EditableField
              fieldPath="home.experiences.subtitle"
              fieldLabel="Section Subtitle"
              value={cleanSubtitle}
            >
              <p className={styles.headerDescription}>{cleanSubtitle}</p>
            </EditableField>
          </div>

          <Link to="/portfolio" className={styles.allWorkLink}>
            <span>FULL PORTFOLIO</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        {/* Clean Split Architectural Case Study Cards */}
        <EditableCollection
          collectionPath="home.experiences.items"
          itemTypeLabel="Case Study"
          items={items}
          createDefaultItem={createDefaultExperience}
          containerClassName={styles.showcaseList}
          renderItem={(item, index) => {
            const hostLabel = formatHostLabel(item.linkUrl);
            const cleanCardTitle = item.title.includes(' — ')
              ? item.title.split(' — ')[0]
              : item.title;

            return (
              <article key={item.id} className={styles.showcaseCard}>
                {/* Left Column: Index + Title + Concise Matter + Flat CTA */}
                <div className={styles.matterCol}>
                  <div className={styles.matterTop}>
                    <div className={styles.cardMetaRow}>
                      <span className={styles.cardIndex}>
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className={styles.metaRule} aria-hidden="true" />
                      <EditableField
                        fieldPath={`home.experiences.items.${index}.client`}
                        fieldLabel="Client Name"
                        value={item.client || cleanCardTitle}
                      >
                        <span className={styles.cardClient}>{item.client || cleanCardTitle}</span>
                      </EditableField>
                    </div>

                    <EditableField
                      fieldPath={`home.experiences.items.${index}.title`}
                      fieldLabel="Project Title"
                      value={cleanCardTitle}
                    >
                      <h3 className={styles.cardTitle}>{cleanCardTitle}</h3>
                    </EditableField>

                    <EditableField
                      fieldPath={`home.experiences.items.${index}.matter`}
                      fieldLabel="Project Summary"
                      value={item.matter}
                      isTextarea={true}
                      isBlock={true}
                    >
                      <p className={styles.cardMatter}>{item.matter}</p>
                    </EditableField>
                  </div>

                  <div className={styles.cardActionRow}>
                    {item.isExternal ? (
                      <a
                        href={item.linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.visitBtn}
                        aria-label={`Visit ${cleanCardTitle}`}
                      >
                        <span>VISIT SITE</span>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                          <line x1="7" y1="17" x2="17" y2="7" />
                          <polyline points="7 7 17 7 17 17" />
                        </svg>
                      </a>
                    ) : (
                      <Link
                        to={item.linkUrl}
                        className={styles.visitBtn}
                        aria-label={`Explore ${cleanCardTitle}`}
                      >
                        <span>EXPLORE</span>
                        <span aria-hidden="true">→</span>
                      </Link>
                    )}
                  </div>
                </div>

                {/* Right Column: Curated Studio Viewport Frame */}
                <div className={styles.imageStage}>
                  <div className={styles.browserFrame}>
                    <div className={styles.browserBar} aria-hidden="true">
                      <span className={styles.browserDots}>
                        <i />
                        <i />
                        <i />
                      </span>
                      <span className={styles.browserHost}>{hostLabel}</span>
                    </div>

                    <div className={styles.browserViewport}>
                      <EditableMedia
                        mediaPath={`home.experiences.items.${index}.imageSrc`}
                        mediaLabel={`${cleanCardTitle} Visual`}
                        media={{ type: 'image', url: item.imageSrc }}
                        supportedTypes={['image']}
                      >
                        <img
                          src={item.imageSrc}
                          alt={cleanCardTitle}
                          loading="lazy"
                          className={styles.cardImage}
                        />
                      </EditableMedia>
                    </div>
                  </div>
                </div>
              </article>
            );
          }}
        />
      </div>
    </section>
  );
};

export default AdExperiencesSection;
