package com.paymentsplatform.server.payment;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ExpiryJob {

    private final PaymentService paymentService;

    public ExpiryJob(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @Scheduled(fixedDelay = 10_000)
    void expireOverdue() {
        paymentService.expireOverdue();
    }
}
