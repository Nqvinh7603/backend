-- V107 (owner decision 31/12/2026): two course names set in V106, changed again.
update course set title = 'Git và GitHub thực chiến' where slug = 'git';
update course set title = 'Spring Boot thực chiến' where slug = 'enterprise';

update pro_plan
set name_vi = 'Khoá học Spring Boot thực chiến',
    name_en = 'Course: Spring Boot in practice (in Vietnamese)',
    updated_at = now()
where code = 'COURSE_COMPANY';
