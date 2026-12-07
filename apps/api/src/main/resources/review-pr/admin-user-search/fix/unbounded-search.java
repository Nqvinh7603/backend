// `pattern` is the bound parameter from the injection fix ("%" + keyword + "%").
return entityManager.createQuery(jpql, User.class)
        .setParameter("pattern", pattern)
        .setMaxResults(50)
        .getResultList();

// For "contains" search on a large table (PostgreSQL):
// create extension if not exists pg_trgm;
// create index app_user_email_trgm on app_user using gin (lower(email) gin_trgm_ops);
