-- Corrige a ligação da proposta Pivot / Cocari (trazida da Base44) com o lead dela.
update public.propostas p
   set lead_id = (select l.id from public.leads l
                   where l.agencia_id = p.agencia_id and l.excluido_em is null
                     and lower(l.empresa) = 'pivot / cocari' order by l.criado_em limit 1)
 where p.prospecto_nome = 'Pivot / Cocari' and p.excluido_em is null
   and exists (select 1 from public.leads l
                where l.agencia_id = p.agencia_id and l.excluido_em is null
                  and lower(l.empresa) = 'pivot / cocari');
