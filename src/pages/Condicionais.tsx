import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { PageHeader } from '@/components/Layout';
import { SearchableSelect } from '@/components/FormControls';
import { Modal } from '@/components/Modal';
import { Spinner } from '@/components/Spinner';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { formatDateTime } from '@/lib/date';
import type { Colaborador, Condicional, CondicionalEvento, Produto } from '@/types';
import { AlertTriangle, Clock3, Eye, History, PackageCheck, Plus, RotateCcw, Search } from 'lucide-react';

type ViewMode = 'abertas' | 'historico';
type DisplayStatus = 'EM ABERTO' | 'PRÓXIMA DO VENCIMENTO' | 'VENCIDA' | 'DEVOLVIDA';

function getStatus(condicional: Condicional): DisplayStatus {
  if (condicional.status === 'DEVOLVIDA') return 'DEVOLVIDA';
  const remaining = new Date(condicional.vencimento_at).getTime() - Date.now();
  if (remaining <= 0) return 'VENCIDA';
  if (remaining <= 4 * 60 * 60 * 1000) return 'PRÓXIMA DO VENCIMENTO';
  return 'EM ABERTO';
}

function statusClass(status: DisplayStatus): string {
  if (status === 'VENCIDA') return 'bg-red-100 text-red-700';
  if (status === 'PRÓXIMA DO VENCIMENTO') return 'bg-orange-100 text-orange-700';
  if (status === 'DEVOLVIDA') return 'bg-emerald-100 text-emerald-700';
  return 'bg-blue-100 text-blue-700';
}

