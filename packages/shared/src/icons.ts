// Auto-generated from mockups/icons/*.svg — simple modern Pariseva icon set.

export interface SvgPathElement {
  tag: 'path';
  d: string;
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeOpacity?: number;
  strokeWidth?: number;
  strokeLinecap?: 'round' | 'butt' | 'square';
  strokeLinejoin?: 'round' | 'miter' | 'bevel';
}

export interface SvgCircleElement {
  tag: 'circle';
  cx: number;
  cy: number;
  r: number;
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeOpacity?: number;
  strokeWidth?: number;
}

export interface SvgRectElement {
  tag: 'rect';
  x?: number;
  y?: number;
  width: number;
  height: number;
  rx?: number;
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeWidth?: number;
}

export type IconSvgElement = SvgPathElement | SvgCircleElement | SvgRectElement;

export interface IconDefinition {
  viewBox: string;
  primaryColor: string;
  elements: readonly IconSvgElement[];
}

export const PARISEVA_ICONS = {
  'adm-audit': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'path',
        d: 'M6.5 3.8h7.4L18.5 8.4v10.1a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2V5.8a2 2 0 0 1 2-2Z',
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M13.5 4v4.5H18M8.5 12h7M8.5 15.5h4.8',
        stroke: '#1B1D21',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'adm-banners': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'rect',
        x: 4,
        y: 4.8,
        width: 16,
        height: 14.4,
        rx: 3,
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
      },
      {
        tag: 'circle',
        cx: 9,
        cy: 9.5,
        r: 1.4,
        fill: '#1B1D21',
      },
      {
        tag: 'path',
        d: 'm5.2 16.5 4.2-4.1a1.2 1.2 0 0 1 1.7 0l2.1 2.1 1.6-1.5a1.2 1.2 0 0 1 1.68.04L19 15.8',
        stroke: '#1B1D21',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'adm-catalog': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'path',
        d: 'M12 3.4 19.5 7.6v8.8L12 20.6l-7.5-4.2V7.6L12 3.4Z',
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'm4.8 7.8 7.2 4.1 7.2-4.1M12 11.9v8.5',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'adm-dispatch': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'path',
        d: 'M4 6.5 9.2 4.4l5.6 2.1L20 4.4v13.1l-5.2 2.1-5.6-2.1L4 19.6V6.5Z',
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M9.2 4.4v13.1M14.8 6.5v13.1',
        stroke: '#1B1D21',
        strokeWidth: 1.6,
      },
    ],
  },
  'adm-guardrails': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'path',
        d: 'M12 3.2 18.8 6v5.1c0 4.55-2.88 8.05-6.8 9.7-3.92-1.65-6.8-5.15-6.8-9.7V6L12 3.2Z',
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M9.6 8.8h4.8M9.6 11.4h3.2c1.2 0 1.2 2 0 2H10l3.1 2.4',
        stroke: '#1B1D21',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'adm-ratecard': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'rect',
        x: 4,
        y: 5,
        width: 16,
        height: 14,
        rx: 3,
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M8 9.5h8M8 13.5h5',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
      {
        tag: 'circle',
        cx: 15.75,
        cy: 13.5,
        r: 1.1,
        fill: '#1B1D21',
      },
    ],
  },
  'adm-reports': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'rect',
        x: 4,
        y: 12.5,
        width: 3.8,
        height: 7.5,
        rx: 1.6,
        fill: '#1B1D21',
        fillOpacity: 0.16,
        stroke: '#1B1D21',
        strokeWidth: 1.7,
      },
      {
        tag: 'rect',
        x: 10.1,
        y: 5,
        width: 3.8,
        height: 15,
        rx: 1.6,
        fill: '#1B1D21',
        fillOpacity: 0.28,
        stroke: '#1B1D21',
        strokeWidth: 1.7,
      },
      {
        tag: 'rect',
        x: 16.2,
        y: 8.5,
        width: 3.8,
        height: 11.5,
        rx: 1.6,
        fill: '#1B1D21',
        fillOpacity: 0.16,
        stroke: '#1B1D21',
        strokeWidth: 1.7,
      },
    ],
  },
  'adm-settings': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'path',
        d: 'M12 3.8 14 5l2.3-.2 1 2.1 2.1 1-.2 2.3 1.2 2-1.2 2 .2 2.3-2.1 1-1 2.1-2.3-.2-2 1.2-2-1.2-2.3.2-1-2.1-2.1-1 .2-2.3L3.6 12l1.2-2-.2-2.3 2.1-1 1-2.1L10 5l2-1.2Z',
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.7,
        strokeLinejoin: 'round',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 12,
        r: 2.8,
        fill: '#FFFFFF',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
      },
    ],
  },
  'adm-users': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'circle',
        cx: 9.5,
        cy: 8.2,
        r: 3.2,
        fill: '#1B1D21',
        fillOpacity: 0.14,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M4 18.8c0-2.7 2.45-4.6 5.5-4.6s5.5 1.9 5.5 4.6',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
      {
        tag: 'circle',
        cx: 16.4,
        cy: 9.2,
        r: 2.2,
        stroke: '#1B1D21',
        strokeWidth: 1.6,
      },
      {
        tag: 'path',
        d: 'M16.8 14.5c1.85.3 3.2 1.65 3.2 3.8',
        stroke: '#1B1D21',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
      },
    ],
  },
  'banner-woman': {
    viewBox: '0 0 140 130',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'circle',
        cx: 84,
        cy: 74,
        r: 50,
        fill: '#FFFFFF',
        fillOpacity: 0.14,
      },
      {
        tag: 'circle',
        cx: 84,
        cy: 74,
        r: 34,
        fill: '#FFFFFF',
        fillOpacity: 0.16,
      },
      {
        tag: 'path',
        d: 'M84 42l22 9.5v16.8c0 15.2-9.4 26.8-22 32.2-12.6-5.4-22-17-22-32.2V51.5L84 42Z',
        fill: '#FFFFFF',
        fillOpacity: 0.24,
        stroke: '#FFFFFF',
        strokeWidth: 2.4,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'm74.5 72.5 6.8 6.8 12.8-13.2',
        stroke: '#FFFFFF',
        strokeWidth: 3,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'm42 36 2.2 5.8 5.8 2.2-5.8 2.2L42 52l-2.2-5.8L34 44l5.8-2.2L42 36Z',
        fill: '#FFFFFF',
        fillOpacity: 0.85,
      },
      {
        tag: 'circle',
        cx: 118,
        cy: 36,
        r: 3.5,
        fill: '#FFFFFF',
        fillOpacity: 0.7,
      },
    ],
  },
  'cat-ac': {
    viewBox: '0 0 24 24',
    primaryColor: '#3F8CFF',
    elements: [
      {
        tag: 'circle',
        cx: 12,
        cy: 12,
        r: 3,
        fill: '#3F8CFF',
        fillOpacity: 0.18,
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M12 3v6M12 15v6M4.21 7.5l5.2 3M14.59 13.5l5.2 3M19.79 7.5l-5.2 3M9.41 13.5l-5.2 3',
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
      {
        tag: 'path',
        d: 'M9.75 4.75 12 6.75l2.25-2M9.75 19.25 12 17.25l2.25 2',
        stroke: '#3F8CFF',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'cat-commercial': {
    viewBox: '0 0 24 24',
    primaryColor: '#4FBF67',
    elements: [
      {
        tag: 'path',
        d: 'M4.5 9.5 6 4.8h12l1.5 4.7a2.2 2.2 0 0 1-2.1 2.85 2.2 2.2 0 0 1-2.15-1.75 2.2 2.2 0 0 1-4.3 0 2.2 2.2 0 0 1-4.3 0A2.2 2.2 0 0 1 4.5 9.5Z',
        fill: '#4FBF67',
        fillOpacity: 0.16,
        stroke: '#4FBF67',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M5.5 12.4V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-6.6',
        stroke: '#4FBF67',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'cat-electrician': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M13.2 3 5.8 13.1a.65.65 0 0 0 .53 1.03H11.5l-1 6.87 7.7-10.1a.65.65 0 0 0-.52-1.03H12.5L13.2 3Z',
        fill: '#FD6B22',
        fillOpacity: 0.16,
        stroke: '#FD6B22',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
    ],
  },
  'cat-house': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M4.2 10.6 11.2 4.6a1.25 1.25 0 0 1 1.6 0l7 6c.45.38.7.94.7 1.53v6.37a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2v-6.37c0-.59.25-1.15.7-1.53Z',
        fill: '#FD6B22',
        fillOpacity: 0.16,
        stroke: '#FD6B22',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M9.75 20.5v-4.75a1.5 1.5 0 0 1 1.5-1.5h1.5a1.5 1.5 0 0 1 1.5 1.5v4.75',
        stroke: '#FD6B22',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'cat-office': {
    viewBox: '0 0 24 24',
    primaryColor: '#3F8CFF',
    elements: [
      {
        tag: 'rect',
        x: 5,
        y: 4,
        width: 14,
        height: 16,
        rx: 2.5,
        fill: '#3F8CFF',
        fillOpacity: 0.15,
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M9 8.5h1.5M13.5 8.5H15M9 12h1.5M13.5 12H15M10.5 20v-3.5a1.5 1.5 0 0 1 3 0V20',
        stroke: '#3F8CFF',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
      },
    ],
  },
  'cat-plumbing': {
    viewBox: '0 0 24 24',
    primaryColor: '#3F8CFF',
    elements: [
      {
        tag: 'path',
        d: 'M12 3.2C8.6 7.45 6 10.95 6 14.3a6 6 0 0 0 12 0c0-3.35-2.6-6.85-6-11.1Z',
        fill: '#3F8CFF',
        fillOpacity: 0.16,
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M9.5 14.5a2.6 2.6 0 0 0 2.6 2.6',
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'cust-cart-active': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M8.2 8.2V6.8a3.8 3.8 0 0 1 7.6 0v1.4h2.5a1.8 1.8 0 0 1 1.79 2.01l-1.05 9.2A2.6 2.6 0 0 1 16.46 21H7.54a2.6 2.6 0 0 1-2.58-2.29l-1.05-9.2A1.8 1.8 0 0 1 5.7 8.2h2.5Zm1.6 0h4.4V6.8a2.2 2.2 0 1 0-4.4 0v1.4Z',
        fill: '#FD6B22',
      },
      {
        tag: 'path',
        d: 'M9.75 12.5v1a2.25 2.25 0 0 0 4.5 0v-1',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'cust-cart-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'path',
        d: 'M5.5 8.5h13l-1.1 9.6a2.2 2.2 0 0 1-2.18 1.9H8.78a2.2 2.2 0 0 1-2.18-1.9L5.5 8.5Z',
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M9 8.5V6.8a3 3 0 0 1 6 0v1.7',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
      {
        tag: 'path',
        d: 'M10 12.2v1.1a2 2 0 0 0 4 0v-1.1',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'cust-support-active': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M12 3.5c-4.97 0-9 3.58-9 8 0 2.08.89 3.97 2.35 5.4L4.2 20.3a.5.5 0 0 0 .64.63l3.63-1.29c1.09.38 2.28.59 3.53.59 4.97 0 9-3.58 9-8s-4.03-8.73-9-8.73Z',
        fill: '#FD6B22',
      },
      {
        tag: 'circle',
        cx: 8.75,
        cy: 11.75,
        r: 1.15,
        fill: '#FFFFFF',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 11.75,
        r: 1.15,
        fill: '#FFFFFF',
      },
      {
        tag: 'circle',
        cx: 15.25,
        cy: 11.75,
        r: 1.15,
        fill: '#FFFFFF',
      },
    ],
  },
  'cust-support-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'path',
        d: 'M12 3.5c-4.97 0-9 3.58-9 8 0 2.08.89 3.97 2.35 5.4L4.2 20.3a.5.5 0 0 0 .64.63l3.63-1.29c1.09.38 2.28.59 3.53.59 4.97 0 9-3.58 9-8s-4.03-8.73-9-8.73Z',
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'circle',
        cx: 8.75,
        cy: 11.75,
        r: 1,
        fill: '#FFFFFF',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 11.75,
        r: 1,
        fill: '#FFFFFF',
      },
      {
        tag: 'circle',
        cx: 15.25,
        cy: 11.75,
        r: 1,
        fill: '#FFFFFF',
      },
    ],
  },
  'hdr-back': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'path',
        d: 'M19 12H5.5M11 6.5 5.5 12l5.5 5.5',
        stroke: '#FFFFFF',
        strokeWidth: 1.9,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'hdr-category': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'rect',
        x: 4,
        y: 4,
        width: 6.8,
        height: 6.8,
        rx: 2,
        fill: '#FFFFFF',
        fillOpacity: 0.16,
        stroke: '#FFFFFF',
        strokeWidth: 1.7,
      },
      {
        tag: 'rect',
        x: 13.2,
        y: 4,
        width: 6.8,
        height: 6.8,
        rx: 2,
        stroke: '#FFFFFF',
        strokeWidth: 1.7,
      },
      {
        tag: 'rect',
        x: 4,
        y: 13.2,
        width: 6.8,
        height: 6.8,
        rx: 2,
        stroke: '#FFFFFF',
        strokeWidth: 1.7,
      },
      {
        tag: 'rect',
        x: 13.2,
        y: 13.2,
        width: 6.8,
        height: 6.8,
        rx: 2,
        fill: '#FD6B22',
        stroke: '#FD6B22',
        strokeWidth: 1.7,
      },
    ],
  },
  'hdr-notification': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'path',
        d: 'M6.2 10.5a5.8 5.8 0 0 1 11.6 0v3.3l1.3 2.1a.8.8 0 0 1-.68 1.22H5.58a.8.8 0 0 1-.68-1.22l1.3-2.1v-3.3Z',
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M9.8 19.2a2.4 2.4 0 0 0 4.4 0',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'map-card': {
    viewBox: '0 0 322 132',
    primaryColor: '#EEF2F7',
    elements: [
      {
        tag: 'rect',
        width: 322,
        height: 132,
        rx: 18,
        fill: '#EEF2F7',
      },
      {
        tag: 'rect',
        x: 24,
        y: 18,
        width: 66,
        height: 42,
        rx: 8,
        fill: '#E3EAF3',
      },
      {
        tag: 'rect',
        x: 112,
        y: 16,
        width: 84,
        height: 36,
        rx: 8,
        fill: '#DDE8F5',
      },
      {
        tag: 'rect',
        x: 218,
        y: 20,
        width: 78,
        height: 46,
        rx: 8,
        fill: '#E1EFE7',
      },
      {
        tag: 'rect',
        x: 34,
        y: 78,
        width: 78,
        height: 38,
        rx: 8,
        fill: '#E3EAF3',
      },
      {
        tag: 'rect',
        x: 132,
        y: 72,
        width: 90,
        height: 44,
        rx: 8,
        fill: '#E3EAF3',
      },
      {
        tag: 'path',
        d: 'M0 64H322M102 0V132M208 0V132M0 106L322 92',
        stroke: '#FFFFFF',
        strokeWidth: 7,
        strokeLinecap: 'round',
      },
      {
        tag: 'path',
        d: 'M58 0L74 132M260 0L246 132',
        stroke: '#FFFFFF',
        strokeWidth: 4,
        strokeLinecap: 'round',
      },
    ],
  },
  'nav-history-active': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'rect',
        x: 4.8,
        y: 3.8,
        width: 14.4,
        height: 16.4,
        rx: 3.2,
        fill: '#FD6B22',
      },
      {
        tag: 'path',
        d: 'M8.5 8.8h7M8.5 12.3h7M8.5 15.8h4.2',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'nav-history-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'rect',
        x: 5,
        y: 4,
        width: 14,
        height: 16,
        rx: 3,
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M8.5 9h7M8.5 12.5h7M8.5 16h4.2',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'nav-home-active': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M4 10.4 10.9 4.5a1.7 1.7 0 0 1 2.2 0l6.9 5.9c.52.44.82 1.09.82 1.77v6.63a2.4 2.4 0 0 1-2.4 2.4H5.58a2.4 2.4 0 0 1-2.4-2.4v-6.63c0-.68.3-1.33.82-1.77Z',
        fill: '#FD6B22',
      },
      {
        tag: 'path',
        d: 'M9.6 21.2v-4.6a1.6 1.6 0 0 1 1.6-1.6h1.6a1.6 1.6 0 0 1 1.6 1.6v4.6',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'nav-home-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'path',
        d: 'M4.2 10.6 11.2 4.6a1.25 1.25 0 0 1 1.6 0l7 6c.45.38.7.94.7 1.53v6.37a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2v-6.37c0-.59.25-1.15.7-1.53Z',
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M9.75 20.5v-4.75a1.5 1.5 0 0 1 1.5-1.5h1.5a1.5 1.5 0 0 1 1.5 1.5v4.75',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'nav-offers-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'path',
        d: 'M12 3.5 14.4 5l2.8-.2 1 2.6 2.5 1.1-.3 2.8 1.4 2.4-1.4 2.4.3 2.8-2.5 1.1-1 2.6-2.8-.2L12 20.5 9.6 19l-2.8.2-1-2.6-2.5-1.1.3-2.8L2.2 12l1.4-2.4-.3-2.8 2.5-1.1 1-2.6 2.8.2L12 3.5Z',
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.6,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'm9.5 14.5 5-5',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
      {
        tag: 'circle',
        cx: 9.75,
        cy: 9.75,
        r: 1,
        fill: '#FFFFFF',
      },
      {
        tag: 'circle',
        cx: 14.25,
        cy: 14.25,
        r: 1,
        fill: '#FFFFFF',
      },
    ],
  },
  'nav-profile-active': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'circle',
        cx: 12,
        cy: 8,
        r: 3.6,
        fill: '#FD6B22',
      },
      {
        tag: 'path',
        d: 'M4.8 19.6c0-3.3 3.22-5.4 7.2-5.4s7.2 2.1 7.2 5.4c0 .55-.45 1-1 1H5.8a1 1 0 0 1-1-1Z',
        fill: '#FD6B22',
      },
    ],
  },
  'nav-profile-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'circle',
        cx: 12,
        cy: 8.2,
        r: 3.4,
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M5.2 19.2c0-3.05 3.04-5.1 6.8-5.1s6.8 2.05 6.8 5.1',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'part-earnings-active': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'rect',
        x: 3.6,
        y: 5.2,
        width: 16.8,
        height: 13.6,
        rx: 3.4,
        fill: '#FD6B22',
      },
      {
        tag: 'path',
        d: 'M9.4 9h5.2M9.4 11.8h3.4c1.3 0 1.3 2.1 0 2.1H9.9l3.4 2.5',
        stroke: '#FFFFFF',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'part-earnings-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'rect',
        x: 3.8,
        y: 5.5,
        width: 16.4,
        height: 13,
        rx: 3,
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M9.5 9.2h5M9.5 11.8h3.2c1.25 0 1.25 2 0 2H10l3.2 2.4',
        stroke: '#FFFFFF',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'part-jobs-active': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M15.1 4.2a5.1 5.1 0 0 0-6.5 6.5l-4.65 4.65a1.95 1.95 0 0 0 2.75 2.75l4.65-4.65a5.1 5.1 0 0 0 6.5-6.5l-2.55 2.55a1 1 0 0 1-1.42 0l-.98-.98a1 1 0 0 1 0-1.42L15.1 4.2Z',
        fill: '#FD6B22',
      },
    ],
  },
  'part-jobs-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'path',
        d: 'M14.7 6.3a4.5 4.5 0 0 0-5.85 5.85l-4.5 4.5a1.65 1.65 0 1 0 2.33 2.33l4.5-4.5a4.5 4.5 0 0 0 5.85-5.85l-2.3 2.3a1 1 0 0 1-1.41 0l-.92-.92a1 1 0 0 1 0-1.41l2.3-2.3Z',
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
    ],
  },
  'part-radar': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'circle',
        cx: 12,
        cy: 12,
        r: 9,
        fill: '#FD6B22',
        fillOpacity: 0.08,
        stroke: '#FD6B22',
        strokeOpacity: 0.35,
        strokeWidth: 1.6,
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 12,
        r: 5.5,
        stroke: '#FD6B22',
        strokeOpacity: 0.65,
        strokeWidth: 1.6,
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 12,
        r: 2.25,
        fill: '#FD6B22',
      },
    ],
  },
  'part-schedule-active': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M8 3.2v2.4M16 3.2v2.4',
        stroke: '#FD6B22',
        strokeWidth: 2,
        strokeLinecap: 'round',
      },
      {
        tag: 'rect',
        x: 3.8,
        y: 5.2,
        width: 16.4,
        height: 15,
        rx: 3.4,
        fill: '#FD6B22',
      },
      {
        tag: 'path',
        d: 'M4.5 9.8h15',
        stroke: '#FFFFFF',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
      },
      {
        tag: 'circle',
        cx: 9,
        cy: 14.4,
        r: 1.25,
        fill: '#FFFFFF',
      },
      {
        tag: 'circle',
        cx: 15,
        cy: 14.4,
        r: 1.25,
        fill: '#FFFFFF',
      },
    ],
  },
  'part-schedule-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'rect',
        x: 4,
        y: 5.5,
        width: 16,
        height: 14.5,
        rx: 3,
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M8 3.5v3M16 3.5v3M4 10h16',
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
      {
        tag: 'circle',
        cx: 9,
        cy: 14.2,
        r: 1,
        fill: '#FFFFFF',
      },
      {
        tag: 'circle',
        cx: 15,
        cy: 14.2,
        r: 1,
        fill: '#FFFFFF',
      },
    ],
  },
  'part-tag-active': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M4.2 11.4V6.4a2.2 2.2 0 0 1 2.2-2.2h5a2.2 2.2 0 0 1 1.56.64l6.4 6.4a2.2 2.2 0 0 1 0 3.12l-5 5a2.2 2.2 0 0 1-3.12 0l-6.4-6.4A2.2 2.2 0 0 1 4.2 11.4Z',
        fill: '#FD6B22',
      },
      {
        tag: 'circle',
        cx: 8.75,
        cy: 8.75,
        r: 1.4,
        fill: '#FFFFFF',
      },
    ],
  },
  'part-tag-white': {
    viewBox: '0 0 24 24',
    primaryColor: '#FFFFFF',
    elements: [
      {
        tag: 'path',
        d: 'M4.5 11.4V6.5a2 2 0 0 1 2-2h4.9a2 2 0 0 1 1.41.59l6.3 6.3a2 2 0 0 1 0 2.82l-4.9 4.9a2 2 0 0 1-2.82 0l-6.3-6.3a2 2 0 0 1-.59-1.41Z',
        fill: '#FFFFFF',
        fillOpacity: 0.14,
        stroke: '#FFFFFF',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'circle',
        cx: 8.75,
        cy: 8.75,
        r: 1.25,
        fill: '#FFFFFF',
      },
    ],
  },
  'pay-card': {
    viewBox: '0 0 24 24',
    primaryColor: '#3F8CFF',
    elements: [
      {
        tag: 'rect',
        x: 3.8,
        y: 5.5,
        width: 16.4,
        height: 13,
        rx: 3,
        fill: '#3F8CFF',
        fillOpacity: 0.14,
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M4.5 9.8h15',
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M7.5 14.5h3.5',
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'pay-wallet': {
    viewBox: '0 0 24 24',
    primaryColor: '#4FBF67',
    elements: [
      {
        tag: 'rect',
        x: 3.8,
        y: 5.5,
        width: 16.4,
        height: 13,
        rx: 3,
        fill: '#4FBF67',
        fillOpacity: 0.14,
        stroke: '#4FBF67',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M15.2 10.2h5v3.6h-5a1.8 1.8 0 0 1 0-3.6Z',
        fill: '#FFFFFF',
        stroke: '#4FBF67',
        strokeWidth: 1.6,
      },
      {
        tag: 'circle',
        cx: 15.5,
        cy: 12,
        r: 0.85,
        fill: '#4FBF67',
      },
    ],
  },
  'pin-blue': {
    viewBox: '0 0 24 24',
    primaryColor: '#3F8CFF',
    elements: [
      {
        tag: 'path',
        d: 'M12 20.5s6.5-5.3 6.5-10.3a6.5 6.5 0 1 0-13 0c0 5 6.5 10.3 6.5 10.3Z',
        fill: '#3F8CFF',
        fillOpacity: 0.18,
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 10.2,
        r: 2.2,
        fill: '#3F8CFF',
      },
    ],
  },
  'pin-green': {
    viewBox: '0 0 24 24',
    primaryColor: '#4FBF67',
    elements: [
      {
        tag: 'path',
        d: 'M12 20.5s6.5-5.3 6.5-10.3a6.5 6.5 0 1 0-13 0c0 5 6.5 10.3 6.5 10.3Z',
        fill: '#4FBF67',
        fillOpacity: 0.18,
        stroke: '#4FBF67',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 10.2,
        r: 2.2,
        fill: '#4FBF67',
      },
    ],
  },
  'pin-yellow': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M12 20.5s6.5-5.3 6.5-10.3a6.5 6.5 0 1 0-13 0c0 5 6.5 10.3 6.5 10.3Z',
        fill: '#FD6B22',
        fillOpacity: 0.18,
        stroke: '#FD6B22',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 10.2,
        r: 2.2,
        fill: '#FD6B22',
      },
    ],
  },
  'prof-bell': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'path',
        d: 'M6.2 10.5a5.8 5.8 0 0 1 11.6 0v3.3l1.3 2.1a.8.8 0 0 1-.68 1.22H5.58a.8.8 0 0 1-.68-1.22l1.3-2.1v-3.3Z',
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M9.8 19.2a2.4 2.4 0 0 0 4.4 0',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'prof-card': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'rect',
        x: 3.8,
        y: 5.5,
        width: 16.4,
        height: 13,
        rx: 3,
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M4.5 9.8h15M7.5 14.5h3.5',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'prof-forward': {
    viewBox: '0 0 24 24',
    primaryColor: '#8F92A1',
    elements: [
      {
        tag: 'path',
        d: 'm9.5 6.5 5.5 5.5-5.5 5.5',
        stroke: '#8F92A1',
        strokeWidth: 1.9,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'prof-logout': {
    viewBox: '0 0 24 24',
    primaryColor: '#D93848',
    elements: [
      {
        tag: 'path',
        d: 'M10.5 4.5H7A2.5 2.5 0 0 0 4.5 7v10A2.5 2.5 0 0 0 7 19.5h3.5',
        stroke: '#D93848',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
      {
        tag: 'path',
        d: 'M15.5 8.5 19.5 12l-4 3.5M19 12H9.5',
        stroke: '#D93848',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'prof-marker': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'path',
        d: 'M12 20.5s6.5-5.3 6.5-10.3a6.5 6.5 0 1 0-13 0c0 5 6.5 10.3 6.5 10.3Z',
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 10.2,
        r: 2.2,
        fill: '#1B1D21',
      },
    ],
  },
  'prof-support': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'circle',
        cx: 12,
        cy: 12,
        r: 8.5,
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M9.6 9.6a2.4 2.4 0 1 1 3.7 2.02c-.74.48-1.3.95-1.3 1.88',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 16.4,
        r: 1,
        fill: '#1B1D21',
      },
    ],
  },
  'svc-cleaning': {
    viewBox: '0 0 24 24',
    primaryColor: '#4FBF67',
    elements: [
      {
        tag: 'path',
        d: 'm11 4 1.45 4.05L16.5 9.5l-4.05 1.45L11 15l-1.45-4.05L5.5 9.5l4.05-1.45L11 4Z',
        fill: '#4FBF67',
        fillOpacity: 0.18,
        stroke: '#4FBF67',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'M17.8 14.2 18.6 16.4l2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z',
        fill: '#4FBF67',
      },
    ],
  },
  'svc-vehicle': {
    viewBox: '0 0 24 24',
    primaryColor: '#3F8CFF',
    elements: [
      {
        tag: 'path',
        d: 'M4.5 13.5V8a2 2 0 0 1 2-2h7.5v9.5h-9.5v-2Zm9.5-4.5h3.2a2 2 0 0 1 1.7.95l1.1 1.85v3.7h-6V9Z',
        fill: '#3F8CFF',
        fillOpacity: 0.15,
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'circle',
        cx: 8,
        cy: 17.2,
        r: 1.8,
        fill: '#FFFFFF',
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
      },
      {
        tag: 'circle',
        cx: 17,
        cy: 17.2,
        r: 1.8,
        fill: '#FFFFFF',
        stroke: '#3F8CFF',
        strokeWidth: 1.8,
      },
    ],
  },
  'svc-worker': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M7.5 9.2a4.5 4.5 0 0 1 9 0v.6a4.5 4.5 0 0 1-9 0v-.6Z',
        fill: '#FD6B22',
        fillOpacity: 0.14,
        stroke: '#FD6B22',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M6.5 9h11M5.5 19.2c0-2.85 2.9-4.7 6.5-4.7s6.5 1.85 6.5 4.7',
        stroke: '#FD6B22',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'ui-camera': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'path',
        d: 'M4.5 8.5A2.5 2.5 0 0 1 7 6h1.6l1.15-1.6a1.5 1.5 0 0 1 1.22-.65h2.06c.49 0 .94.24 1.22.65L15.4 6H17a2.5 2.5 0 0 1 2.5 2.5v8A2.5 2.5 0 0 1 17 19H7a2.5 2.5 0 0 1-2.5-2.5v-8Z',
        fill: '#1B1D21',
        fillOpacity: 0.12,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 12.5,
        r: 3,
        fill: '#FFFFFF',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
      },
    ],
  },
  'ui-refresh': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'path',
        d: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
      {
        tag: 'path',
        d: 'M19.5 4.2v3.6h-3.6',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'ui-search': {
    viewBox: '0 0 24 24',
    primaryColor: '#1B1D21',
    elements: [
      {
        tag: 'circle',
        cx: 11,
        cy: 11,
        r: 6.75,
        fill: '#1B1D21',
        fillOpacity: 0.08,
        stroke: '#1B1D21',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'm16.2 16.2 4.05 4.05',
        stroke: '#1B1D21',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
      },
    ],
  },
  'ui-shield-otp': {
    viewBox: '0 0 24 24',
    primaryColor: '#4FBF67',
    elements: [
      {
        tag: 'path',
        d: 'M12 3.2 18.8 6v5.1c0 4.55-2.88 8.05-6.8 9.7-3.92-1.65-6.8-5.15-6.8-9.7V6L12 3.2Z',
        fill: '#4FBF67',
        fillOpacity: 0.16,
        stroke: '#4FBF67',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
      {
        tag: 'path',
        d: 'm9.2 12.1 2 2 3.8-4',
        stroke: '#4FBF67',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
  'ui-sos': {
    viewBox: '0 0 24 24',
    primaryColor: '#D93848',
    elements: [
      {
        tag: 'circle',
        cx: 12,
        cy: 12,
        r: 8.5,
        fill: '#D93848',
        fillOpacity: 0.14,
        stroke: '#D93848',
        strokeWidth: 1.8,
      },
      {
        tag: 'path',
        d: 'M12 8.2v4.6',
        stroke: '#D93848',
        strokeWidth: 1.9,
        strokeLinecap: 'round',
      },
      {
        tag: 'circle',
        cx: 12,
        cy: 15.8,
        r: 1.05,
        fill: '#D93848',
      },
    ],
  },
  'ui-star': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'm12 3.4 2.52 5.1 5.63.82-4.07 3.97.96 5.61L12 16.25 6.96 18.9l.96-5.61-4.07-3.97 5.63-.82L12 3.4Z',
        fill: '#FD6B22',
        fillOpacity: 0.2,
        stroke: '#FD6B22',
        strokeWidth: 1.8,
        strokeLinejoin: 'round',
      },
    ],
  },
  'wave-emoji': {
    viewBox: '0 0 24 24',
    primaryColor: '#FD6B22',
    elements: [
      {
        tag: 'path',
        d: 'M18.2 12.6c.7-.7 1.8.3 1.1 1.2l-3.1 4.1a5.5 5.5 0 0 1-8.5.4L5.1 15.6a1.4 1.4 0 0 1 1.9-2l1.6 1.5V6.8a1.2 1.2 0 1 1 2.4 0v4.3V4.8a1.2 1.2 0 1 1 2.4 0v6.3V6a1.2 1.2 0 1 1 2.4 0v5.7l1.1-1.1a1.2 1.2 0 0 1 1.7 1.7l-.4.3Z',
        fill: '#FD6B22',
        fillOpacity: 0.18,
        stroke: '#FD6B22',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      },
    ],
  },
} as const satisfies Record<string, IconDefinition>;

export type ParisevaIconName = keyof typeof PARISEVA_ICONS;

export function getIconElements(
  name: ParisevaIconName,
  colorOverride?: string,
): readonly IconSvgElement[] {
  const def: IconDefinition = PARISEVA_ICONS[name];
  if (!colorOverride || colorOverride.toLowerCase() === def.primaryColor.toLowerCase()) {
    return def.elements;
  }
  const target = def.primaryColor.toLowerCase();
  return def.elements.map((el) => ({
    ...el,
    fill: el.fill && el.fill.toLowerCase() === target ? colorOverride : el.fill,
    stroke: el.stroke && el.stroke.toLowerCase() === target ? colorOverride : el.stroke,
  }));
}
