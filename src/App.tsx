import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/components/Toast';
import { FullPageSpinner } from '@/components/Spinner';
import { LoginScreen } from '@/pages/LoginScreen';
import { ChangePasswordScreen } from '@/pages/ChangePasswordScreen';
import { Layout, type PageKey } from '@/components/Layout';
import { Dashboard } from '@/pages/Dashboard';
import { Produtos } from '@/pages/Produtos';
import { Colaboradores } from '@/pages/Colaboradores';
import { EntradaProdutos } from '@/pages/EntradaProdutos';
import { SaidaProdutos } from '@/pages/SaidaProdutos';
import { Condicionais } from '@/pages/Condicionais';
import { ControleEstoque } from '@/pages/ControleEstoque';
import { Relatorios } from '@/pages/Relatorios';
import { Usuarios } from '@/pages/Usuarios';
import { Modal } from '@/components/Modal';
import { supabase } from '@/lib/supabase';

type ExpiredConditional = { id: string; numero: number; vencimento_at: string; quantidade_retirada: number; quantidade_devolvida: number; produto: { descricao: string } | null; colaborador: { nome: string } | null };

function ExpiredConditionalAlert({ onOpen }: { onOpen: () => void }) {
  const [expired, setExpired] = useState<ExpiredConditional[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function check() {
      const { data } = await supabase
        .from('condicionais')
        .select('id, numero, vencimento_at, quantidade_retirada, quantidade_devolvida, produto:produtos(descricao), colaborador:colaboradores(nome)')
        .eq('status', 'ABERTA')
        .lt('vencimento_at', new Date().toISOString());
      if (!active) return;
      const rows = (data as unknown as ExpiredConditional[]) ?? [];
      setExpired(rows);
      if (rows.length > 0) {
        const fingerprint = rows.map((row) => row.id).sort().join(',');
        if (sessionStorage.getItem('condicionais_expiradas_aviso') !== fingerprint) {
          sessionStorage.setItem('condicionais_expiradas_aviso', fingerprint);
          setOpen(true);
        }
      }
    }
    check();
    const interval = window.setInterval(check, 60_000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);

  if (!open || expired.length === 0) return null;
  return (
    <Modal isOpen={open} onClose={() => setOpen(false)} title="Atenção: condicionais vencidas" size="md" variant="danger">
      <div className="text-center">
        <AlertTriangle className="w-14 h-14 text-red-500 mx-auto mb-4" />
        <p className="text-gray-700 font-medium">Existem produtos em condicional com prazo de devolução vencido.</p>
        <div className="mt-4 space-y-2 text-left max-h-48 overflow-y-auto">
          {expired.map((row) => <div key={row.id} className="rounded-lg bg-red-50 border border-red-100 p-3 text-sm"><p className="font-semibold text-red-800">#{row.numero} · {row.produto?.descricao ?? 'Produto'}</p><p className="text-red-700">{row.colaborador?.nome ?? 'Funcionário'} · Pendente: {row.quantidade_retirada - row.quantidade_devolvida}</p><p className="text-xs text-red-600">Vencimento: {new Date(row.vencimento_at).toLocaleString('pt-BR')}</p></div>)}
        </div>
        <button onClick={() => { setOpen(false); onOpen(); }} className="mt-6 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium">Visualizar Condicionais</button>
      </div>
    </Modal>
  );
}

function AppContent() {
  const { user, loading } = useAuth();
  const [page, setPage] = useState<PageKey>('dashboard');

  if (loading) return <FullPageSpinner />;
  if (!user) return <LoginScreen />;
  if (user.primeiro_acesso) return <ChangePasswordScreen />;

  const pages: Record<PageKey, React.ReactNode> = {
    dashboard: <Dashboard />,
    produtos: <Produtos />,
    colaboradores: <Colaboradores />,
    entrada: <EntradaProdutos />,
    saida: <SaidaProdutos />,
    condicionais: <Condicionais />,
    estoque: <ControleEstoque />,
    relatorios: <Relatorios />,
    usuarios: <Usuarios />,
  };

  return (
    <>
      <Layout currentPage={page} onNavigate={setPage}>{pages[page]}</Layout>
      <ExpiredConditionalAlert onOpen={() => setPage('condicionais')} />
    </>
  );
}

export default function App() {
  return <ToastProvider><AuthProvider><AppContent /></AuthProvider></ToastProvider>;
}
