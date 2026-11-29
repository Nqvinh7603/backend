package miniwallet;

import java.time.Duration;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.kafka.KafkaContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

@TestConfiguration(proxyBeanMethods = false)
public class AcceptanceContainers {

	@Bean
	@ServiceConnection
	PostgreSQLContainer postgres() {
		return new PostgreSQLContainer(DockerImageName.parse("postgres:18-alpine"));
	}

	@Bean
	@ServiceConnection
	KafkaContainer kafka() {
		// Bản JVM thay cho kafka-native: native đôi khi khởi động quá 60 s mặc định trên máy CI. Cho tối đa 3 phút.
		return new KafkaContainer(DockerImageName.parse("apache/kafka:4.1.1")).withStartupTimeout(Duration.ofMinutes(3));
	}
}
