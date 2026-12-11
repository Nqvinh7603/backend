-- Incident labs move into Bài tập as the tab "Sự cố production" (11/12/2026, like Review PR on 08/12): the list lives at
-- /project/?tab=incident-labs and /incident-labs/ redirects there; lab pages keep their URLs. The sidebar keeps one
-- entry (Bài tập), so the separate menu row goes away rather than being hidden, where /admin/access could turn it back on.
delete from menu_item where key = 'incident-labs';
