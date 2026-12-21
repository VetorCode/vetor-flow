-- O ciclo nasce na mesma transação da mensagem. A ordenação pela origem também
-- reconcilia entregas atrasadas e correções de papel feitas pela equipe na inbox.
alter table public.pulse_mensagens
  add column da_instancia boolean not null default false,
  add column alteracao text check (alteracao in ('edicao','revogacao')),
  add column transcricao text,
  add column sla_na_entrada int check (sla_na_entrada between 1 and 43200);
grant update(alteracao,transcricao) on public.pulse_mensagens to vetor_pulse_worker;
grant select on public.pulse_eventos to vetor_pulse_worker;
create policy pulse_contexto on public.pulse_eventos for select to vetor_pulse_worker
  using (excluido_em is null and exists(select 1 from public.pulse_mensagens m where m.id=mensagem_id));

create or replace view public.pulse_ciclos_sla with (security_invoker=true) as
with fluxo as (
  select m.id,m.agencia_id,m.cliente_id,m.grupo_id,m.enviada_em,m.criado_em,m.enviada_em>=g.inicio atual,
    coalesce(m.sla_na_entrada,g.sla_minutos) minutos,
    p.papel='desconhecido' and not m.da_instancia incerto,
    m.da_instancia or p.papel in ('cs_vetor','operacao_vetor') equipe
  from public.pulse_mensagens m join public.pulse_participantes p on p.id=m.participante_id
    join public.pulse_grupos g on g.id=m.grupo_id
  where m.excluido_em is null and p.excluido_em is null
    and m.tipo in ('text','image','audio','video','sticker','document','conversation','extendedTextMessage',
      'imageMessage','audioMessage','videoMessage','documentMessage','stickerMessage')
), marcadas as (
  select *,count(*) filter(where equipe) over (partition by grupo_id,atual order by enviada_em,criado_em,id
    rows between unbounded preceding and 1 preceding) ciclo from fluxo
), ciclos as (
  select agencia_id,cliente_id,grupo_id,ciclo,
    (array_agg(id order by enviada_em,criado_em,id) filter(where not equipe))[1] id,
    min(enviada_em) filter(where not equipe) inicio,
    min(enviada_em) filter(where equipe) resposta,
    (array_agg(id) filter(where equipe))[1] resposta_id,
    (array_agg(minutos order by enviada_em,criado_em,id) filter(where not equipe))[1] minutos,
    bool_or(incerto) provisoria,count(*) filter(where not equipe) quantidade
  from marcadas group by agencia_id,cliente_id,grupo_id,atual,ciclo having bool_or(not equipe) and (atual or bool_or(equipe))
)
select *, inicio + make_interval(mins=>minutos) limite,
  coalesce(resposta,now())>inicio + make_interval(mins=>minutos) fora_sla
from ciclos;

create or replace view public.pulse_indicadores with (security_invoker=true) as
with mensagens as not materialized (
  select m.*,case when m.da_instancia then 'operacao_vetor' else p.papel end papel
  from public.pulse_mensagens m join public.pulse_participantes p on p.id=m.participante_id
), itens as (
  select m.grupo_id,e.tipo,e.estado,e.prazo,e.resolvido_em,m.enviada_em
  from public.pulse_eventos e join mensagens m on m.id=e.mensagem_id
  where e.estado in ('confirmado','resolvido')
), prazos as (
  select grupo_id,round(avg(extract(epoch from resposta-inicio)/60)) media,
    count(*) filter(where fora_sla) atrasos, min(inicio) filter(where resposta is null) aberto_desde,
    min(limite) filter(where resposta is null) vence_em,
    bool_or(provisoria) filter(where resposta is null) provisoria
  from public.pulse_ciclos_sla group by grupo_id
)
select g.id,g.cliente_id,g.nome,g.sla_minutos,
 count(*) filter(where i.tipo='pedido' and i.estado='confirmado') abertos,
 count(*) filter(where i.tipo='pedido' and i.estado='confirmado' and i.prazo<now()) vencidos,
 s.media primeira_resposta_min,coalesce(s.atrasos,0::bigint) fora_sla,
 round(avg(extract(epoch from i.resolvido_em-i.enviada_em)/60) filter(where i.tipo='pedido')) resolucao_min,
 count(*) filter(where i.tipo='mudanca_escopo') mudancas_escopo,
 (select max(enviada_em) from mensagens where grupo_id=g.id and papel in ('cliente','stakeholder')) ultimo_cliente,
 (select max(enviada_em) from mensagens where grupo_id=g.id and papel in ('cs_vetor','operacao_vetor')) ultima_vetor,
 (select jsonb_object_agg(papel,n) from (select papel,count(*) n from mensagens where grupo_id=g.id group by papel) p) participacao,
 s.aberto_desde,s.vence_em,s.provisoria
from public.pulse_grupos g left join itens i on i.grupo_id=g.id left join prazos s on s.grupo_id=g.id
group by g.id,s.media,s.atrasos,s.aberto_desde,s.vence_em,s.provisoria;
revoke all on public.pulse_ciclos_sla from public,anon,authenticated;
grant select on public.pulse_ciclos_sla,public.pulse_indicadores to authenticated,vetor_pulse_worker,service_role;

-- Só considerar trecho da transcrição vinculada à própria mensagem.
alter policy pulse_extrair on public.pulse_eventos with check (
 estado='pendente' and responsavel_id is null and resolvido_em is null and exists(
  select 1 from public.pulse_mensagens m where m.id=mensagem_id and
    (strpos(m.texto,evidencia)>0 or strpos(m.transcricao,evidencia)>0)));
create index pulse_pendencias on public.pulse_eventos(mensagem_id) where estado in ('pendente','confirmado');
