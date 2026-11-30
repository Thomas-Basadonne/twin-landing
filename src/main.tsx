import { createRoot } from 'react-dom/client';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import { App } from './App';
import { LangProvider } from './i18n';
import './styles.css';

const root = document.getElementById('root');
if (root)
  createRoot(root).render(
    <LangProvider>
      <App />
    </LangProvider>,
  );
