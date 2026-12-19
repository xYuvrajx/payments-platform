package com.paymentsplatform.server.payment;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ExpiryJob {

    private final PaymentRequestRepository payments;

    public ExpiryJob(PaymentRequestRepository payments) {
        this.payments = payments;
    }

    @Scheduled(fixedDelay = 10_000)
    void expireOverdue() {
        payments.expireOverdue();
    }
}
