package com.example.admin.user;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Repository;

@Repository
public class UserSearchRepository {

    @PersistenceContext
    private EntityManager entityManager;

    public List<User> search(String keyword, String sortBy) {
        String term = keyword.trim().toLowerCase(Locale.ROOT);
        String jpql = "select u from User u"
                + " where lower(u.email) like '%" + term + "%'" //#jpql-injection,unbounded-search
                + " or lower(u.fullName) like '%" + term + "%'" //#jpql-injection,unbounded-search
                + " order by u." + sortBy; //#jpql-injection

        return entityManager.createQuery(jpql, User.class)
                .getResultList(); //#unbounded-search
    }
}
