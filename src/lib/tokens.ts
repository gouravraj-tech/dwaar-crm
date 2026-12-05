export const tokens = {
  color: {
    obsidian: '#0B0B0F',
    graphite: '#15161B',
    graphiteRaised: '#1C1D23',
    hairline: 'rgba(201,169,97,0.18)',
    gold: '#C9A961',
    goldSoft: 'rgba(201,169,97,0.12)',
    ivory: '#F4EFE6',
    muted: '#9A968C',
    success: '#7FA37F',
    warning: '#C4A961',
    danger: '#B0705F',
  },
  radius: { card: '20px', tile: '16px', pill: '999px' },
  motion: { duration: 200, ease: [0.16, 1, 0.3, 1] as const },
} as const;

export type Tokens = typeof tokens;
