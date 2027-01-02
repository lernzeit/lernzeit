select cron.schedule('agenten-wecken', '*/2 * * * *', $cron$select public.agenten_wecken()$cron$);
