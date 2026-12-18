package com.paymentsplatform.server;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@SpringBootTest(properties = "jwt.secret=test-only-signing-key-for-context-loads")
@Import(TestcontainersConfig.class)
class PaymentsServerApplicationTests {

	@Test
	void contextLoads() {
	}

}
