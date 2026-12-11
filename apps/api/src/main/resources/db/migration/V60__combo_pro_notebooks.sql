-- Combo "Pro 3 tháng + trọn bộ 6 sổ tay" (owner decision 11/12/2026): 179.000đ, against PRO_3M (109.000đ from 13/12)
-- + NB_ALL bought apart. One order; its confirmation grants 3 months of Pro (like PRO_3M) and every notebook (like
-- NB_ALL). Rules in ProCombo: one price for everyone (owned notebooks not deducted, not offered to members who own all
-- six or have lifetime Pro), never a voucher / promo / launch bonus.
--
-- A notebook plan (notebook = 'all') with months = 3; the new image tells it apart by its code. It goes on sale with
-- the new prices (13/12/2026 00:00 Vietnam time): unlike other notebook plans, the new image honours its
-- available_from. Expand-only: an older image sees one more notebook plan sorted after NB_ALL (its catalog and combo
-- price pick NB_ALL first, its Pro price list skips notebook plans), so it never lists the combo.

insert into pro_plan (code, name_vi, name_en, price_vnd, months, sort_order, notebook, available_from) values
    ('COMBO_3M_NB_ALL', 'Pro 3 tháng + trọn bộ 6 sổ tay', 'Pro 3 months + all 6 notebooks', 179000, 3, 27, 'all',
     timestamptz '2026-12-12 17:00:00+00')
on conflict (code) do nothing;
