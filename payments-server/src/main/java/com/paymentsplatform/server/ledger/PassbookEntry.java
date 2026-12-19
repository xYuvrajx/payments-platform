package com.paymentsplatform.server.ledger;

import java.time.Instant;

// counterparty is null for an add-money, whose other side is the system's top-up account
public record PassbookEntry(
        Long id,
        Long transactionId,
        TransactionType type,
        long amountPaise,
        long balanceAfter,
        String counterpartyUpiId,
        String counterpartyName,
        Instant createdAt
) {
}
