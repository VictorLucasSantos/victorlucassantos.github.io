-- Fila de senha do açougue: banco de dados (Supabase / Postgres)
-- Rode uma vez no SQL Editor do Supabase. Cria só objetos com prefixo fila_.
-- PIN inicial do atendente/gestor: 1234 (troque na tela do gestor).

create extension if not exists pgcrypto;

create table public.fila_config (
  id int primary key default 1 check (id = 1),
  pin_hash text not null,
  tolerancia_seg int not null default 120,
  recuo_posicoes int not null default 3,
  max_ausencias int not null default 2,
  aviso_quando_faltar int not null default 3
);
insert into public.fila_config (pin_hash) values (extensions.crypt('1234', extensions.gen_salt('bf')));

create table public.fila_senhas (
  id bigserial primary key,
  dia date not null default (now() at time zone 'America/Sao_Paulo')::date,
  numero int not null,
  tipo text not null check (tipo in ('normal','preferencial')),
  origem text not null check (origem in ('qr','papel')),
  status text not null default 'aguardando' check (status in ('aguardando','chamada','atendida','ausente','cancelada')),
  ordem double precision not null default extract(epoch from now()),
  ausencias int not null default 0,
  token uuid not null default gen_random_uuid() unique,
  criado_em timestamptz not null default now(),
  chamado_em timestamptz,
  primeira_chamada_em timestamptz,
  finalizado_em timestamptz
);
create index fila_senhas_dia_idx on public.fila_senhas (dia, status, tipo, ordem);

create table public.fila_ofertas (
  id bigserial primary key,
  titulo text not null,
  detalhe text,
  preco text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

alter table public.fila_config enable row level security;
alter table public.fila_senhas enable row level security;
alter table public.fila_ofertas enable row level security;
-- sem policies: todo acesso passa pelas funções abaixo

create or replace function public.fila_hoje() returns date language sql stable set search_path = public
as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create or replace function public.fila_codigo(t text, n int) returns text language sql immutable set search_path = public
as $$ select (case when t = 'preferencial' then 'P' else 'N' end) || lpad(n::text, 3, '0') $$;

create or replace function public.fila_checa_pin(p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from fila_config where pin_hash = crypt(coalesce(p_pin,''), pin_hash)) then
    perform pg_sleep(0.5);
    raise exception 'PIN inválido' using errcode = '28000';
  end if;
end $$;

create or replace function public.fila_cria(p_tipo text, p_origem text) returns fila_senhas
language plpgsql security definer set search_path = public as $$
declare r fila_senhas; n int;
begin
  if p_tipo not in ('normal','preferencial') then raise exception 'tipo inválido'; end if;
  perform pg_advisory_xact_lock(hashtext('fila_num'));
  select coalesce(max(numero),0)+1 into n from fila_senhas where dia = fila_hoje() and tipo = p_tipo;
  insert into fila_senhas (numero, tipo, origem) values (n, p_tipo, p_origem) returning * into r;
  return r;
end $$;

-- quantas senhas serão chamadas antes desta (preferencial tem prioridade)
create or replace function public.fila_a_frente(s fila_senhas) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from fila_senhas o
  where o.dia = s.dia and o.status = 'aguardando' and o.id <> s.id
    and (
      (s.tipo = 'normal' and (o.tipo = 'preferencial' or o.ordem < s.ordem))
      or (s.tipo = 'preferencial' and o.tipo = 'preferencial' and o.ordem < s.ordem)
    )
$$;

-- intervalo médio entre as últimas chamadas de hoje (segundos); padrão 3 min
create or replace function public.fila_ritmo() returns int
language sql stable security definer set search_path = public as $$
  with c as (
    select primeira_chamada_em t from fila_senhas
    where dia = fila_hoje() and primeira_chamada_em is not null
    order by primeira_chamada_em desc limit 11
  ), d as (select extract(epoch from (max(t)-min(t))) / nullif(count(*)-1,0) v from c)
  select case when v is null then 180 else greatest(30, least(900, round(v)))::int end from d
$$;

create or replace function public.fila_publica(s fila_senhas) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'codigo', fila_codigo(s.tipo, s.numero), 'tipo', s.tipo, 'origem', s.origem,
    'status', s.status, 'ausencias', s.ausencias, 'criado_em', s.criado_em, 'chamado_em', s.chamado_em)
$$;

-- ===== CLIENTE (público) =====
create or replace function public.fila_entrar(p_tipo text default 'normal') returns jsonb
language plpgsql security definer set search_path = public as $$
declare r fila_senhas;
begin
  r := fila_cria(p_tipo, 'qr');
  return fila_publica(r) || jsonb_build_object('token', r.token);
end $$;

