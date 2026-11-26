package com.vinhnq.api.coderun.application;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Every 30 s on one replica: fail jobs whose runner vanished or that nobody claimed; purge old jobs. */
@Component
class CodeRunHousekeeping {

	private final CodeRunService runs;

	CodeRunHousekeeping(CodeRunService runs) {
		this.runs = runs;
	}

	@Scheduled(fixedDelayString = "PT30S", initialDelayString = "PT20S")
	@SchedulerLock(name = "code-run-housekeeping", lockAtMostFor = "PT2M")
	public void run() {
		runs.housekeeping();
	}

}
