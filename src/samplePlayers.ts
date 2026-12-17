import { newId } from './engine';
import type { Config, Player } from './engine';

const FEMALE = ['Aditi', 'Bhavna', 'Charu', 'Deepa', 'Esha', 'Farah', 'Gauri', 'Hema', 'Isha', 'Jaya', 'Kavya', 'Lata'];
const MALE = [
  'Aarav', 'Bharat', 'Chirag', 'Dev', 'Eshan', 'Farhan', 'Girish', 'Harsh', 'Imran', 'Jatin', 'Kabir', 'Lalit',
  'Manav', 'Nikhil', 'Om', 'Pranav', 'Rahul', 'Samar', 'Tarun', 'Uday', 'Varun', 'Yash', 'Zubin', 'Ankit',
];
const INITIALS = 'ABCDGJKMNPRSTV';

/** Made-up players for a rehearsal: one per squad place, with one female player per team. */
export const samplePlayers = (config: Config): Player[] => {
  const total = config.teams.length * config.squadSize;
  const females = Math.min(config.teams.length, total);
  const name = (pool: string[], i: number) => {
    const lap = Math.floor(i / pool.length);
    return `${pool[i % pool.length]} ${INITIALS[(i + lap * 5) % INITIALS.length]}${lap > 0 ? lap + 1 : ''}`;
  };
  return Array.from({ length: total }, (_, i) => ({
    id: newId('p'),
    name: i < females ? name(FEMALE, i) : name(MALE, i - females),
    isFemale: i < females,
  }));
};
