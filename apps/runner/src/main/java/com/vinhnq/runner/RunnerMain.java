package com.vinhnq.runner;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.postgresql.PGConnection;

/**
 * Runner process: one thread per sandbox slot. A slot claims a job only when its sandbox is freshly booted, so
 * capacity is exactly the number of sandbox containers and the queue (Postgres) is shared by every runner host.
 * The runner itself never executes submitted code; it moves files between Postgres and the sandbox slots.
 */
public final class RunnerMain {

	static final String VERSION = "1";

	private final RunnerConfig config;

	private final AtomicBoolean running = new AtomicBoolean(true);

	private final AtomicInteger busy = new AtomicInteger();

	private final Object wakeup = new Object();

	public RunnerMain(RunnerConfig config) {
		this.config = config;
	}

	public static void main(String[] args) throws Exception {
		RunnerMain runner = new RunnerMain(RunnerConfig.fromEnv(System.getenv()));
		runner.start();
	}

	void start() throws InterruptedException {
		Log.info("runner " + config.runnerId() + " slots=" + config.slots());
		List<Thread> threads = new ArrayList<>();
		for (int i = 0; i < config.slots().size(); i++) {
			Slot slot = new Slot(config.slots().get(i));
			threads.add(Thread.ofPlatform().name("slot-" + (i + 1)).start(() -> slotLoop(slot)));
		}
		Thread listener = Thread.ofPlatform().name("listen").daemon().start(this::listen);
		Thread heartbeat = Thread.ofPlatform().name("heartbeat").daemon().start(this::heartbeat);
		Runtime.getRuntime().addShutdownHook(new Thread(() -> {
			Log.info("stopping: finishing jobs in flight");
			running.set(false);
			synchronized (wakeup) {
				wakeup.notifyAll();
			}
			for (Thread thread : threads) {
				try {
					thread.join(Duration.ofSeconds(25));
				}
				catch (InterruptedException ignored) {
				}
			}
			try (JobQueue queue = new JobQueue(config)) {
				queue.deregister();
			}
			catch (SQLException ignored) {
			}
		}));
		for (Thread thread : threads) {
			thread.join();
		}
		listener.interrupt();
		heartbeat.interrupt();
	}

	void slotLoop(Slot slot) {
		try (JobQueue queue = new JobQueue(config)) {
			long waitingSince = System.nanoTime();
			while (running.get()) {
				String boot = slot.freshBoot();
				if (boot == null) {
					if (Duration.ofNanos(System.nanoTime() - waitingSince).toSeconds() >= 60) {
						Log.warn("slot " + slot.dir() + ": no fresh sandbox for 60 s");
						waitingSince = System.nanoTime();
					}
					sleep(Duration.ofMillis(100));
					continue;
				}
				waitingSince = System.nanoTime();
				Optional<Job> claimed;
				try {
					claimed = queue.claim();
				}
				catch (SQLException e) {
					Log.warn("claim failed: " + e.getMessage());
					sleep(Duration.ofSeconds(2));
					continue;
				}
				if (claimed.isEmpty()) {
					synchronized (wakeup) {
						if (running.get()) {
							wakeup.wait(config.poll().toMillis());
						}
					}
					continue;
				}
				Job job = claimed.get();
				busy.incrementAndGet();
				long start = System.nanoTime();
				try {
					RawResult result = slot.run(job, boot, config.compileTimeout());
					boolean saved = queue.complete(job.id(), result.toJson());
					Log.info("job " + job.id() + " done in " + Duration.ofNanos(System.nanoTime() - start).toMillis()
							+ " ms on " + slot.dir() + (saved ? "" : " (lease lost, result dropped)"));
				}
				catch (Slot.SandboxException e) {
					Log.warn("job " + job.id() + " failed: " + e.getMessage());
					retry(() -> queue.fail(job.id(), e.getMessage()));
				}
				catch (SQLException e) {
					Log.warn("job " + job.id() + " could not be saved: " + e.getMessage());
					retry(() -> queue.fail(job.id(), "runner could not save the result"));
				}
				finally {
					busy.decrementAndGet();
				}
			}
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

	interface SqlAction {

		boolean run() throws SQLException;

	}

	private void retry(SqlAction action) {
		for (int attempt = 0; attempt < 3; attempt++) {
			try {
				action.run();
				return;
			}
			catch (SQLException e) {
				sleep(Duration.ofSeconds(1));
			}
		}
	}

	/** LISTEN code_job: the API notifies on every insert, so an idle slot reacts in milliseconds, not a poll. */
	void listen() {
		while (running.get()) {
			try (JobQueue queue = new JobQueue(config)) {
				Connection connection = queue.connection();
				try (Statement statement = connection.createStatement()) {
					statement.execute("listen code_job");
				}
				PGConnection pg = connection.unwrap(PGConnection.class);
				while (running.get()) {
					var notifications = pg.getNotifications(5000);
					if (notifications != null && notifications.length > 0) {
						synchronized (wakeup) {
							wakeup.notifyAll();
						}
					}
				}
			}
			catch (SQLException e) {
				Log.warn("listen: " + e.getMessage());
				sleep(Duration.ofSeconds(5));
			}
		}
	}

	void heartbeat() {
		try (JobQueue queue = new JobQueue(config)) {
			while (running.get()) {
				try {
					queue.heartbeat(config.slots().size(), busy.get(), VERSION);
				}
				catch (SQLException e) {
					Log.warn("heartbeat: " + e.getMessage());
				}
				sleep(config.heartbeat());
			}
		}
	}

	private static void sleep(Duration duration) {
		try {
			Thread.sleep(duration);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

}
