package miniwallet.wallet;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Mọi "bây giờ" đi qua một Clock bean: test thay bằng Clock.fixed, không sleep. */
@Configuration(proxyBeanMethods = false)
class ClockConfig {

	@Bean
	Clock clock(@Value("${miniwallet.zone}") ZoneId zone) {
		return Clock.system(zone);
	}
}
