import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { PageHeader } from '@/components/Layout';
import { Spinner } from '@/components/Spinner';
import { formatDateTime } from '@/lib/date';
import { Package, Boxes, AlertTriangle, AlertCircle, TrendingUp, TrendingDown, Activity } from 'lucide-react';

interface DashboardStats {
  totalProdutos: number;
  itensEmEstoque: number;
  produtosNoMinimo: number;
  produtosAbaixoMinimo: number;
  entradasMes: number;
  saidasMes: number;
}

export function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [movimentacoes, setMovimentacoes] = useState<{ id: string; tipo: string; produto: { descricao: string } | null; quantidade: number; created_at: string }[]>([]);
  const [criticos, setCriticos] = useState<{ id: string; descricao: string; estoque_atual: number; estoque_minimo: number }[]>([]);
  const [consumoMensal, setConsumoMensal] = useState<{ mes: string; total: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const now = new Date();
      const startMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

      const [prodRes, movRes, critRes, consumoRes] = await Promise.all([
        supabase.from('produtos').select('id, estoque_atual, estoque_minimo'),
        supabase.from('movimentacoes')
          .select('id, tipo, quantidade, created_at, produto:produtos(descricao)')
          .order('created_at', { ascending: false })
          .limit(8),
        supabase.from('produtos')
          .select('id, descricao, estoque_atual, estoque_minimo')
          .order('estoque_atual', { ascending: true })
          .limit(1000),
        supabase.from('movimentacoes')
          .select('tipo, quantidade, created_at')
          .eq('tipo', 'SAIDA')
          .gte('created_at', new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString()),
      ]);

      const produtos = prodRes.data ?? [];
      const movs = movRes.data ?? [];
      const crit = critRes.data ?? [];
      const consumo = consumoRes.data ?? [];

      setStats({
        totalProdutos: produtos.length,
        itensEmEstoque: produtos.reduce((s, p) => s + (p.estoque_atual ?? 0), 0),
        produtosNoMinimo: produtos.filter((p) => p.estoque_atual === p.estoque_minimo && p.estoque_minimo > 0).length,
        produtosAbaixoMinimo: produtos.filter((p) => p.estoque_atual < p.estoque_minimo).length,
        entradasMes: (movRes.data ?? []).filter((m) => m.tipo === 'ENTRADA' && m.created_at >= startMonth).reduce((s, m) => s + m.quantidade, 0),
        saidasMes: (movRes.data ?? []).filter((m) => m.tipo === 'SAIDA' && m.created_at >= startMonth).reduce((s, m) => s + m.quantidade, 0),
      });

      // Recompute entradas/saidas mes from all month data (movRes limited to 8, use separate query)
      const { data: allMovs } = await supabase.from('movimentacoes')
        .select('tipo, quantidade, created_at')
        .gte('created_at', startMonth);
      const allM = allMovs ?? [];
      setStats((prev) => prev ? {
        ...prev,
        entradasMes: allM.filter((m) => m.tipo === 'ENTRADA').reduce((s, m) => s + m.quantidade, 0),
        saidasMes: allM.filter((m) => m.tipo === 'SAIDA').reduce((s, m) => s + m.quantidade, 0),
      } : prev);

      setMovimentacoes(movs as unknown as typeof movimentacoes);
      setCriticos(crit.filter((p) => p.estoque_atual <= p.estoque_minimo && p.estoque_minimo > 0).slice(0, 5));

      // Build monthly consumption chart (last 6 months)
      const monthMap = new Map<string, number>();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.toLocaleDateString('pt-BR', { month: 'short' })}`;
        monthMap.set(key, 0);
      }
      consumo.forEach((m) => {
        const d = new Date(m.created_at);
        const key = d.toLocaleDateString('pt-BR', { month: 'short' });
        monthMap.set(key, (monthMap.get(key) ?? 0) + m.quantidade);
      });
      setConsumoMensal(Array.from(monthMap.entries()).map(([mes, total]) => ({ mes, total })));

      setLoading(false);
    }
    load();
  }, []);

  if (loading || !stats) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
      </div>
    );
  }

  const cards = [
    { label: 'Total de Produtos', value: stats.totalProdutos, icon: Package, color: 'blue' },
    { label: 'Itens em Estoque', value: stats.itensEmEstoque, icon: Boxes, color: 'emerald' },
    { label: 'Produtos no Mínimo', value: stats.produtosNoMinimo, icon: AlertTriangle, color: 'orange' },
    { label: 'Abaixo do Mínimo', value: stats.produtosAbaixoMinimo, icon: AlertCircle, color: 'red' },
    { label: 'Entradas do Mês', value: stats.entradasMes, icon: TrendingUp, color: 'teal' },
    { label: 'Saídas do Mês', value: stats.saidasMes, icon: TrendingDown, color: 'rose' },
  ];

  const colorMap: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    orange: 'bg-orange-50 text-orange-600 border-orange-100',
    red: 'bg-red-50 text-red-600 border-red-100',
    teal: 'bg-teal-50 text-teal-600 border-teal-100',
    rose: 'bg-rose-50 text-rose-600 border-rose-100',
  };

  const maxConsumo = Math.max(...consumoMensal.map((c) => c.total), 1);

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Visão geral do estoque de consumo" />

      {/* Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-6">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className={`rounded-xl border p-4 ${colorMap[card.color]}`}>
              <Icon className="w-5 h-5 mb-2" />
              <p className="text-2xl font-bold">{card.value}</p>
              <p className="text-xs text-gray-600 mt-0.5 leading-tight">{card.label}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent movements */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-4 h-4 text-gray-500" />
            <h3 className="text-sm font-semibold text-gray-700">Últimas Movimentações</h3>
          </div>
          {movimentacoes.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">Nenhuma movimentação registrada.</p>
          ) : (
            <div className="space-y-2">
              {movimentacoes.map((m) => (
                <div key={m.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold ${
                      m.tipo === 'ENTRADA' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                    }`}>
                      {m.tipo === 'ENTRADA' ? '+' : '−'}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-gray-800">{m.produto?.descricao ?? '—'}</p>
                      <p className="text-xs text-gray-400">{formatDateTime(m.created_at)}</p>
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-gray-700">{m.quantidade}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Critical products */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <AlertCircle className="w-4 h-4 text-red-500" />
            <h3 className="text-sm font-semibold text-gray-700">Produtos Críticos</h3>
          </div>
          {criticos.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">Nenhum produto em estado crítico.</p>
          ) : (
            <div className="space-y-2">
              {criticos.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-gray-800">{p.descricao}</p>
                    <p className="text-xs text-gray-400">Mínimo: {p.estoque_minimo}</p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    p.estoque_atual < p.estoque_minimo ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'
                  }`}>
                    {p.estoque_atual}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Monthly consumption chart */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mt-6">
        <div className="flex items-center gap-2 mb-4">
          <TrendingDown className="w-4 h-4 text-gray-500" />
          <h3 className="text-sm font-semibold text-gray-700">Consumo Mensal (últimos 6 meses)</h3>
        </div>
        <div className="flex items-end justify-between gap-2 h-48">
          {consumoMensal.map((c) => (
            <div key={c.mes} className="flex-1 flex flex-col items-center gap-2">
              <div className="w-full flex-1 flex items-end">
                <div
                  className="w-full bg-gradient-to-t from-blue-600 to-blue-400 rounded-t-md transition-all duration-500 hover:from-blue-700 hover:to-blue-500 relative group"
                  style={{ height: `${(c.total / maxConsumo) * 100}%`, minHeight: c.total > 0 ? '4px' : '0' }}
                >
                  <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-bold text-gray-700 opacity-0 group-hover:opacity-100 transition">
                    {c.total}
                  </span>
                </div>
              </div>
              <span className="text-xs text-gray-500 capitalize">{c.mes}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
