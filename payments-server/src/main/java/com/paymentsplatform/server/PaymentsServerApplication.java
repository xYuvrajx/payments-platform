package com.paymentsplatform.server;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class PaymentsServerApplication {

	public static void main(String[] args) {
		SpringApplication.run(PaymentsServerApplication.class, args);
	}

}
