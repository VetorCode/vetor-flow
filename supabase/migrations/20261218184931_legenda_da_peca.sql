-- Legenda do post: texto que acompanha a arte. Alimenta a prévia "como postado" que o cliente vê ao aprovar.
alter table public.pecas
  add column legenda text check (legenda is null or char_length(legenda) <= 2200);

create or replace function public.definir_legenda_peca(p_peca uuid, p_legenda text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_legenda text := nullif(btrim(coalesce(p_legenda, '')), '');
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Só a equipe escreve a legenda.' using errcode = '42501';
  end if;
  if v_legenda is not null and char_length(v_legenda) > 2200 then
    raise exception 'A legenda aceita até 2.200 caracteres.' using errcode = '22023';
  end if;
  update public.pecas
     set legenda = v_legenda
   where id = p_peca and agencia_id = v_agencia and excluido_em is null
     and status not in ('cancelada', 'concluida')
     and cliente_id in (select app.clientes_da_equipe());
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.definir_legenda_peca(uuid, text) from public, anon;
grant execute on function public.definir_legenda_peca(uuid, text) to authenticated;
