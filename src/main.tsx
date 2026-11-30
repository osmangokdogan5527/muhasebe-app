import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { CustomerStatement } from './components/sharing/CustomerStatement';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DialogHost } from './components/common/DialogHost';
import './index.css';
import './styles/pusula.css';
import './styles/layout.css';
import './styles/sivimesh.css';
import { registerServiceWorker } from './utils/pwa';

const shareToken = /^#ekstre\/([a-f0-9]{64})$/.exec(window.location.hash)?.[1];
window.addEventListener('hashchange', () => {
  if (shareToken || window.location.hash.startsWith('#ekstre/')) window.location.reload();
});
if (!shareToken) registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {shareToken ? <CustomerStatement token={shareToken} /> : <><App /><DialogHost /></>}
    </ErrorBoundary>
  </StrictMode>,
);
