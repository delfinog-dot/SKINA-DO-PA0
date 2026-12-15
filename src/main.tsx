import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {iniciarAtualizacaoAutomaticaPwa} from './pwa/pwaUpdate.ts';

iniciarAtualizacaoAutomaticaPwa();

createRoot(document.getElementById('root')!).render(<App />);
