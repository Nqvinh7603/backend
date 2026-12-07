package org.springframework.kafka.annotation;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Compile-only stub of Spring Kafka's annotation (the API itself does not depend on Spring Kafka). */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface KafkaListener {

    String[] topics() default {};

    String groupId() default "";

    String concurrency() default "";
}
