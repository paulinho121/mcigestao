/**
 * Relatório de giro por NF-e: o que entrou (XMLs) menos o que sobrou no sistema = o que saiu (vendido).
 * Lógica pura (sem tela e sem banco) para poder ser conferida isoladamente.
 */
import { Product } from '../types';

export interface NfeItem {
    codigo: string;
    descricao: string;
    quantidade: number;
}

export interface NfeDoc {
    chave: string;
    numero: string;
    emitente: string;
    dataEmissao: string;       // AAAA-MM-DD
    itens: NfeItem[];
    arquivo: string;
}

export type FilialSaldo = 'total' | 'ce' | 'sc' | 'sp';

export type Analise =
    | 'negativo'          // saldo negativo no sistema
    | 'estoque_anterior'  // saldo maior que a entrada
    | 'nao_venda'         // brinde / catálogo / peça: a saída não é venda
    | 'esgotado'
    | 'sem_giro'
    | 'giro_alto'
    | 'giro_medio'
    | 'giro_baixo';

export interface GiroLinha {
    codigo: string;
    nome: string;
    marca: string;
    imagem?: string;
    entradaPorNf: Record<string, number>;   // número da NF -> quantidade
    entrada: number;
    saldo: number;                          // conforme a filial escolhida
    saldoCe: number;
    saldoSc: number;
    saldoSp: number;
    reservado: number;
    vendido: number;                        // entrada − saldo (pode ser negativo: havia estoque anterior)
    percVendido: number;                    // 0..1
    primeiraEntrada: string;                // AAAA-MM-DD
    diasDesdeEntrada: number;
    vendasPorDia: number;
    coberturaDias: number | null;           // saldo ÷ vendas por dia
    preco: number;
    valorVendido: number;
    analise: Analise;
}

export interface GiroResultado {
    linhas: GiroLinha[];
    naoEncontrados: { codigo: string; descricao: string; quantidade: number }[];
    totais: { entrada: number; saldo: number; vendido: number; valorVendido: number };
}

const TEXTOS_NAO_VENDA = ['FREEBIE', 'CATALOGO', 'CATÁLOGO', 'T-SHIRT', 'EARPOD', 'SPARE PARTS', 'RELATED PRODUCTS', 'BRINDE'];

export const ANALISE_INFO: Record<Analise, { rotulo: string; dica: string; tom: 'vermelho' | 'amarelo' | 'cinza' | 'verde' | 'azul' }> = {
    negativo: { rotulo: 'Saldo negativo', dica: 'O sistema está com saldo negativo: conferir baixas e transferências.', tom: 'vermelho' },
    estoque_anterior: { rotulo: 'Saldo > entrada', dica: 'O saldo é maior que a entrada: havia estoque anterior ou a entrada foi lançada a mais.', tom: 'amarelo' },
    nao_venda: { rotulo: 'Brinde / catálogo', dica: 'Brinde, catálogo ou peça: a saída provavelmente é distribuição, não venda.', tom: 'cinza' },
    esgotado: { rotulo: 'Esgotado', dica: 'Vendeu tudo que entrou: avaliar reposição.', tom: 'vermelho' },
    sem_giro: { rotulo: 'Sem giro', dica: 'Nada saiu desde a entrada.', tom: 'cinza' },
    giro_alto: { rotulo: 'Giro alto', dica: '60% ou mais do que entrou já saiu.', tom: 'verde' },
    giro_medio: { rotulo: 'Giro médio', dica: 'Entre 25% e 60% já saiu.', tom: 'azul' },
    giro_baixo: { rotulo: 'Giro baixo', dica: 'Menos de 25% saiu.', tom: 'amarelo' },
};

// ───────────────────────────── leitura do XML ─────────────────────────────

function texto(el: Element | null | undefined, tag: string): string {
    const n = el?.getElementsByTagName(tag)[0];
    return (n?.textContent || '').trim();
}

/** Lê uma NF-e (XML da SEFAZ). Aceita o XML de "nfeProc" ou só o "NFe". Lança Error com mensagem em português. */
export function parseNfeXml(xml: string, arquivo: string): NfeDoc {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) throw new Error('não é um XML válido');
    const inf = doc.getElementsByTagName('infNFe')[0];
    if (!inf) throw new Error('não é um XML de NF-e (faltou o bloco infNFe)');

    const chave = (inf.getAttribute('Id') || '').replace(/^NFe/, '') || texto(doc.documentElement, 'chNFe');
    const ide = inf.getElementsByTagName('ide')[0];
    const emit = inf.getElementsByTagName('emit')[0];
    const dh = texto(ide, 'dhEmi') || texto(ide, 'dEmi');
    const itens: NfeItem[] = [];
    Array.from(inf.getElementsByTagName('det')).forEach((det) => {
        const prod = det.getElementsByTagName('prod')[0];
        const codigo = texto(prod, 'cProd');
        const q = Number(texto(prod, 'qCom').replace(',', '.'));
        if (codigo && Number.isFinite(q)) itens.push({ codigo, descricao: texto(prod, 'xProd'), quantidade: q });
    });
    if (itens.length === 0) throw new Error('a nota não tem itens');
    return {
        chave: chave || `${arquivo}:${texto(ide, 'nNF')}`,
        numero: texto(ide, 'nNF'),
        emitente: texto(emit, 'xNome'),
        dataEmissao: dh.slice(0, 10),
        itens,
        arquivo,
    };
}

