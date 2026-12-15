import { BakeryProvider, useBakery } from './context/BakeryContext.tsx';
import { AppShell, PwaUpdateBanner } from './components/layout/AppShell.tsx';
import { LoginView } from './features/LoginView.tsx';
import { VitrineDashboardView } from './features/VitrineDashboardView.tsx';
import { EstoqueListaView } from './features/EstoqueListaView.tsx';
import { InventarioDiarioView } from './features/InventarioDiarioView.tsx';

function BakeryRouter() {
  const { perfilAtivo, abaAtiva } = useBakery();

  if (!perfilAtivo) {
    return (
      <>
        <div className="sticky top-0 z-30 w-full max-w-full">
          <PwaUpdateBanner comSafeAreaTopo />
        </div>
        <LoginView />
      </>
    );
  }

  return (
    <AppShell>
      {abaAtiva === 'vitrine' && <VitrineDashboardView />}
      {abaAtiva === 'estoque' && <EstoqueListaView />}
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
