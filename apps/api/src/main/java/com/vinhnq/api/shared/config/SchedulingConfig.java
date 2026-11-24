package com.vinhnq.api.shared.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Background jobs: mail outbox polling and housekeeping. */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
class SchedulingConfig {
}