create or replace function public.fila_minha(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s fila_senhas; af int; cfg fila_config;
begin
  select * into s from fila_senhas where token = p_token;
  if not found then return null; end if;
  select * into cfg from fila_config;
  af := case when s.status = 'aguardando' then fila_a_frente(s) else null end;
  return fila_publica(s) || jsonb_build_object(
    'a_frente', af,
    'espera_estimada_seg', case when af is null then null else (af + 1) * fila_ritmo() end,
    'aviso_quando_faltar', cfg.aviso_quando_faltar,
    'tolerancia_seg', cfg.tolerancia_seg,
    'max_ausencias', cfg.max_ausencias,
    'agora', now());
end $$;

create or replace function public.fila_cancelar(p_token uuid) returns void
language sql security definer set search_path = public as $$
  update fila_senhas set status = 'cancelada', finalizado_em = now()
  where token = p_token and status in ('aguardando','chamada')
$$;

create or replace function public.fila_estado() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'agora', now(),
    'chamadas', coalesce((select jsonb_agg(fila_publica(s) order by s.chamado_em desc)
        from (select * from fila_senhas where dia = fila_hoje() and chamado_em is not null
              and status in ('chamada','atendida') order by chamado_em desc limit 6) s), '[]'::jsonb),
    'aguardando_normal', (select count(*) from fila_senhas where dia = fila_hoje() and status='aguardando' and tipo='normal'),
    'aguardando_pref', (select count(*) from fila_senhas where dia = fila_hoje() and status='aguardando' and tipo='preferencial'),
    'ritmo_seg', fila_ritmo(),
    'tolerancia_seg', (select tolerancia_seg from fila_config),
    'ofertas', coalesce((select jsonb_agg(jsonb_build_object('id',id,'titulo',titulo,'detalhe',detalhe,'preco',preco) order by id)
        from fila_ofertas where ativo), '[]'::jsonb))
$$;

-- ===== ATENDENTE / GESTOR (exigem PIN) =====
create or replace function public.fila_login(p_pin text) returns boolean
language plpgsql security definer set search_path = public as $$
begin perform fila_checa_pin(p_pin); return true; end $$;

create or replace function public.fila_emitir_papel(p_pin text, p_tipo text default 'normal') returns jsonb
language plpgsql security definer set search_path = public as $$
declare r fila_senhas;
begin
  perform fila_checa_pin(p_pin);
  r := fila_cria(p_tipo, 'papel');
  return fila_publica(r) || jsonb_build_object('token', r.token);
end $$;

