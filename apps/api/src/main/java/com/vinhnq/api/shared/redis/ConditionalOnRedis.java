package com.vinhnq.api.shared.redis;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;

/** The bean exists only when {@code app.redis.url} (REDIS_URL) is set; a blank value counts as unset. */
@Retention(RetentionPolicy.RUNTIME)
@Target({ ElementType.TYPE, ElementType.METHOD })
@Documented
@ConditionalOnExpression("!'${app.redis.url:}'.isBlank()")
public @interface ConditionalOnRedis {

}
