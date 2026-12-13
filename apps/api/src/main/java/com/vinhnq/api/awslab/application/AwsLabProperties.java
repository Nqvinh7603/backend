package com.vinhnq.api.awslab.application;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Limits of AWS labs, on top of the code runner's per-user limits (one run in flight, per minute, per day).
 *
 * @param perDay AWS lab runs per member per rolling 24 h (AWS_LABS_PER_DAY): each one holds an emulator for up to 4 min
 * @param cliTimeout wall-clock limit of the learner's AWS CLI script in the sandbox
 * @param terraformTimeout wall-clock limit of terraform init + plan + apply
 */
@ConfigurationProperties("app.aws-labs")
public record AwsLabProperties(Integer perDay, Duration cliTimeout, Duration terraformTimeout) {

	public AwsLabProperties {
		perDay = perDay == null || perDay < 1 ? 40 : perDay;
		cliTimeout = cliTimeout == null ? Duration.ofSeconds(120) : cliTimeout;
		terraformTimeout = terraformTimeout == null ? Duration.ofSeconds(240) : terraformTimeout;
	}

}
