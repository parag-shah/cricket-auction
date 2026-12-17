// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
  fireEvent.click(screen.getByRole('button', { name: /sell to captain 1/i }));

  // the result stays on screen until the operator moves on
  expect(screen.getByText('Sold')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Bid 5,000' })).toBeNull();
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(screen.getAllByRole('button', { name: 'Bid 5,000' })).toHaveLength(4);

  // keyboard: 2 bids for the second captain, U takes it back
  fireEvent.keyDown(window, { key: '2' });
  expect(screen.getByRole('button', { name: /sell to captain 2/i })).toBeTruthy();
  fireEvent.keyDown(window, { key: 'u' });
  expect(screen.getByText('No bids yet')).toBeTruthy();

  first.unmount();
  render(<App />);
  expect(screen.getByText(/1 of 28 placed/)).toBeTruthy();
  expect(screen.getByText(/26 more this round/)).toBeTruthy();
  expect(document.querySelectorAll('.st-squad-price')).toHaveLength(1);
});

it('asks in its own dialog before clearing the player list', async () => {
  const { ConfirmProvider } = await import('./components/ConfirmDialog');
  render(
    <ConfirmProvider>
      <App />
    </ConfirmProvider>,
  );
  addPlayers(8, 2);
  expect(document.querySelectorAll('.player-tag')).toHaveLength(8);

  fireEvent.click(screen.getByRole('button', { name: /clear list/i }));
  expect(await screen.findByText('Clear the player list?')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel', hidden: true }));
  await Promise.resolve();
  expect(document.querySelectorAll('.player-tag')).toHaveLength(8);

  fireEvent.click(screen.getByRole('button', { name: /clear list/i }));
  await screen.findByText('Clear the player list?');
  const buttons = screen.getAllByRole('button', { name: 'Clear list', hidden: true });
  fireEvent.click(buttons[buttons.length - 1]);
  await screen.findByText(/add players before starting/i);
  expect(document.querySelectorAll('.player-tag')).toHaveLength(0);
});
