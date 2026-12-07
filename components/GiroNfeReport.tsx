import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import { Upload, FileText, X, Download, Loader2, AlertCircle, TrendingUp, Search, Info } from 'lucide-react';
import { giroNfeService } from '../services/giroNfeService';
import { Product } from '../types';
import { ANALISE_INFO, Analise, FilialSaldo, GiroLinha, NfeDoc, calcularGiro, parseNfeXml } from '../utils/giroNfe';

const TOM: Record<string, string> = {
    vermelho: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
    amarelo: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
    cinza: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
    verde: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    azul: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
};

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const dataBr = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '—');

const FILTROS: { id: 'todos' | 'alertas' | Analise; rotulo: string }[] = [
    { id: 'todos', rotulo: 'Todos' },
    { id: 'giro_alto', rotulo: 'Giro alto' },
    { id: 'esgotado', rotulo: 'Esgotados' },
    { id: 'sem_giro', rotulo: 'Sem giro' },
    { id: 'alertas', rotulo: 'Para conferir' },
    { id: 'nao_venda', rotulo: 'Brindes' },
];

export const GiroNfeReport: React.FC = () => {
    const [docs, setDocs] = useState<NfeDoc[]>([]);
    const [produtos, setProdutos] = useState<Product[]>([]);
    const [avisos, setAvisos] = useState<string[]>([]);
    const [carregando, setCarregando] = useState(false);
    const [erro, setErro] = useState('');
    const [filial, setFilial] = useState<FilialSaldo>('total');
    const [filtro, setFiltro] = useState<'todos' | 'alertas' | Analise>('todos');
    const [busca, setBusca] = useState('');
    const [arrastando, setArrastando] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const adicionar = useCallback(async (arquivos: FileList | File[]) => {
        const lista = Array.from(arquivos).filter((f) => /\.xml$/i.test(f.name));
        if (lista.length === 0) { setErro('Escolha arquivos .xml de NF-e.'); return; }
        setErro('');
        const novos: NfeDoc[] = [];
        const msgs: string[] = [];
        for (const f of lista) {
            try { novos.push(parseNfeXml(await f.text(), f.name)); }
            catch (e: any) { msgs.push(`${f.name}: ${e?.message || 'não foi possível ler'}`); }
        }
        setDocs((atual) => {
            const chaves = new Set(atual.map((d) => d.chave));
            const aceitos: NfeDoc[] = [];
            for (const d of novos) {
                if (chaves.has(d.chave)) { msgs.push(`${d.arquivo}: a NF ${d.numero} já foi carregada (arquivo repetido ignorado).`); continue; }
                chaves.add(d.chave); aceitos.push(d);
            }
            return [...atual, ...aceitos];
        });
        setAvisos(msgs);
    }, []);

    // Sempre que o conjunto de notas muda, consulta o saldo atual dos códigos.
    useEffect(() => {
        const codigos = Array.from(new Set(docs.flatMap((d) => d.itens.map((i) => i.codigo))));
        if (codigos.length === 0) { setProdutos([]); return; }
        let cancelado = false;
        setCarregando(true);
        giroNfeService.buscarProdutos(codigos)
            .then((p) => { if (!cancelado) { setProdutos(p); setErro(''); } })
            .catch((e: any) => { if (!cancelado) setErro(e?.message || 'Falha ao consultar o estoque.'); })
            .finally(() => { if (!cancelado) setCarregando(false); });
        return () => { cancelado = true; };
    }, [docs]);

    const resultado = useMemo(() => calcularGiro(docs, produtos, filial), [docs, produtos, filial]);

    const visiveis = useMemo(() => {
        const q = busca.trim().toLowerCase();
        return resultado.linhas.filter((l) => {
            if (filtro === 'alertas' && !['negativo', 'estoque_anterior'].includes(l.analise)) return false;
            if (filtro !== 'todos' && filtro !== 'alertas' && l.analise !== filtro) return false;
            return !q || l.codigo.toLowerCase().includes(q) || l.nome.toLowerCase().includes(q);
        });
    }, [resultado, filtro, busca]);

    const contagem = (a: Analise) => resultado.linhas.filter((l) => l.analise === a).length;

    const exportarCsv = () => {
        const nfs = docs.map((d) => d.numero);
        const linhas = visiveis.map((l: GiroLinha) => {
            const r: Record<string, string | number> = { Código: l.codigo, Produto: l.nome, Marca: l.marca };
            nfs.forEach((n) => { r[`Entrada NF ${n}`] = l.entradaPorNf[n] ?? ''; });
            Object.assign(r, {
                'Entrada total': l.entrada, 'Saldo CE': l.saldoCe, 'Saldo SC': l.saldoSc, 'Saldo SP': l.saldoSp,
                [`Saldo considerado (${filial})`]: l.saldo, Reservado: l.reservado, Vendido: l.vendido,
                '% vendido': `${Math.round(l.percVendido * 100)}%`, 'Primeira entrada': dataBr(l.primeiraEntrada),
                'Dias desde a entrada': l.diasDesdeEntrada, 'Vendas por dia': l.vendasPorDia.toFixed(2).replace('.', ','),
                'Cobertura (dias)': l.coberturaDias === null ? '' : Math.round(l.coberturaDias),
                'Preço unit.': l.preco.toFixed(2).replace('.', ','), 'Valor vendido (aprox.)': l.valorVendido.toFixed(2).replace('.', ','),
                Análise: ANALISE_INFO[l.analise].rotulo,
            });
            return r;
        });
        const csv = '﻿' + Papa.unparse(linhas, { delimiter: ';' });
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url; a.download = `giro-nfe-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
        URL.revokeObjectURL(url);
    };

    const cartao = 'bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 transition-colors';

    return (
        <div className="space-y-6">
            <div className={`${cartao} p-6`}>
                <div className="flex items-start gap-3 mb-4">
                    <TrendingUp className="w-6 h-6 text-brand-600 dark:text-brand-400 mt-0.5" />
                    <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Giro por NF-e (vendido = entrada − saldo atual)</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Envie os XMLs das notas que deram entrada. O sistema soma a quantidade de cada código, compara com o saldo de hoje e mostra o que já saiu.
                        </p>
                    </div>
                </div>

                <div
                    onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
                    onDragLeave={() => setArrastando(false)}
                    onDrop={(e) => { e.preventDefault(); setArrastando(false); adicionar(e.dataTransfer.files); }}
                    onClick={() => inputRef.current?.click()}
                    className={`cursor-pointer border-2 border-dashed rounded-xl p-8 text-center transition-colors ${arrastando ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20' : 'border-slate-300 dark:border-slate-600 hover:border-brand-400'}`}
                >
                    <Upload className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                    <p className="font-medium text-slate-700 dark:text-slate-200">Arraste os XMLs aqui ou clique para escolher</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Pode enviar várias notas de uma vez. Arquivos repetidos (mesma chave de acesso) são ignorados.</p>
                    <input ref={inputRef} type="file" accept=".xml,text/xml,application/xml" multiple className="hidden"
                        onChange={(e) => { if (e.target.files) adicionar(e.target.files); e.target.value = ''; }} />
                </div>

                {erro && <p className="mt-3 flex items-start gap-2 text-sm text-red-600 dark:text-red-400"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{erro}</p>}
                {avisos.length > 0 && (
                    <ul className="mt-3 text-sm text-amber-700 dark:text-amber-300 space-y-1">
                        {avisos.map((a, i) => <li key={i} className="flex items-start gap-2"><Info className="w-4 h-4 mt-0.5 shrink-0" />{a}</li>)}
                    </ul>
                )}

                {docs.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                        {docs.map((d) => (
                            <span key={d.chave} className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-sm text-slate-700 dark:text-slate-200"
                                title={`${d.emitente}\nChave: ${d.chave}`}>
                                <FileText className="w-4 h-4 text-brand-600" />
                                NF {d.numero} · {dataBr(d.dataEmissao)} · {d.itens.length} itens
                                <button onClick={() => setDocs((a) => a.filter((x) => x.chave !== d.chave))} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-600" aria-label={`Remover NF ${d.numero}`}>
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </span>
                        ))}
                        <button onClick={() => { setDocs([]); setAvisos([]); }} className="text-sm text-slate-500 hover:text-red-600 px-2">Limpar tudo</button>
                    </div>
                )}
            </div>

            {carregando && <div className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Consultando o saldo atual...</div>}

            {docs.length > 0 && !carregando && (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        {[
                            ['Entrou (XMLs)', num(resultado.totais.entrada) + ' un'],
                            ['Saldo atual', num(resultado.totais.saldo) + ' un'],
                            ['Vendido', num(resultado.totais.vendido) + ' un'],
                            ['Valor vendido (aprox.)', brl(resultado.totais.valorVendido)],
                        ].map(([t, v]) => (
                            <div key={t} className={`${cartao} p-4`}>
                                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t}</div>
                                <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{v}</div>
                            </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        {([['esgotado', 'Esgotados (repor?)'], ['sem_giro', 'Sem giro'], ['negativo', 'Saldo negativo'], ['estoque_anterior', 'Saldo > entrada']] as [Analise, string][]).map(([a, t]) => (
                            <button key={a} onClick={() => setFiltro(a)} className={`${cartao} p-3 text-left hover:border-brand-400`}>
                                <div className="text-xs text-slate-500 dark:text-slate-400">{t}</div>
                                <div className="text-xl font-bold text-slate-900 dark:text-white">{contagem(a)}</div>
                            </button>
                        ))}
                    </div>

                    <div className={`${cartao} p-4 flex flex-wrap items-center gap-3`}>
                        <div className="relative flex-1 min-w-[200px]">
                            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Filtrar por código ou nome"
                                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white" />
                        </div>
                        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                            Saldo considerado
                            <select value={filial} onChange={(e) => setFilial(e.target.value as FilialSaldo)}
                                className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                                <option value="total">Todas as filiais (CE+SC+SP)</option>
                                <option value="ce">Só CE</option><option value="sc">Só SC</option><option value="sp">Só SP</option>
                            </select>
                        </label>
                        <button onClick={exportarCsv} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-medium">
                            <Download className="w-4 h-4" /> Exportar CSV
                        </button>
                        <div className="w-full flex flex-wrap gap-2">
                            {FILTROS.map((f) => (
                                <button key={f.id} onClick={() => setFiltro(f.id)}
                                    className={`px-3 py-1.5 rounded-full text-sm border ${filtro === f.id ? 'bg-brand-600 text-white border-brand-600' : 'border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-brand-400'}`}>
                                    {f.rotulo}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className={`${cartao} overflow-x-auto`}>
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                                    <th className="px-4 py-3">Código</th><th className="px-4 py-3">Produto</th>
                                    <th className="px-4 py-3 text-right">Entrada</th><th className="px-4 py-3 text-right">Saldo</th>
                                    <th className="px-4 py-3 text-right">Vendido</th><th className="px-4 py-3">% vendido</th>
                                    <th className="px-4 py-3 text-right" title="Vendas por dia desde a primeira entrada">Vendas/dia</th>
                                    <th className="px-4 py-3 text-right" title="Quantos dias o saldo atual dura no ritmo de vendas">Cobertura</th>
                                    <th className="px-4 py-3">Análise</th>
                                </tr>
                            </thead>
                            <tbody>
                                {visiveis.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-400">Nenhum item neste filtro.</td></tr>}
                                {visiveis.map((l) => {
                                    const info = ANALISE_INFO[l.analise];
                                    const perc = Math.max(0, Math.min(1, l.percVendido));
                                    return (
                                        <tr key={l.codigo} className="border-b border-slate-100 dark:border-slate-700/60 hover:bg-slate-50 dark:hover:bg-slate-700/40">
                                            <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300">{l.codigo}</td>
                                            <td className="px-4 py-3 text-slate-900 dark:text-white min-w-[220px]">
                                                {l.nome}<div className="text-xs text-slate-500">{l.marca}{l.reservado > 0 ? ` · ${l.reservado} reservado(s)` : ''}</div>
                                            </td>
                                            <td className="px-4 py-3 text-right">{num(l.entrada)}</td>
                                            <td className={`px-4 py-3 text-right ${l.saldo < 0 ? 'text-red-600 font-semibold' : ''}`} title={`CE ${l.saldoCe} · SC ${l.saldoSc} · SP ${l.saldoSp}`}>{num(l.saldo)}</td>
                                            <td className={`px-4 py-3 text-right font-bold ${l.vendido < 0 ? 'text-amber-600' : 'text-slate-900 dark:text-white'}`}>{num(l.vendido)}</td>
                                            <td className="px-4 py-3 min-w-[110px]">
                                                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"><div className="h-full bg-brand-500" style={{ width: `${perc * 100}%` }} /></div>
                                                <div className="text-xs text-slate-500 mt-0.5">{l.vendido < 0 ? '—' : `${Math.round(l.percVendido * 100)}%`}</div>
                                            </td>
                                            <td className="px-4 py-3 text-right">{l.vendasPorDia > 0 ? num(l.vendasPorDia) : '—'}</td>
                                            <td className="px-4 py-3 text-right">{l.coberturaDias === null ? '—' : `${Math.round(l.coberturaDias)} d`}</td>
                                            <td className="px-4 py-3"><span title={info.dica} className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${TOM[info.tom]}`}>{info.rotulo}</span></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {resultado.naoEncontrados.length > 0 && (
                        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-200">
                            <strong>{resultado.naoEncontrados.length} código(s) da nota não existem no cadastro</strong> e ficaram de fora: {resultado.naoEncontrados.map((n) => `${n.codigo} (${n.quantidade} un)`).join(', ')}.
                        </div>
                    )}

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        "Vendido" é tudo que saiu do saldo desde a entrada: inclui também locações, empréstimos, baixas e perdas. Se o produto já tinha estoque antes da nota, o número fica subestimado. O valor usa o preço atual do cadastro.
                    </p>
                </>
            )}
        </div>
    );
};
