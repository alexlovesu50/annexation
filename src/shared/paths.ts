// National paths: what kind of country a nation decides to become. Chosen once, never undone. Each path has rules of its
// own, gives something up, and is measured by its own victories instead of asking everyone to lead in everything.
import type { Player } from './types';

export type PathId = 'power' | 'trade' | 'culture' | 'self';
export const PATH_IDS: PathId[] = ['power', 'trade', 'culture', 'self'];
export const PATH_FROM = 5;       // the first turn a nation may choose
export const PATH_WALK = 10;      // turns on the path before its own victories open
export const TRIBUTE = 0.03;      // of a nation's output, paid each turn to the military power whose sphere it is in
export const NEUTRAL_TURNS = 8;   // a trading neutral may strike back this long after an attack

export interface PathSpec { name: string; icon: string; text: string; gains: string[]; costs: string[]; roads: string[] }
export const PATHS: Record<PathId, PathSpec> = {
  power: {
    name: 'Military power', icon: '⚔', text: 'Borrows to arm, and makes the weak pay.',
    gains: ['Can spend twice its output in a turn before prices rise', 'Lenders ask 1.5 points less', 'Nations with less than half its forces and no strong ally pay it 3% of their output', 'A captured capital gives up its whole treasury'],
    costs: ['Culture grows half as fast', 'Every nation trusts it less'],
    roads: ['military', 'sphere'],
  },
  trade: {
    name: 'Trading neutral', icon: '⚖', text: 'Saves, lends and sells. Everyone uses its money.',
    gains: ['Sells 25% more abroad', 'The treasury earns 1% a turn', 'No fees on gold and shares', 'Every nation trusts it more'],
    costs: ['May not attack a nation that has not attacked it'],
    roads: ['econ', 'diplo', 'hub'],
  },
  culture: {
    name: 'Culture and science', icon: '🎭', text: 'The country the rest of the world imitates.',
    gains: ['Culture grows 50% faster', 'Research succeeds more often', 'Two great works a turn'],
    costs: ['The army costs 20% more to keep'],
    roads: ['culture', 'science', 'diplo'],
  },
  self: {
    name: 'Self-reliance', icon: '🌾', text: 'Needs no one, and outlasts blockades and wars.',
    gains: ['Grain, iron and oil output +20%', 'Sanctions do not cut its income', 'Energy and exchange rates do not push its prices up', 'A calmer public'],
    costs: ['Trade with other nations falls by 60%', 'Cannot sell bonds or buy shares abroad'],
    roads: ['endure', 'science'],
  },
};
export const onPath = (p: Pick<Player, 'path'> | undefined, id: PathId) => p?.path === id;
/** Has the nation walked its path long enough for the victories that belong to it? */
export const walked = (p: Player, turn: number) => !!p.path && turn - (p.pathTurn ?? turn) >= PATH_WALK;
/** Goodwill others settle toward because of the path. */
export const pathGoodwill = (p: Player) => (p.path === 'power' ? -12 : p.path === 'trade' ? 8 : 0);
/** Great works a nation can still commission this turn. */
export const worksLeft = (p: Player, turn: number) => (p.path === 'culture' ? 2 : 1) - (p.works ?? []).filter((w) => w.turn === turn).length;
