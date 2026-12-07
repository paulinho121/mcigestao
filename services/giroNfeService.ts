import { supabase } from '../lib/supabase';
import { Product } from '../types';

export const giroNfeService = {
    /** Busca os produtos pelos códigos (cProd) das notas. Lê em blocos para não estourar o tamanho da consulta. */
    async buscarProdutos(codigos: string[]): Promise<Product[]> {
        if (!supabase || codigos.length === 0) return [];
        const unicos = Array.from(new Set(codigos));
        const resultado: Product[] = [];
        for (let i = 0; i < unicos.length; i += 100) {
            const bloco = unicos.slice(i, i + 100);
            const { data, error } = await supabase.from('products').select('*').in('id', bloco);
            if (error) throw new Error(`Falha ao consultar o estoque: ${error.message}`);
            resultado.push(...((data as Product[]) || []));
        }
        return resultado;
    },
};