create or replace function public.fila_painel_atendente(p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform fila_checa_pin(p_pin);
  return jsonb_build_object(
    'agora', now(),
    'em_chamada', coalesce((select jsonb_agg(fila_publica(s) order by s.chamado_em)
        from fila_senhas s where dia = fila_hoje() and status = 'chamada'), '[]'::jsonb),
    'proximas', coalesce((select jsonb_agg(fila_publica(s) order by (s.tipo='normal'), s.ordem)
        from (select * from fila_senhas where dia = fila_hoje() and status='aguardando'
              order by (tipo='normal'), ordem limit 12) s), '[]'::jsonb),
    'aguardando_total', (select count(*) from fila_senhas where dia = fila_hoje() and status='aguardando'),
    'atendidas_hoje', (select count(*) from fila_senhas where dia = fila_hoje() and status='atendida'),
    'config', (select jsonb_build_object('tolerancia_seg',tolerancia_seg,'recuo_posicoes',recuo_posicoes,
        'max_ausencias',max_ausencias,'aviso_quando_faltar',aviso_quando_faltar) from fila_config));
end $$;

create or replace function public.fila_chamar_proxima(p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s fila_senhas;
begin
  perform fila_checa_pin(p_pin);
  perform pg_advisory_xact_lock(hashtext('fila_chamar'));
  select * into s from fila_senhas where dia = fila_hoje() and status='aguardando'
    order by (tipo='normal'), ordem limit 1 for update;
  if not found then return null; end if;
  update fila_senhas set status='chamada', chamado_em=now(),
    primeira_chamada_em = coalesce(primeira_chamada_em, now())
    where id = s.id returning * into s;
  return fila_publica(s);
end $$;

create or replace function public.fila_rechamar(p_pin text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fila_checa_pin(p_pin);
  update fila_senhas set chamado_em = now() where id = p_id and status = 'chamada';
end $$;

create or replace function public.fila_atendida(p_pin text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fila_checa_pin(p_pin);
  update fila_senhas set status='atendida', finalizado_em=now() where id = p_id and status = 'chamada';
end $$;

-- não compareceu: volta N posições; depois de max_ausencias, sai da fila
create or replace function public.fila_ausente(p_pin text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s fila_senhas; cfg fila_config; o1 double precision; o2 double precision;
begin
  perform fila_checa_pin(p_pin);
  select * into cfg from fila_config;
  select * into s from fila_senhas where id = p_id and status = 'chamada' for update;
  if not found then return null; end if;
  if s.ausencias + 1 >= cfg.max_ausencias then
    update fila_senhas set status='ausente', ausencias = ausencias+1, finalizado_em=now() where id = s.id returning * into s;
    return fila_publica(s);
  end if;
  select ordem into o1 from fila_senhas where dia = s.dia and status='aguardando' and tipo = s.tipo
    order by ordem offset cfg.recuo_posicoes - 1 limit 1;
  select ordem into o2 from fila_senhas where dia = s.dia and status='aguardando' and tipo = s.tipo
    order by ordem offset cfg.recuo_posicoes limit 1;
  if o1 is null then
    select max(ordem) into o1 from fila_senhas where dia = s.dia and status='aguardando' and tipo = s.tipo;
    o1 := coalesce(o1, s.ordem); o2 := null;
  end if;
  update fila_senhas set status='aguardando', ausencias = ausencias+1, chamado_em = null,
    ordem = case when o2 is null then o1 + 1 else (o1+o2)/2 end
    where id = s.id returning * into s;
  return fila_publica(s);
end $$;

create or replace function public.fila_metricas(p_pin text, p_dias int default 30) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform fila_checa_pin(p_pin);
  return jsonb_build_object(
    'por_dia', coalesce((select jsonb_agg(d order by d.dia desc) from (
      select dia,
        count(*) total,
        count(*) filter (where origem='qr') via_qr,
        count(*) filter (where origem='papel') via_papel,
        count(*) filter (where tipo='preferencial') preferenciais,
        count(*) filter (where status='atendida') atendidas,
        count(*) filter (where status='ausente') ausentes,
        count(*) filter (where status='cancelada') canceladas,
        round(avg(extract(epoch from primeira_chamada_em - criado_em)) filter (where primeira_chamada_em is not null))::int espera_media_seg,
        round(percentile_cont(0.9) within group (order by extract(epoch from primeira_chamada_em - criado_em)) filter (where primeira_chamada_em is not null))::int espera_p90_seg,
        round(avg(extract(epoch from finalizado_em - chamado_em)) filter (where status='atendida'))::int atendimento_medio_seg
      from fila_senhas where dia > fila_hoje() - p_dias group by dia) d), '[]'::jsonb),
    'por_hora_hoje', coalesce((select jsonb_agg(h order by h.hora) from (
      select extract(hour from criado_em at time zone 'America/Sao_Paulo')::int hora, count(*) senhas,
        round(avg(extract(epoch from primeira_chamada_em - criado_em)) filter (where primeira_chamada_em is not null))::int espera_media_seg
      from fila_senhas where dia = fila_hoje() group by 1) h), '[]'::jsonb));
end $$;

create or replace function public.fila_salvar_oferta(p_pin text, p_id bigint, p_titulo text, p_detalhe text, p_preco text, p_ativo boolean) returns bigint
language plpgsql security definer set search_path = public as $$
declare r bigint;
begin
  perform fila_checa_pin(p_pin);
  if p_id is null then
    insert into fila_ofertas (titulo, detalhe, preco, ativo) values (left(p_titulo,80), left(p_detalhe,140), left(p_preco,30), coalesce(p_ativo,true)) returning id into r;
  else
    update fila_ofertas set titulo=left(p_titulo,80), detalhe=left(p_detalhe,140), preco=left(p_preco,30), ativo=coalesce(p_ativo,true) where id = p_id returning id into r;
  end if;
  return r;
end $$;

create or replace function public.fila_remover_oferta(p_pin text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin perform fila_checa_pin(p_pin); delete from fila_ofertas where id = p_id; end $$;

create or replace function public.fila_trocar_pin(p_pin text, p_novo text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform fila_checa_pin(p_pin);
  if length(coalesce(p_novo,'')) < 4 then raise exception 'PIN precisa de pelo menos 4 dígitos'; end if;
  update fila_config set pin_hash = crypt(p_novo, gen_salt('bf'));
end $$;

create or replace function public.fila_salvar_config(p_pin text, p_tolerancia int, p_recuo int, p_max_aus int, p_aviso int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fila_checa_pin(p_pin);
  update fila_config set tolerancia_seg = greatest(30, least(600, p_tolerancia)),
    recuo_posicoes = greatest(1, least(10, p_recuo)), max_ausencias = greatest(1, least(5, p_max_aus)),
    aviso_quando_faltar = greatest(1, least(10, p_aviso));
end $$;

-- permissões: o navegador (anon) só chama as funções públicas; tabelas fechadas
revoke all on function public.fila_cria(text,text), public.fila_checa_pin(text), public.fila_a_frente(fila_senhas), public.fila_publica(fila_senhas), public.fila_ritmo() from public, anon, authenticated;
revoke all on public.fila_config, public.fila_senhas, public.fila_ofertas from anon, authenticated;

insert into public.fila_ofertas (titulo, detalhe, preco) values
 ('Exemplo: Tomate italiano', 'Barraca da feirinha, perto da entrada', 'R$ 5,99/kg'),
 ('Exemplo: Banana prata', 'Leve 2 dúzias e pague menos', 'R$ 4,49/dz');
