-- Both the workspace and the shared project link use the caller's session.
-- The existing project_editor policies also restrict every write to editors.
create policy planning_finance_access on public.text_fields
  as restrictive for all to authenticated
  using (
    key <> 'native-financial-planning'
    or public.user_has_project_module_access(project_id, 'financeiro', auth.uid())
  )
  with check (
    key <> 'native-financial-planning'
    or public.user_has_project_module_access(project_id, 'financeiro', auth.uid())
  );
