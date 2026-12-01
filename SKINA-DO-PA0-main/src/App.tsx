import { BakeryProvider, useBakery } from './context/BakeryContext.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { LoginView } from './features/LoginView.tsx';
import { VitrineDashboardView } from './features/VitrineDashboardView.tsx';
import { InventarioDiarioView } from './features/InventarioDiarioView.tsx';

function BakeryRouter() {
  const { perfilAtivo, abaAtiva } = useBakery();

  if (!perfilAtivo) {
    return <LoginView />;
  }

  return (
    <AppShell>
      {abaAtiva === 'vitrine' && <VitrineDashboardView />}
      {abaAtiva === 'contagem' && <InventarioDiarioView />}
    </AppShell>
  );
}

export function App() {
  return (
    <BakeryProvider>
      <BakeryRouter />
    </BakeryProvider>
  );
}

export default App;
