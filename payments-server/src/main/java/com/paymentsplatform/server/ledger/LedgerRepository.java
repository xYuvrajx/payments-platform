package com.paymentsplatform.server.ledger;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class LedgerRepository {

    private final JdbcClient jdbc;

    public LedgerRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Long createTransaction(TransactionType type, Long originalTransactionId) {
        return jdbc.sql("INSERT INTO transactions (type, original_transaction_id) VALUES (?, ?) RETURNING id")
                .params(type.name(), originalTransactionId)
                .query(Long.class)
                .single();
    }

    public void addEntry(Long transactionId, Long accountId, long amountPaise, Long balanceAfter) {
        jdbc.sql("INSERT INTO ledger_entries (transaction_id, account_id, amount_paise, balance_after) VALUES (?, ?, ?, ?)")
                .params(transactionId, accountId, amountPaise, balanceAfter)
                .update();
    }
}
