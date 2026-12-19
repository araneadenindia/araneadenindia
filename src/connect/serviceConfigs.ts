import { ServiceCategoryConfig, ServiceCategoryId } from './types';

/**
 * Configurable service definitions for all 8 Aranea Den services.
 * Adding or adjusting fields here dynamically updates the CEO task form
 * and employee task detail view without duplicating task systems.
 */
export const SERVICE_CATEGORIES: ServiceCategoryConfig[] = [
  {
    id: 'web_development',
    label: 'Web Development',
    shortLabel: 'Web Dev',
    description: 'Websites, web apps, portals, and full-stack builds.',
    fields: [
      { key: 'projectUrl', label: 'Project URL', type: 'url', placeholder: 'https://staging.example.com' },
      { key: 'techStack', label: 'Technology Stack', type: 'text', placeholder: 'React, TypeScript, Firebase, Node.js', required: true },
      { key: 'requiredPages', label: 'Required Pages / Modules', type: 'textarea', placeholder: 'Home, Pricing, Dashboard, Checkout...' },
      { key: 'repositoryUrl', label: 'Repository / Reference URL', type: 'url', placeholder: 'https://github.com/org/repo' },
    ],
  },
  {
    id: 'mobile_app_development',
    label: 'Mobile App Development',
    shortLabel: 'Mobile App',
    description: 'Android, iOS, and cross-platform mobile applications.',
    fields: [
      {
        key: 'platform',
        label: 'Target Platform',
        type: 'select',
        options: ['Android', 'iOS', 'Android & iOS (Cross-Platform)'],
        required: true,
      },
      { key: 'targetFunctionality', label: 'Target Functionality', type: 'textarea', placeholder: 'Key screens, flows, APIs, notifications...' },
      { key: 'buildVersion', label: 'Build / Version Details', type: 'text', placeholder: 'v1.2.0-beta (Build 14)' },
      { key: 'referenceUrl', label: 'Repo / Build Distribution Link', type: 'url', placeholder: 'https://...' },
    ],
  },
  {
    id: 'ui_ux_design',
    label: 'UI/UX Design',
    shortLabel: 'UI/UX',
    description: 'Wireframes, prototypes, design systems, and interfaces.',
    fields: [
      { key: 'figmaLink', label: 'Figma / Design File Link', type: 'url', placeholder: 'https://www.figma.com/file/...', required: true },
      { key: 'screensRequired', label: 'Screens Required', type: 'textarea', placeholder: 'Login, Onboarding (3 steps), Dashboard, Settings...' },
      { key: 'designReferences', label: 'Design References / Notes', type: 'textarea', placeholder: 'Style direction, brand guidelines, moodboard URLs...' },
    ],
  },
  {
    id: 'digital_marketing',
    label: 'Digital Marketing',
    shortLabel: 'Marketing',
    description: 'Campaigns, SEO, paid media, and social growth initiatives.',
    fields: [
      {
        key: 'platform',
        label: 'Primary Platform',
        type: 'select',
        options: ['Instagram', 'Meta Ads', 'Google Ads', 'YouTube', 'LinkedIn', 'Multi-Platform'],
        required: true,
      },
      { key: 'campaignObjective', label: 'Campaign Objective', type: 'text', placeholder: 'Lead generation, brand awareness, conversions...' },
      { key: 'targetAudience', label: 'Target Audience', type: 'textarea', placeholder: 'Age group, location, interests, persona...' },
      { key: 'deliverables', label: 'Deliverables', type: 'textarea', placeholder: 'Ad copies, creatives, weekly report, UTM sheet...' },
    ],
  },
  {
    id: 'reels_ad_imperial',
    label: 'Reels – Ad Imperial Visuals',
    shortLabel: 'Reels',
    description: 'High-impact short-form reels and vertical ad visuals.',
    fields: [
      { key: 'duration', label: 'Video Duration', type: 'text', placeholder: 'e.g. 30 sec / 45 sec', required: true },
      {
        key: 'aspectRatio',
        label: 'Aspect Ratio',
        type: 'select',
        options: ['9:16 (Vertical)', '1:1 (Square)', '4:5 (Portrait)', '16:9 (Landscape)'],
        required: true,
      },
      { key: 'script', label: 'Script / Hook Notes', type: 'textarea', placeholder: 'Opening hook, scenes, voiceover, CTA...' },
      { key: 'references', label: 'Reference Links', type: 'textarea', placeholder: 'Audio track, inspiration reel URLs...' },
    ],
  },
  {
    id: 'video_production',
    label: 'Video Production',
    shortLabel: 'Video',
    description: 'Commercial shoots, brand films, edits, and post-production.',
    fields: [
      {
        key: 'format',
        label: 'Output Format',
        type: 'select',
        options: ['4K MP4 (16:9)', '1080p MP4 (16:9)', 'Vertical Cut (9:16)', 'ProRes Master', 'Multi-Format Package'],
        required: true,
      },
      { key: 'duration', label: 'Target Duration', type: 'text', placeholder: 'e.g. 2 min 30 sec' },
      { key: 'productionRequirements', label: 'Production Requirements', type: 'textarea', placeholder: 'Color grading, subtitles, B-roll, SFX, music licensing...' },
    ],
  },
  {
    id: 'live_streaming',
    label: 'Live Streaming & Broadcasting',
    shortLabel: 'Live Stream',
    description: 'Multi-cam broadcasts, event streams, and technical production.',
    fields: [
      { key: 'eventDate', label: 'Broadcast / Event Date', type: 'date', required: true },
      {
        key: 'platform',
        label: 'Streaming Platform',
        type: 'select',
        options: ['YouTube Live', 'Instagram Live', 'Zoom / Webinar', 'RTMP Multi-Stream', 'Custom Embed'],
        required: true,
      },
      { key: 'streamingRequirements', label: 'Streaming & Technical Requirements', type: 'textarea', placeholder: 'Overlays, camera count, audio feeds, bitrate, backup link...' },
    ],
  },
  {
    id: 'iot_hardware',
    label: 'IoT & Smart Hardware Prototyping',
    shortLabel: 'IoT / Hardware',
    description: 'Embedded systems, sensors, PCBs, and connected prototypes.',
    fields: [
      { key: 'hardwareComponents', label: 'Hardware Components', type: 'textarea', placeholder: 'ESP32, sensors, actuators, power supply, enclosure...', required: true },
      { key: 'prototypeRequirements', label: 'Prototype Requirements', type: 'textarea', placeholder: 'Functional goals, demo conditions, form factor...' },
      { key: 'technicalSpecifications', label: 'Technical Specifications', type: 'textarea', placeholder: 'Voltage, protocols (MQTT/BLE/Wi-Fi), firmware stack...' },
    ],
  },
];

export const SERVICE_CATEGORY_MAP: Record<ServiceCategoryId, ServiceCategoryConfig> =
  SERVICE_CATEGORIES.reduce((acc, cfg) => {
    acc[cfg.id] = cfg;
    return acc;
  }, {} as Record<ServiceCategoryId, ServiceCategoryConfig>);

export function getServiceConfig(id: ServiceCategoryId): ServiceCategoryConfig {
  return SERVICE_CATEGORY_MAP[id] || SERVICE_CATEGORIES[0];
}
