package com.vinhnq.api.settings.persistence;

import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface AppSettingJpaRepository extends Repository<AppSettingEntity, String> {

	Optional<AppSettingEntity> findByKey(String key);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into app_setting (key, value) values (:key, :value)
			on conflict (key) do update set value = excluded.value
			""")
	int put(String key, String value);

}
