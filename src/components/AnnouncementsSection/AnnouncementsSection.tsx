import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useCms } from '../../cms/CmsContext';
import { EditableField } from '../../cms/components/EditableField/EditableField';
import { EditableMedia } from '../../cms/components/EditableMedia/EditableMedia';
import { ItemEditModal } from '../../cms/components/Modals/ItemEditModal';
import { CmsAnnouncementItem } from '../../cms/types';
import styles from './AnnouncementsSection.module.css';

gsap.registerPlugin(ScrollTrigger);

export interface AnnouncementItem {
  id: string;
  title: string;
  image: string;
  date: string;
  button_title?: string | null;
  button_link?: string | null;
}

const SAMPLE_REG_LINK = 'https://forms.gle/JSXfFGGESx6U2Mhr8';

// Fallback data shown while API loads or if CMS has no entries yet
const FALLBACK_ANNOUNCEMENTS: AnnouncementItem[] = [
  { id: 'district-youth-festival-2026', title: 'District Youth Festival – 2026', image: '/announcements/district-youth-festival-2026.jpg', date: '29 SEPTEMBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'sriyasjaan-collab', title: 'Sriyasjaan Creative Collaboration', image: '/announcements/ad-sample-announcement-1.svg', date: '24 SEPTEMBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'hackathon-2026', title: 'Aranea Code Nexus Hackathon', image: '/announcements/ad-sample-announcement-2.svg', date: '08 OCTOBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'ai-masterclass', title: 'Systems Architecture & AI Masterclass', image: '/announcements/ad-sample-announcement-3.svg', date: '16 OCTOBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'imperial-visuals-launch', title: 'AD Imperial Visuals Creative Suite', image: '/announcements/ad-sample-announcement-4.svg', date: '25 OCTOBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'iot-hardware-labs', title: 'Hardware & Embedded Solutions Lab', image: '/announcements/ad-sample-announcement-5.svg', date: '03 NOVEMBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'brand-identity-sprint', title: 'Brand Identity Sprint — Q4', image: '/announcements/ad-sample-announcement-6.svg', date: '12 NOVEMBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'web-dev-intake', title: 'Premium Web Platform Intake', image: '/announcements/ad-sample-announcement-7.svg', date: '21 NOVEMBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'digital-marketing-summit', title: 'Growth Strategy Summit', image: '/announcements/ad-sample-announcement-8.svg', date: '02 DECEMBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'mobile-app-workshop', title: 'Mobile App Development Bootcamp', image: '/announcements/ad-sample-announcement-9.svg', date: '11 DECEMBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
  { id: 'uiux-critique', title: 'Open UI/UX Design Critique', image: '/announcements/ad-sample-announcement-10.svg', date: '19 DECEMBER 2026', button_title: 'Register Now', button_link: SAMPLE_REG_LINK },
];

export const AnnouncementsSection: React.FC = () => {
  const {
    activeContent,
    isAdmin,
    isEditMode,
    isPreviewMode,
    addCollectionItem,
    duplicateCollectionItem,
    removeCollectionItem,
    updateField,
    updateCollectionItem,
  } = useCms();
  const canEdit = isAdmin && isEditMode && !isPreviewMode;

  // Inline Button Editing State
  const [isBtnModalOpen, setIsBtnModalOpen] = useState(false);
  const [editingBtnIndex, setEditingBtnIndex] = useState(0);
  const [editingBtnTitle, setEditingBtnTitle] = useState('');
  const [editingBtnLink, setEditingBtnLink] = useState('');

  // Full Announcement Editing State
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItemIndex, setEditingItemIndex] = useState(0);

  const announcementsData = activeContent.home?.announcements || {
    eyebrow: 'LATEST UPDATES',
    title: 'ANNOUNCEMENTS',
    items: [],
  };

  const rawItems = announcementsData.items && announcementsData.items.length > 0
    ? announcementsData.items
    : FALLBACK_ANNOUNCEMENTS.map((f) => ({
        id: f.id,
        title: f.title,
        media: { type: 'image' as const, url: f.image, alt: f.title },
        eventDate: f.date,
        buttonTitle: f.button_title || 'Register Now',
        buttonLink: f.button_link || SAMPLE_REG_LINK,
      }));

  const announcements: AnnouncementItem[] = rawItems.map((item) => ({
    id: item.id,
    title: item.title,
    image: item.media?.url || '/announcements/district-youth-festival-2026.jpg',
    date: item.eventDate,
    button_title: item.buttonTitle || 'Register Now',
    button_link: item.buttonLink || SAMPLE_REG_LINK,
  }));

  const handleOpenButtonModal = (e: React.MouseEvent, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    const targetItem = rawItems[index] || ({} as any);
    setEditingBtnIndex(index);
    setEditingBtnTitle(targetItem?.buttonTitle || 'Register Now');
    setEditingBtnLink(targetItem?.buttonLink || '');
    setIsBtnModalOpen(true);
  };

  const handleSaveButton = () => {
    updateField(`home.announcements.items.${editingBtnIndex}.buttonTitle`, editingBtnTitle);
    updateField(`home.announcements.items.${editingBtnIndex}.buttonLink`, editingBtnLink);
    setIsBtnModalOpen(false);
  };

  const handleOpenItemModal = (index: number) => {
    setEditingItemIndex(index);
    setIsItemModalOpen(true);
  };

  const handleSaveItem = (data: Record<string, any>) => {
    const currentItem = rawItems[editingItemIndex] || {};
    const updatedItem: CmsAnnouncementItem = {
      ...currentItem,
      id: currentItem.id || `ann-${Date.now()}`,
      title: data.title || '',
      eventDate: data.eventDate || '',
      buttonTitle: data.buttonTitle || 'Register Now',
      buttonLink: data.buttonLink || SAMPLE_REG_LINK,
      media: {
        type: 'image',
        url: data.imageUrl || currentItem.media?.url || '/announcements/district-youth-festival-2026.jpg',
        alt: data.title || 'Announcement Flyer',
      },
    };
    updateCollectionItem('home.announcements.items', editingItemIndex, updatedItem);
    setIsItemModalOpen(false);
  };

  const extendedSlides = useMemo(() => {
    if (announcements.length === 0) return [];
    return [
      announcements[announcements.length - 1],
      ...announcements,
      announcements[0],
    ];
  }, [announcements]);

  const [trackIndex, setTrackIndex] = useState(1);
  const [isTransitioning, setIsTransitioning] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalIndex, setModalIndex] = useState(0);

  const sectionRef = useRef<HTMLElement>(null);
  const touchStartXRef = useRef<number | null>(null);

  const activeRealIndex = (trackIndex - 1 + announcements.length) % announcements.length;

  const handlePrev = useCallback(() => {
    setIsTransitioning(true);
    setTrackIndex((prev) => prev - 1);
  }, []);

  const handleNext = useCallback(() => {
    setIsTransitioning(true);
    setTrackIndex((prev) => prev + 1);
  }, []);

  const goToSlide = useCallback((idx: number) => {
    setIsTransitioning(true);
    setTrackIndex(idx + 1);
  }, []);

  const handleTransitionEnd = () => {
    if (trackIndex >= extendedSlides.length - 1) {
      setIsTransitioning(false);
      setTrackIndex(1);
    } else if (trackIndex <= 0) {
      setIsTransitioning(false);
      setTrackIndex(announcements.length);
    }
  };

  useEffect(() => {
    if (!isTransitioning) {
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsTransitioning(true);
        });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isTransitioning]);

  const handleModalPrev = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      setModalIndex((prev) => (prev === 0 ? announcements.length - 1 : prev - 1));
    },
    [announcements.length]
  );

  const handleModalNext = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation();
      setModalIndex((prev) => (prev === announcements.length - 1 ? 0 : prev + 1));
    },
    [announcements.length]
  );

  const handleCardClick = (index: number) => {
    setModalIndex(index);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
  };

  // Calm editorial auto-advance every 5.5s, paused on hover, modal open, or edit mode
  useEffect(() => {
    if (isModalOpen || canEdit || isPaused || announcements.length <= 1) return;

    const interval = setInterval(() => {
      handleNext();
    }, 5500);

    return () => clearInterval(interval);
  }, [isModalOpen, canEdit, isPaused, announcements.length, handleNext]);

  // Modal keyboard controls
  useEffect(() => {
    if (!isModalOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseModal();
      } else if (e.key === 'ArrowLeft') {
        handleModalPrev();
      } else if (e.key === 'ArrowRight') {
        handleModalNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen, handleModalPrev, handleModalNext]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartXRef.current - touchEndX;

    if (Math.abs(diff) > 35) {
      if (diff > 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
    touchStartXRef.current = null;
  };

  // GSAP scroll entrance
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      const stage = section.querySelector(`.${styles.stageCard}`);
      if (stage) {
        gsap.fromTo(
          stage,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.75,
            ease: 'cubic-bezier(0.16, 1, 0.3, 1)',
            scrollTrigger: {
              trigger: section,
              start: 'top 85%',
            },
          }
        );
      }
    }, section);

    return () => ctx.revert();
  }, []);

  const activeCurrentItem = announcements[activeRealIndex];
  const activeModalItem = announcements[modalIndex];

  if (!activeCurrentItem) return null;

  return (
    <section
      ref={sectionRef}
      className={styles.section}
      aria-label="Announcements"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className={styles.container}>
        {/* Editorial Header Row */}
        <div className={styles.headerBar}>
          <div className={styles.headerLeft}>
            <EditableField
              fieldPath="home.announcements.title"
              fieldLabel="Announcements Title"
              value={announcementsData.title}
            >
              <h2 className={styles.sectionTitle}>{announcementsData.title}</h2>
            </EditableField>
          </div>

          {/* Bare Arrow Navigation */}
          <div className={styles.headerControls}>
            <div className={styles.navBtnGroup}>
              <button
                type="button"
                className={styles.navBtn}
                onClick={handlePrev}
                aria-label="Previous announcement"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>
              <button
                type="button"
                className={styles.navBtn}
                onClick={handleNext}
                aria-label="Next announcement"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Main Split Editorial Showcase */}
        <div className={styles.stageCard}>
          {/* Left: Clean Unobstructed 16:9 Visual Slider */}
          <div
            className={styles.mediaViewport}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <div
              className={styles.sliderTrack}
              style={{
                transform: `translateX(-${trackIndex * 100}%)`,
                transition: isTransitioning
                  ? 'transform 0.75s cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'none',
              }}
              onTransitionEnd={handleTransitionEnd}
            >
              {extendedSlides.map((item, idx) => {
                const origIndex =
                  idx === 0
                    ? announcements.length - 1
                    : idx === extendedSlides.length - 1
                    ? 0
                    : idx - 1;

                return (
                  <div
                    key={`${item.id}-${idx}`}
                    className={styles.mediaSlide}
                    onClick={canEdit ? undefined : () => handleCardClick(origIndex)}
                    role={canEdit ? undefined : 'button'}
                    tabIndex={canEdit ? undefined : 0}
                    onKeyDown={canEdit ? undefined : (e) => e.key === 'Enter' && handleCardClick(origIndex)}
                    aria-label={`${item.title} — Inspect full flyer`}
                  >
                    <EditableMedia
                      mediaPath={`home.announcements.items.${origIndex}.media`}
                      mediaLabel={`Announcement #${origIndex + 1} Flyer`}
                      media={rawItems[origIndex]?.media || { type: 'image', url: item.image, alt: item.title }}
                      className={styles.slideImage}
                    >
                      <img
                        src={item.image}
                        alt={item.title}
                        className={styles.slideImage}
                        loading={idx <= 2 ? 'eager' : 'lazy'}
                      />
                    </EditableMedia>

                    {!canEdit && (
                      <span className={styles.expandHint} aria-hidden="true" title="View Fullscreen">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="15 3 21 3 21 9" />
                          <polyline points="9 21 3 21 3 15" />
                          <line x1="21" y1="3" x2="14" y2="10" />
                          <line x1="3" y1="21" x2="10" y2="14" />
                        </svg>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Editorial Details Panel */}
          <div className={styles.detailsPanel}>
            <div className={styles.detailsTop}>
              <div className={styles.metaRow}>
                <EditableField
                  fieldPath={`home.announcements.items.${activeRealIndex}.eventDate`}
                  fieldLabel={`Announcement #${activeRealIndex + 1} Date`}
                  value={activeCurrentItem.date}
                >
                  <time className={styles.eventDate}>{activeCurrentItem.date}</time>
                </EditableField>
              </div>

              <h3 className={`${styles.announcementTitle} ${canEdit ? styles.titleEditable : ''}`}>
                <EditableField
                  fieldPath={`home.announcements.items.${activeRealIndex}.title`}
                  fieldLabel={`Announcement #${activeRealIndex + 1} Title`}
                  value={activeCurrentItem.title}
                >
                  <span>{activeCurrentItem.title}</span>
                </EditableField>
              </h3>
            </div>

            <div className={styles.detailsMiddle}>
              <div className={styles.actionRow}>
                {canEdit ? (
                  <button
                    type="button"
                    className={`${styles.primaryActionBtn} ${styles.primaryActionEditable}`}
                    onClick={(e) => handleOpenButtonModal(e, activeRealIndex)}
                    title={`Click to edit button text & link for "${activeCurrentItem.title}"`}
                  >
                    <span>{activeCurrentItem.button_title || 'Register Now'}</span>
                    <span className={styles.editBtnBadge}>✎ EDIT BUTTON</span>
                  </button>
                ) : (
                  <a
                    href={activeCurrentItem.button_link || SAMPLE_REG_LINK}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.primaryActionBtn}
                    title={`${activeCurrentItem.button_title || 'Register Now'} — Opens link`}
                  >
                    <span>{activeCurrentItem.button_title || 'Register Now'}</span>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="7" y1="17" x2="17" y2="7" />
                      <polyline points="7 7 17 7 17 17" />
                    </svg>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Architectural Segmented Progress Strip */}
        <div className={styles.segmentRail} role="tablist" aria-label="Announcement slides">
          {announcements.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeRealIndex === idx}
              aria-label={`${String(idx + 1).padStart(2, '0')} — ${item.title}`}
              title={`${String(idx + 1).padStart(2, '0')} · ${item.title}`}
              className={`${styles.segmentBar} ${activeRealIndex === idx ? styles.segmentBarActive : ''}`}
              onClick={() => goToSlide(idx)}
            />
          ))}
        </div>

        {canEdit && (
          <div className={styles.adminActionBar}>
            <button
              type="button"
              className={styles.adminActionBtn}
              onClick={() => handleOpenItemModal(activeRealIndex)}
              title="Edit all fields of this announcement card in a single modal"
            >
              ✎ EDIT CARD #{activeRealIndex + 1}
            </button>
            <button
              type="button"
              className={`${styles.adminActionBtn} ${styles.adminAddBtn}`}
              onClick={() => {
                const count = rawItems.length + 1;
                const newAnn: CmsAnnouncementItem = {
                  id: `ann-${Date.now()}`,
                  title: `NEW ANNOUNCEMENT 0${count}`,
                  eventDate: 'COMING SOON',
                  buttonTitle: 'Register Now',
                  buttonLink: SAMPLE_REG_LINK,
                  media: {
                    type: 'image',
                    url: '/announcements/district-youth-festival-2026.jpg',
                    alt: 'New Announcement Flyer',
                  },
                };
                addCollectionItem('home.announcements.items', newAnn);
              }}
            >
              + ADD ANNOUNCEMENT
            </button>
            <button
              type="button"
              className={styles.adminActionBtn}
              onClick={() => {
                duplicateCollectionItem('home.announcements.items', activeRealIndex);
              }}
            >
              ⧉ DUPLICATE
            </button>
            <button
              type="button"
              className={`${styles.adminActionBtn} ${styles.adminDeleteBtn}`}
              onClick={() => {
                if (window.confirm(`Delete announcement "${announcements[activeRealIndex]?.title}"?`)) {
                  removeCollectionItem('home.announcements.items', activeRealIndex);
                }
              }}
            >
              🗑 REMOVE
            </button>
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          FULL SCREEN LIGHTBOX MODAL (Clean Unobstructed Flyer + Footer Bar)
          ───────────────────────────────────────────────────────────── */}
      {isModalOpen && activeModalItem && (
        <div
          className={styles.modalOverlay}
          onClick={handleCloseModal}
          role="dialog"
          aria-modal="true"
          aria-label={activeModalItem.title}
        >
          <div
            className={styles.modalContent}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalMediaWrap}>
              <img
                src={activeModalItem.image}
                alt={activeModalItem.title}
                className={styles.modalImage}
              />

              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={handleCloseModal}
                aria-label="Close fullscreen modal"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>

              <button
                type="button"
                className={`${styles.modalNavBtn} ${styles.modalNavPrev}`}
                onClick={handleModalPrev}
                aria-label="Previous announcement"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>

              <button
                type="button"
                className={`${styles.modalNavBtn} ${styles.modalNavNext}`}
                onClick={handleModalNext}
                aria-label="Next announcement"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            </div>

            <div className={styles.modalFooterBar}>
              <div className={styles.modalMeta}>
                <span className={styles.modalDateTag}>{activeModalItem.date}</span>
                <h3 className={styles.modalTitle}>{activeModalItem.title}</h3>
              </div>

              <a
                href={activeModalItem.button_link || SAMPLE_REG_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.modalActionBtn}
                onClick={(e) => e.stopPropagation()}
                title={`${activeModalItem.button_title || 'Register Now'} — Opens link`}
              >
                <span>{activeModalItem.button_title || 'Register Now'}</span>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="7" y1="17" x2="17" y2="7" />
                  <polyline points="7 7 17 7 17 17" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          INLINE BUTTON EDIT MODAL (TITLE & TARGET LINK)
          ───────────────────────────────────────────────────────────── */}
      {isBtnModalOpen && (
        <div className={styles.btnModalOverlay} onClick={() => setIsBtnModalOpen(false)}>
          <div className={styles.btnModalCard} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className={styles.btnModalHeader}>
              <h4 className={styles.btnModalTitle}>Edit Button #{editingBtnIndex + 1}</h4>
              <button
                type="button"
                className={styles.btnModalClose}
                onClick={() => setIsBtnModalOpen(false)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className={styles.btnModalBody}>
              <div className={styles.btnFieldGroup}>
                <label className={styles.btnFieldLabel}>Button Text / Label</label>
                <input
                  type="text"
                  className={styles.btnModalInput}
                  value={editingBtnTitle}
                  onChange={(e) => setEditingBtnTitle(e.target.value)}
                  placeholder="e.g. Register Now, Learn More"
                  autoFocus
                />
              </div>
              <div className={styles.btnFieldGroup}>
                <label className={styles.btnFieldLabel}>Button Target URL (Link)</label>
                <input
                  type="text"
                  className={styles.btnModalInput}
                  value={editingBtnLink}
                  onChange={(e) => setEditingBtnLink(e.target.value)}
                  placeholder="https://forms.gle/... or /contact"
                />
              </div>
            </div>
            <div className={styles.btnModalFooter}>
              <button
                type="button"
                className={styles.btnModalCancel}
                onClick={() => setIsBtnModalOpen(false)}
              >
                CANCEL
              </button>
              <button
                type="button"
                className={styles.btnModalSave}
                onClick={handleSaveButton}
              >
                SAVE CHANGES
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          FULL ANNOUNCEMENT ITEM EDIT MODAL
          ───────────────────────────────────────────────────────────── */}
      <ItemEditModal
        isOpen={isItemModalOpen}
        title={`Edit Announcement #${editingItemIndex + 1}`}
        initialData={{
          title: rawItems[editingItemIndex]?.title || '',
          imageUrl: rawItems[editingItemIndex]?.media?.url || '',
          eventDate: rawItems[editingItemIndex]?.eventDate || '',
          buttonTitle: rawItems[editingItemIndex]?.buttonTitle || 'Register Now',
          buttonLink: rawItems[editingItemIndex]?.buttonLink || SAMPLE_REG_LINK,
        }}
        fields={[
          { key: 'title', label: 'Announcement Title', type: 'textarea', placeholder: 'Event or program title' },
          { key: 'imageUrl', label: 'Flyer Image URL', type: 'text', placeholder: '/announcements/... or Cloudinary URL' },
          { key: 'eventDate', label: 'Event Date / Schedule', type: 'text', placeholder: 'e.g. 29 SEPTEMBER 2026' },
          { key: 'buttonTitle', label: 'Button Title / Label', type: 'text', placeholder: 'e.g. Register Now' },
          { key: 'buttonLink', label: 'Button Target URL', type: 'text', placeholder: 'https://... or /contact' },
        ]}
        onSave={handleSaveItem}
        onClose={() => setIsItemModalOpen(false)}
      />
    </section>
  );
};

export default AnnouncementsSection;
