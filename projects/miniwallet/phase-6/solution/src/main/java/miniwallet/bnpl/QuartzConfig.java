package miniwallet.bnpl;

import java.util.TimeZone;
import org.quartz.CronScheduleBuilder;
import org.quartz.JobBuilder;
import org.quartz.JobDetail;
import org.quartz.Trigger;
import org.quartz.TriggerBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class QuartzConfig {

	static final String NAME = "collectDueInstallments";

	@Bean
	JobDetail collectDueInstallmentsJob() {
		return JobBuilder.newJob(CollectDueInstallmentsJob.class).withIdentity(NAME).storeDurably().build();
	}

	/** Cron phải mang timezone: thiếu nó thì Quartz dùng timezone của JVM (container thường là UTC). Lỡ giờ thì chạy bù một lần. */
	@Bean
	Trigger collectDueInstallmentsTrigger(JobDetail collectDueInstallmentsJob, @Value("${miniwallet.collection.cron}") String cron, @Value("${miniwallet.zone}") String zone) {
		return TriggerBuilder.newTrigger()
			.forJob(collectDueInstallmentsJob)
			.withIdentity(NAME)
			.withSchedule(CronScheduleBuilder.cronSchedule(cron).inTimeZone(TimeZone.getTimeZone(zone)).withMisfireHandlingInstructionFireAndProceed())
			.build();
	}
}
