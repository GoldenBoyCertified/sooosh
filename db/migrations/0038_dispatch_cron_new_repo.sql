-- Sooosh · el usuario de GitHub cambió (juanbuitrago1994-debug → GoldenBoyCertified, 10-dic-2026): el reloj de la sincronización llama a la API de GitHub con la
-- dirección del repositorio, así que se actualiza a la nueva (GitHub redirige las rutas viejas solo un tiempo, y una petición POST redirigida no es fiable).
-- Solo cambia la URL: el horario del trabajo programado, el token en Vault y los permisos siguen igual.
create or replace function public.trigger_sync_workflow() returns bigint
language plpgsql security definer set search_path = public, extensions, vault as $$
declare
  tok text;
  req bigint;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'github_dispatch_token' limit 1;
  if tok is null then
    raise notice 'trigger_sync_workflow: falta el secreto github_dispatch_token en Vault';
    return null;
  end if;
  select net.http_post(
    url := 'https://api.github.com/repos/GoldenBoyCertified/sooosh/actions/workflows/sync.yml/dispatches',
    headers := jsonb_build_object('Authorization', 'Bearer ' || tok, 'Accept', 'application/vnd.github+json', 'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'SoooshCron/0.1'),
    body := jsonb_build_object('ref', 'main')
  ) into req;
  return req;
end $$;
revoke all on function public.trigger_sync_workflow() from public, anon, authenticated;
