// AI personalities. Kept free of engine imports so the client can show them in the lobby.
import type { BotStyle } from '../types';

export const BOT_STYLES: { id: BotStyle; label: string; blurb: string }[] = [
  { id: 'neutral', label: 'Neutral state', blurb: 'Avoids friction, trades generously and accepts peace. Only strikes back at nations that attack it.' },
  { id: 'merchant', label: 'Merchant republic', blurb: 'Economy first. Offers and accepts trades for profit, defends well, rarely starts a war.' },
  { id: 'opportunist', label: 'Opportunist', blurb: 'Preys on weak nations and on those already at war. Balanced army and economy.' },
  { id: 'expansionist', label: 'Expansionist empire', blurb: 'Large army. Attacks anyone it can beat and launches invasions across the sea.' },
  { id: 'dictator', label: 'Dictatorship', blurb: 'Erratic leader: names a new enemy every few turns, swings between threats and sudden deals, lashes out at everyone when the regime is shaken.' },
];

export const DEFAULT_BOT_STYLE: BotStyle = 'opportunist';
export const isBotStyle = (x: unknown): x is BotStyle => BOT_STYLES.some((s) => s.id === x);
export const styleLabel = (s?: BotStyle) => (BOT_STYLES.find((x) => x.id === s) ?? BOT_STYLES.find((x) => x.id === DEFAULT_BOT_STYLE)!).label;
