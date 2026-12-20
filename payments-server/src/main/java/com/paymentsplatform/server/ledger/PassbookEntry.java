package com.paymentsplatform.server.ledger;

import java.time.Instant;

public record PassbookEntry(
        Long id,
        Long transactionId,
        TransactionType type,
        long amountPaise,
        long balanceAfter,
        String counterpartyUpiId,
        String counterpartyName,
        String orderRef,
        Instant createdAt
) {
}
