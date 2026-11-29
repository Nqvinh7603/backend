package miniwallet.bnpl;

import org.springframework.context.annotation.Configuration;

/**
 * TODO(lab lap-lich-job-phan-tan-quartz-cluster): JobDetail và CronTrigger cùng tên "collectDueInstallments" chạy
 * CollectDueInstallmentsJob lúc 00:05 mỗi ngày theo giờ Việt Nam (miniwallet.collection.cron, miniwallet.zone).
 */
@Configuration(proxyBeanMethods = false)
class QuartzConfig {
}
