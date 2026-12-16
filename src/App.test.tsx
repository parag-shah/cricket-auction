// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const addPlayers = (count: number, females: number) => {
  fireEvent.click(screen.getByRole('button', { name: /bulk import/i }));
  const lines = Array.from({ length: count }, (_, i) => `Player ${i + 1}${i < females ? ' (F)' : ''}`).join('\n');
  fireEvent.change(screen.getByLabelText('Player list'), { target: { value: lines } });
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`add ${count} players`, 'i') }));
};

it('blocks the start until there are players, with the timer off by default', () => {
  render(<App />);
  expect((screen.getByRole('button', { name: /start auction/i }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('checkbox', { name: /use a bid timer/i }) as HTMLInputElement).checked).toBe(false);
});

it('runs a bid and a sale, and restores the auction after a reload', () => {
  const first = render(<App />);
  addPlayers(28, 4);
  fireEvent.click(screen.getByRole('button', { name: /start auction/i }));

  expect(screen.getByText('Timer off')).toBeTruthy();
  const bidButtons = screen.getAllByRole('button', { name: 'Bid 5,000' });
  expect(bidButtons).toHaveLength(4);
  fireEvent.click(bidButtons[0]);
  fireEvent.click(screen.getByRole('button', { name: /sell to vijay delvadiya for 5,000/i }));
  expect(screen.getByText(/sold to Vijay Delvadiya for 5,000/, { selector: '.last-event' })).toBeTruthy();

  first.unmount();
  render(<App />);
  const squads = screen.getByRole('table');
  expect(within(squads).getAllByText('5,000')).toHaveLength(1);
  expect(screen.getByText(/26 more in this round/)).toBeTruthy();
});
