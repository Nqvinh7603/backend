package com.vinhnq.api.credentials.persistence;

import java.time.Instant;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface LoginAttemptJpaRepository extends Repository<LoginAttemptEntity, Long> {

	@Modifying
	@Query(nativeQuery = true,
			value = "insert into login_attempt (email, ip, success, at) values (:email, :ip, :success, now())")
	int insert(String email, String ip, boolean success);

	@Query(nativeQuery = true,
			value = "select count(*) from login_attempt where email = :email and not success and at > :since")
	long countFailuresByEmail(String email, Instant since);

	@Query(nativeQuery = true,
			value = "select count(*) from login_attempt where ip = :ip and not success and at > :since")
	long countFailuresByIp(String ip, Instant since);

	@Query(nativeQuery = true, value = """
			select count(*) from login_attempt where email = :email and ip = :ip and not success and at > :since
			""")
	long countFailuresByEmailAndIp(String email, String ip, Instant since);

	@Modifying
	@Query(nativeQuery = true, value = "delete from login_attempt where at < :before")
	int deleteBefore(Instant before);

}
