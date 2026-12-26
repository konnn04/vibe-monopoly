import { createRoot } from 'react-dom/client';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import { loadManifest } from './game/assets';
import { startDiscord } from './game/discord';
import './index.css';
import { App } from './ui/App';

void startDiscord();
void loadManifest().then(() => createRoot(document.getElementById('root')!).render(<App />));
