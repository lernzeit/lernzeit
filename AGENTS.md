# Architecture rules
- ParentDashboard reuses one invitation section for the focused empty-family entry and the children tab, keeping invitation actions identical in both views.
- ParentDashboard waits for its initial family load before selecting the empty-family entry; deferral is account-scoped local UI state, not authentication state.
- Tables that carry rewards, limits or paid values are guarded by BEFORE triggers running as SECURITY INVOKER that check `current_user` (anon/authenticated are constrained, service role and definer functions are not), because installed app versions still write directly to the database. Probe: `scripts/sql/sicherheitsprobe.sql`.
