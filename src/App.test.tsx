import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the auction setup screen', () => {
  render(<App />);
  expect(screen.getByText(/UST Premier League/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /start auction/i })).toBeInTheDocument();
});

test('bid timer is off by default', () => {
  render(<App />);
  expect(screen.getByRole('checkbox', { name: /bid timer/i })).not.toBeChecked();
});
