import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './redux/store';
import './index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);

if (
  import.meta.env.PROD &&
  import.meta.env.VITE_PUBLIC_BOARD !== 'true' &&
  'serviceWorker' in navigator
) {
  navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline mode unavailable'));
}
