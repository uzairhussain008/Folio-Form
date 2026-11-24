import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const rootElement = document.getElementById('root')!;
const hasSsrMarkup =
  rootElement.innerHTML.trim().length > 0 &&
  !rootElement.innerHTML.includes('<!--ssr-outlet-->');

if (hasSsrMarkup) {
  hydrateRoot(rootElement, <App />);
} else {
  createRoot(rootElement).render(<App />);
}
