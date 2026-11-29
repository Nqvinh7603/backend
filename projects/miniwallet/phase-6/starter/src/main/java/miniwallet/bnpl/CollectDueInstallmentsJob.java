package miniwallet.bnpl;

import java.time.Clock;
import java.time.LocalDate;
import org.quartz.JobExecutionContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.quartz.QuartzJobBean;

/** "Hôm nay" theo giờ Việt Nam (clock có zone Asia/Ho_Chi_Minh): job 00:05 VN là 17:05 UTC hôm trước. */
// TODO: hai lượt của job này không được chạy chồng nhau trên một scheduler.
public class CollectDueInstallmentsJob extends QuartzJobBean {

	private static final Logger log = LoggerFactory.getLogger(CollectDueInstallmentsJob.class);

	private final CollectionService collection;
	private final Clock clock;

	public CollectDueInstallmentsJob(CollectionService collection, Clock clock) {
		this.collection = collection;
		this.clock = clock;
	}

	@Override
	protected void executeInternal(JobExecutionContext context) {
		CollectionService.Report report = collection.collectDue(LocalDate.now(clock));
		log.info("collected installments: paid={}, unpaid={}", report.paid(), report.unpaid());
	}
}
