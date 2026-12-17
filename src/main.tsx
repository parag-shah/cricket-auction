import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/auction.css';
import App from './App';
import { ConfirmProvider } from './components/ConfirmDialog';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <ConfirmProvider>
      <App />
    </ConfirmProvider>
  </StrictMode>,
);