// ───────────────────────────── cálculo ─────────────────────────────

function diasEntre(inicioIso: string, hoje: Date): number {
    const [y, m, d] = inicioIso.split('-').map(Number);
    if (!y || !m || !d) return 0;
    const a = Date.UTC(y, m - 1, d);
    const b = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    return Math.max(0, Math.round((b - a) / 86400000));
}

export function classificar(entrada: number, saldo: number, descricao: string): Analise {
    const vendido = entrada - saldo;
    const eBrinde = TEXTOS_NAO_VENDA.some((t) => descricao.toUpperCase().includes(t));
    if (saldo < 0) return 'negativo';
    if (vendido < 0) return 'estoque_anterior';
    if (eBrinde && vendido > 0) return 'nao_venda';
    if (saldo === 0 && vendido > 0) return 'esgotado';
    if (vendido === 0) return 'sem_giro';
    const perc = entrada > 0 ? vendido / entrada : 0;
    if (perc >= 0.6) return 'giro_alto';
    if (perc >= 0.25) return 'giro_medio';
    return 'giro_baixo';
}

function saldoDa(p: Product, filial: FilialSaldo): number {
    const ce = p.stock_ce || 0, sc = p.stock_sc || 0, sp = p.stock_sp || 0;
    switch (filial) {
        case 'ce': return ce;
        case 'sc': return sc;
        case 'sp': return sp;
        default: return ce + sc + sp;
    }
}

/** Junta as notas (sem repetir a mesma chave de acesso) e compara com o saldo atual dos produtos. */
export function calcularGiro(docs: NfeDoc[], produtos: Product[], filial: FilialSaldo, hoje: Date = new Date()): GiroResultado {
    const porId = new Map(produtos.map((p) => [String(p.id), p]));
    const acumulado = new Map<string, { descricao: string; porNf: Record<string, number>; primeira: string }>();

    const vistas = new Set<string>();
    for (const nf of docs) {
        if (vistas.has(nf.chave)) continue;
        vistas.add(nf.chave);
        for (const it of nf.itens) {
            const a = acumulado.get(it.codigo) ?? { descricao: it.descricao, porNf: {}, primeira: nf.dataEmissao };
            a.porNf[nf.numero] = (a.porNf[nf.numero] || 0) + it.quantidade;
            if (nf.dataEmissao && (!a.primeira || nf.dataEmissao < a.primeira)) a.primeira = nf.dataEmissao;
            acumulado.set(it.codigo, a);
        }
    }

    const linhas: GiroLinha[] = [];
    const naoEncontrados: GiroResultado['naoEncontrados'] = [];
    acumulado.forEach((a, codigo) => {
        const entrada = Object.values(a.porNf).reduce((s, q) => s + q, 0);
        const p = porId.get(codigo);
        if (!p) { naoEncontrados.push({ codigo, descricao: a.descricao, quantidade: entrada }); return; }
        const saldo = saldoDa(p, filial);
        const vendido = entrada - saldo;
        const dias = diasEntre(a.primeira, hoje);
        const vendasPorDia = dias > 0 ? Math.max(vendido, 0) / dias : 0;
        linhas.push({
            codigo,
            nome: p.name,
            marca: p.brand,
            imagem: p.image_url,
            entradaPorNf: a.porNf,
            entrada,
            saldo,
            saldoCe: p.stock_ce || 0,
            saldoSc: p.stock_sc || 0,
            saldoSp: p.stock_sp || 0,
            reservado: p.reserved || 0,
            vendido,
            percVendido: entrada > 0 ? vendido / entrada : 0,
            primeiraEntrada: a.primeira,
            diasDesdeEntrada: dias,
            vendasPorDia,
            coberturaDias: vendasPorDia > 0 ? Math.max(saldo, 0) / vendasPorDia : null,
            preco: p.price || 0,
            valorVendido: Math.max(vendido, 0) * (p.price || 0),
            analise: classificar(entrada, saldo, `${a.descricao} ${p.name}`),
        });
    });

    linhas.sort((x, y) => y.vendido - x.vendido || x.codigo.localeCompare(y.codigo, 'pt-BR', { numeric: true }));
    naoEncontrados.sort((x, y) => x.codigo.localeCompare(y.codigo, 'pt-BR', { numeric: true }));
    return {
        linhas,
        naoEncontrados,
        totais: {
            entrada: linhas.reduce((s, l) => s + l.entrada, 0),
            saldo: linhas.reduce((s, l) => s + l.saldo, 0),
            vendido: linhas.reduce((s, l) => s + Math.max(l.vendido, 0), 0),
            valorVendido: linhas.reduce((s, l) => s + l.valorVendido, 0),
        },
    };
}
