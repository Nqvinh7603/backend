-- V104 (owner decision 31/12/2026): every paid Max plan opens every paid course while it runs, the one-month plan
-- included (since V90 only the 3 and 12 month plans did), so Max is the plan for hands-on courses. The courses also get
-- the names of one series ("… thực chiến: …"); the old ones differed between the site, the price list and this table.
-- Blue-green safe: data only. Both images read included_plans and the names from these rows.
update course set included_plans = '{MAX_1M,MAX_3M,MAX_12M}',
                  title = 'Spring Boot thực chiến: xây ví điện tử và deploy lên AWS'
where slug = 'ewallet';

update course set title = 'Git và GitHub thực chiến khi làm việc cùng AI agent' where slug = 'git';

update course set title = 'Code review thực chiến: duyệt pull request do AI viết' where slug = 'review';

update pro_plan
set name_vi = 'Khoá học Spring Boot thực chiến: ví điện tử',
    name_en = 'Hands-on Spring Boot course: e-wallet (in Vietnamese)',
    updated_at = now()
where code = 'COURSE_EWALLET';
