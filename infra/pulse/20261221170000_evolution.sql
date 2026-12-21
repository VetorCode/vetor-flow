-- Banco Evolution. Expor apenas os nomes dos grupos da instância monitorada.
create or replace view vetor_pulse.grupos as
select "remoteJid" jid, name nome from public."Chat"
where "instanceId"='c6e65ad7-8f2d-44be-9c44-8017087f5aa9'
  and "remoteJid" like '%@g.us';
revoke all on vetor_pulse.grupos from public;
grant select on vetor_pulse.grupos to pulse_reader;
