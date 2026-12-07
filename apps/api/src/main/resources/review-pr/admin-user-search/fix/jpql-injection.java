private static final Map<String, String> SORTABLE = Map.of(
        "createdAt", "u.createdAt", "email", "u.email", "fullName", "u.fullName");

public List<User> search(String keyword, String sortBy) {
    String orderBy = SORTABLE.get(sortBy);
    if (orderBy == null) {
        throw new IllegalArgumentException("Cannot sort by " + sortBy);  // @ControllerAdvice maps it to 400
    }
    String pattern = "%" + keyword.trim().toLowerCase(Locale.ROOT) + "%";
    return entityManager.createQuery(
                    "select u from User u"
                    + " where lower(u.email) like :pattern or lower(u.fullName) like :pattern"
                    + " order by " + orderBy, User.class)  // only whitelisted identifiers are concatenated
            .setParameter("pattern", pattern)
            .setMaxResults(50)
            .getResultList();
}
