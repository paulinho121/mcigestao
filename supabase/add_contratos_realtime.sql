-- Atualização instantânea da lista de contratos entre PCs (opcional).
-- Sem isto a lista ainda se atualiza sozinha a cada 15 segundos; com isto, na hora.
-- Rodar uma vez no SQL Editor do Supabase.
do $$
begin
    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'contratos_locacao'
    ) then
        alter publication supabase_realtime add table public.contratos_locacao;
    end if;
end $$;
