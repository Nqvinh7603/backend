package com.example.orders;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;

@Configuration
@EnableAsync
public class AsyncConfig {

    /** Runs event side effects that must never slow down the request; grows with the load. */
    @Bean(name = "eventExecutor", destroyMethod = "shutdown")
    public ExecutorService eventExecutor() {
        return Executors.newCachedThreadPool(); //#unbounded-event-executor
    }
}