export function Condicionais() {
  const toast = useToast();
  const { user } = useAuth();
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([]);
  const [condicionais, setCondicionais] = useState<Condicional[]>([]);
  const [eventos, setEventos] = useState<CondicionalEvento[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<ViewMode>('abertas');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<DisplayStatus | 'TODOS'>('TODOS');
  const [produtoSel, setProdutoSel] = useState('');
  const [colaboradorSel, setColaboradorSel] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [observacao, setObservacao] = useState('');
  const [selected, setSelected] = useState<Condicional | null>(null);
  const [devolucaoQuantidade, setDevolucaoQuantidade] = useState('');
  const [devolucaoObservacao, setDevolucaoObservacao] = useState('');
  const [showRegister, setShowRegister] = useState(false);

  async function load() {
    setLoading(true);
    const [pRes, cRes, condRes] = await Promise.all([
      supabase.from('produtos').select('*').order('descricao'),
      supabase.from('colaboradores').select('*').eq('ativo', true).order('nome'),
      supabase.from('condicionais').select('*, produto:produtos(descricao, unidade), colaborador:colaboradores(nome, setor)').order('created_at', { ascending: false }),
    ]);
    if (pRes.error || cRes.error || condRes.error) toast.error('Erro ao carregar as condicionais.');
    setProdutos((pRes.data as Produto[]) ?? []);
    setColaboradores((cRes.data as Colaborador[]) ?? []);
    setCondicionais((condRes.data as Condicional[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function openDetails(condicional: Condicional) {
    setSelected(condicional);
    const { data, error } = await supabase.from('condicional_eventos').select('*').eq('condicional_id', condicional.id).order('ocorrido_at', { ascending: false });
    if (error) toast.error('Erro ao carregar o histórico.');
    setEventos((data as CondicionalEvento[]) ?? []);
  }

  async function register() {
    const q = Number.parseInt(quantidade, 10);
    if (!produtoSel || !colaboradorSel) {
      toast.warning('Selecione o produto e o funcionário.');
      return;
    }
    if (!q || q <= 0) {
      toast.warning('Informe uma quantidade válida.');
      return;
    }
    setSaving(true);
    const { data, error } = await supabase.rpc('registrar_condicional', {
      p_produto_id: produtoSel,
      p_quantidade: q,
      p_colaborador_id: colaboradorSel,
      p_usuario_id: user?.id,
      p_usuario_nome: user?.nome ?? user?.username,
      p_observacao: observacao.trim() || null,
    });
    setSaving(false);
    if (error || (data && !data.success)) {
      toast.error(data?.message ?? 'Não foi possível registrar a condicional.');
      return;
    }
    toast.success('Condicional registrada com sucesso.');
    setProdutoSel('');
    setColaboradorSel('');
    setQuantidade('');
    setObservacao('');
    setShowRegister(false);
    await load();
  }

  async function registerReturn() {
    if (!selected) return;
    const q = Number.parseInt(devolucaoQuantidade, 10);
    const pending = selected.quantidade_retirada - selected.quantidade_devolvida;
    if (!q || q <= 0 || q > pending) {
      toast.warning(`Informe uma quantidade entre 1 e ${pending}.`);
      return;
    }
    setSaving(true);
    const { data, error } = await supabase.rpc('registrar_devolucao_condicional', {
      p_condicional_id: selected.id,
      p_quantidade: q,
      p_usuario_id: user?.id,
      p_usuario_nome: user?.nome ?? user?.username,
      p_observacao: devolucaoObservacao.trim() || null,
    });
    setSaving(false);
    if (error || (data && !data.success)) {
      toast.error(data?.message ?? 'Não foi possível registrar a devolução.');
      return;
    }
    toast.success('Devolução registrada e estoque atualizado.');
    setDevolucaoQuantidade('');
    setDevolucaoObservacao('');
    await load();
    const refreshed = await supabase.from('condicionais').select('*, produto:produtos(descricao, unidade), colaborador:colaboradores(nome, setor)').eq('id', selected.id).maybeSingle();
    if (refreshed.data) await openDetails(refreshed.data as Condicional);
  }

  async function extend() {
    if (!selected) return;
    setSaving(true);
    const { data, error } = await supabase.rpc('estender_condicional', {
      p_condicional_id: selected.id,
      p_usuario_id: user?.id,
      p_usuario_nome: user?.nome ?? user?.username,
      p_observacao: 'Prazo estendido por mais 24 horas.',
    });
    setSaving(false);
    if (error || (data && !data.success)) {
      toast.error(data?.message ?? 'Não foi possível estender o prazo.');
      return;
    }
    toast.success('Prazo estendido por mais 24 horas.');
    await load();
    const refreshed = await supabase.from('condicionais').select('*, produto:produtos(descricao, unidade), colaborador:colaboradores(nome, setor)').eq('id', selected.id).maybeSingle();
    if (refreshed.data) await openDetails(refreshed.data as Condicional);
  }

  const visible = useMemo(() => condicionais.filter((item) => {
    const status = getStatus(item);
    const text = `${item.numero} ${item.produto?.descricao ?? ''} ${item.colaborador?.nome ?? ''}`.toLocaleLowerCase('pt-BR');
    const matchesText = search.trim().toLocaleLowerCase('pt-BR').split(/\s+/).filter(Boolean).every((term) => text.includes(term));
    const matchesMode = mode === 'abertas' ? status !== 'DEVOLVIDA' : true;
    return matchesText && matchesMode && (statusFilter === 'TODOS' || status === statusFilter);
  }), [condicionais, mode, search, statusFilter]);

  const produtoOptions = produtos.map((p) => ({ value: p.id, label: p.descricao, sublabel: `Disponível: ${p.estoque_atual} ${p.unidade}` }));
  const colaboradorOptions = colaboradores.map((c) => ({ value: c.id, label: c.nome, sublabel: c.setor ?? '' }));
  const selectedStatus = selected ? getStatus(selected) : null;

  if (loading) return <div className="flex items-center justify-center h-64"><Spinner size="lg" /></div>;

  return (
    <div>
      <PageHeader
        title="Condicional"
        subtitle="Controle de produtos retirados temporariamente por funcionários"
        actions={<button onClick={() => setShowRegister(true)} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition"><Plus className="w-4 h-4" /> Nova Condicional</button>}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="rounded-xl border border-blue-100 bg-blue-50 p-4"><p className="text-xs text-blue-700">Em aberto</p><p className="text-2xl font-bold text-blue-800">{condicionais.filter((c) => getStatus(c) === 'EM ABERTO').length}</p></div>
        <div className="rounded-xl border border-orange-100 bg-orange-50 p-4"><p className="text-xs text-orange-700">Próximas do vencimento</p><p className="text-2xl font-bold text-orange-800">{condicionais.filter((c) => getStatus(c) === 'PRÓXIMA DO VENCIMENTO').length}</p></div>
        <div className="rounded-xl border border-red-100 bg-red-50 p-4"><p className="text-xs text-red-700">Vencidas</p><p className="text-2xl font-bold text-red-800">{condicionais.filter((c) => getStatus(c) === 'VENCIDA').length}</p></div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4"><p className="text-xs text-emerald-700">Devolvidas</p><p className="text-2xl font-bold text-emerald-800">{condicionais.filter((c) => getStatus(c) === 'DEVOLVIDA').length}</p></div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
          <div className="flex gap-1">
            <button onClick={() => setMode('abertas')} className={`px-3 py-2 text-sm rounded-lg ${mode === 'abertas' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}>Em aberto</button>
            <button onClick={() => setMode('historico')} className={`px-3 py-2 text-sm rounded-lg flex items-center gap-2 ${mode === 'historico' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}><History className="w-4 h-4" /> Histórico completo</button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar produto ou funcionário" className="pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg" /></div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as DisplayStatus | 'TODOS')} className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"><option value="TODOS">Todas as situações</option><option value="EM ABERTO">Em aberto</option><option value="PRÓXIMA DO VENCIMENTO">Próxima do vencimento</option><option value="VENCIDA">Vencida</option><option value="DEVOLVIDA">Devolvida</option></select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px]"><thead><tr className="border-b border-gray-200 bg-gray-50"><th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Nº</th><th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Retirada</th><th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Funcionário</th><th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Produto</th><th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Retirada</th><th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Devolvida</th><th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Pendente</th><th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Limite</th><th className="text-left px-4 py-3 text-xs font-semibold text-gray-600 uppercase">Situação</th><th className="px-4 py-3"></th></tr></thead>
            <tbody>{visible.length === 0 ? <tr><td colSpan={10} className="px-4 py-12 text-center text-sm text-gray-400">Nenhuma condicional encontrada.</td></tr> : visible.map((item) => { const status = getStatus(item); return <tr key={item.id} className={`border-b border-gray-100 ${status === 'VENCIDA' ? 'bg-red-50/40' : ''}`}><td className="px-4 py-3 text-sm font-bold text-gray-800">#{item.numero}</td><td className="px-4 py-3 text-sm text-gray-600">{formatDateTime(item.retirada_at)}</td><td className="px-4 py-3 text-sm font-medium text-gray-800">{item.colaborador?.nome ?? '—'}</td><td className="px-4 py-3 text-sm text-gray-800">{item.produto?.descricao ?? '—'}</td><td className="px-4 py-3 text-sm">{item.quantidade_retirada} {item.produto?.unidade}</td><td className="px-4 py-3 text-sm">{item.quantidade_devolvida} {item.produto?.unidade}</td><td className="px-4 py-3 text-sm font-bold">{item.quantidade_retirada - item.quantidade_devolvida} {item.produto?.unidade}</td><td className="px-4 py-3 text-sm text-gray-600">{formatDateTime(item.vencimento_at)}</td><td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${statusClass(status)}`}>{status}</span></td><td className="px-4 py-3 text-right"><button onClick={() => openDetails(item)} className="p-2 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg" title="Ver detalhes"><Eye className="w-4 h-4" /></button></td></tr>; })}</tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={showRegister} onClose={() => !saving && setShowRegister(false)} title="Nova Condicional" size="md">
        <div className="space-y-4">
          <div className="rounded-lg bg-blue-50 border border-blue-100 p-3 text-sm text-blue-800">A retirada reduz o estoque imediatamente e o prazo de devolução será de 24 horas.</div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Produto *</label><SearchableSelect options={produtoOptions} value={produtoSel} onChange={setProdutoSel} placeholder="Selecione um produto" emptyMessage="Nenhum produto disponível" /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Quantidade *</label><input type="number" min={1} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} className="w-full px-3 py-2.5 border border-gray-300 rounded-lg" /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Funcionário *</label><SearchableSelect options={colaboradorOptions} value={colaboradorSel} onChange={setColaboradorSel} placeholder="Selecione um funcionário" emptyMessage="Nenhum funcionário ativo" /></div>
          <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Observação</label><textarea value={observacao} onChange={(e) => setObservacao(e.target.value)} rows={2} className="w-full px-3 py-2.5 border border-gray-300 rounded-lg resize-none" /></div>
          <div className="flex justify-end gap-3"><button onClick={() => setShowRegister(false)} className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700">Cancelar</button><button onClick={register} disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60">{saving ? <Spinner size="sm" /> : <PackageCheck className="w-4 h-4" />} Confirmar Condicional</button></div>
        </div>
      </Modal>

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title={selected ? `Condicional #${selected.numero}` : 'Detalhes'} size="lg">
        {selected && <div className="space-y-5"><div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm"><div><span className="text-gray-500">Funcionário</span><p className="font-semibold text-gray-800">{selected.colaborador?.nome}</p></div><div><span className="text-gray-500">Produto</span><p className="font-semibold text-gray-800">{selected.produto?.descricao}</p></div><div><span className="text-gray-500">Retirada</span><p className="font-semibold text-gray-800">{selected.quantidade_retirada} {selected.produto?.unidade}</p></div><div><span className="text-gray-500">Pendente</span><p className="font-semibold text-gray-800">{selected.quantidade_retirada - selected.quantidade_devolvida} {selected.produto?.unidade}</p></div></div><div className="grid grid-cols-2 gap-3"><div className="rounded-lg bg-gray-50 p-3 text-sm"><span className="text-gray-500">Retirada em</span><p className="font-medium">{formatDateTime(selected.retirada_at)}</p></div><div className="rounded-lg bg-gray-50 p-3 text-sm"><span className="text-gray-500">Limite de devolução</span><p className="font-medium">{formatDateTime(selected.vencimento_at)}</p></div></div><div className="flex items-center gap-2"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(selectedStatus ?? 'EM ABERTO')}`}>{selectedStatus}</span>{selectedStatus === 'VENCIDA' && <button onClick={extend} disabled={saving} className="ml-auto flex items-center gap-2 px-3 py-2 text-sm font-medium text-orange-700 bg-orange-50 border border-orange-200 rounded-lg hover:bg-orange-100"><Clock3 className="w-4 h-4" /> Estender condicional +24 horas</button>}</div>{selected.status !== 'DEVOLVIDA' && <div className="border border-gray-200 rounded-lg p-4 space-y-3"><h3 className="font-semibold text-gray-700 flex items-center gap-2"><RotateCcw className="w-4 h-4" /> Registrar Devolução</h3><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><input type="number" min={1} max={selected.quantidade_retirada - selected.quantidade_devolvida} value={devolucaoQuantidade} onChange={(e) => setDevolucaoQuantidade(e.target.value)} placeholder={`Quantidade (máx. ${selected.quantidade_retirada - selected.quantidade_devolvida})`} className="px-3 py-2.5 border border-gray-300 rounded-lg" /><input value={devolucaoObservacao} onChange={(e) => setDevolucaoObservacao(e.target.value)} placeholder="Observação opcional" className="px-3 py-2.5 border border-gray-300 rounded-lg" /></div><button onClick={registerReturn} disabled={saving} className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-60">Registrar Devolução</button></div>}<div><h3 className="font-semibold text-gray-700 mb-2">Histórico</h3><div className="space-y-2">{eventos.map((event) => <div key={event.id} className="flex items-center justify-between border-b border-gray-100 py-2 text-sm"><div><p className="font-medium text-gray-800">{event.tipo === 'RETIRADA' ? 'Retirada registrada' : event.tipo === 'DEVOLUCAO' ? `Devolução de ${event.quantidade}` : 'Prazo estendido por 24 horas'}</p><p className="text-xs text-gray-500">{formatDateTime(event.ocorrido_at)} · {event.usuario_nome ?? 'Sistema'}</p></div>{event.observacao && <span className="text-xs text-gray-500">{event.observacao}</span>}</div>)}</div></div></div>}
      </Modal>
    </div>
  );
}
