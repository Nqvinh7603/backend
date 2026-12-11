-- V58: the "Docker & DevOps" notebook is now just "DevOps" (owner, 11/12/2026): it also covers Linux, Kubernetes, AWS
-- and Terraform. Only the display names change; plan code NB_DOCKER_DEVOPS and notebook id docker-devops stay, so
-- orders, entitlements, URLs and an older image (rollback) keep working.

update pro_plan
set name_vi = 'Sổ tay DevOps',
    name_en = 'DevOps notebook'
where code = 'NB_DOCKER_DEVOPS';
