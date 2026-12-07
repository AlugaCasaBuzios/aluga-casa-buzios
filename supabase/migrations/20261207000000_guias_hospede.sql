-- Editor do guia do hóspede (/admin/guias-hospede): guarda em banco o
-- conteúdo que hoje vive em public/hospedar/dados/<codigo>.json, para
-- poder ser editado pelo navegador (inclusive no celular) sem precisar
-- de GitHub. Migration só aditiva: nenhuma tabela existente é alterada.
--
-- Acesso: nenhuma policy de RLS é criada de propósito. Leitura pública
-- do guia passa só pela rota de servidor /api/hospedar/[codigo], que
-- usa a chave service-role; o editor em /admin/guias-hospede também
-- lê e grava só pelo servidor, depois de confirmar que o usuário é
-- admin (management_users.role = 'admin'). Com RLS ligado e sem
-- nenhuma policy, nada passa pelo cliente anon ou authenticated.

create table if not exists public.guias_hospede (
  codigo text primary key check (codigo ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  dados jsonb not null,
  foto_url text,
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users(id) on delete set null
);

create table if not exists public.guias_hospede_versoes (
  id uuid primary key default gen_random_uuid(),
  codigo text not null references public.guias_hospede(codigo) on delete cascade,
  dados jsonb not null,
  foto_url text,
  criado_em timestamptz not null default now(),
  criado_por uuid references auth.users(id) on delete set null
);

create index if not exists guias_hospede_versoes_codigo_idx
  on public.guias_hospede_versoes (codigo, criado_em desc);

alter table public.guias_hospede enable row level security;
alter table public.guias_hospede_versoes enable row level security;
