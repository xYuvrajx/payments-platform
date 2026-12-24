package com.paymentsplatform.server;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.scheduling.config.ScheduledTaskHolder;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = "jwt.secret=test-only-signing-key-for-context-loads")
@Import(TestcontainersConfig.class)
class PaymentsServerApplicationTests {

	@Autowired ThreadPoolTaskScheduler scheduler;
	@Autowired ScheduledTaskHolder jobs;

	@Test
	void contextLoads() {
	}

	@Test
	void everyJobHasItsOwnThread() {
		assertThat(jobs.getScheduledTasks()).isNotEmpty();
		assertThat(scheduler.getScheduledThreadPoolExecutor().getCorePoolSize()).isGreaterThanOrEqualTo(jobs.getScheduledTasks().size());
	}

}
