package com.paymentsplatform.server.ledger;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.List;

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

    // spreads demo history over a week; nothing else changes a posted entry
    public void backdateLatest(Long accountId, String age) {
        jdbc.sql("""
                        WITH latest AS (
                            SELECT transaction_id FROM ledger_entries WHERE account_id = :account ORDER BY id DESC LIMIT 1
                        ), entries AS (
                            UPDATE ledger_entries SET created_at = now() - CAST(:age AS interval) WHERE transaction_id = (SELECT transaction_id FROM latest)
                        )
                        UPDATE transactions SET created_at = now() - CAST(:age AS interval) WHERE id = (SELECT transaction_id FROM latest)
                        """)
                .param("account", accountId)
                .param("age", age)
                .update();
    }

    public List<PassbookEntry> findPassbook(Long accountId, int limit) {
        return jdbc.sql("""
                        SELECT e.id, e.transaction_id, t.type, e.amount_paise, e.balance_after, e.created_at,
                               other.upi_id AS counterparty_upi_id, COALESCE(m.name, u.name) AS counterparty_name, pr.order_ref
                          FROM ledger_entries e
                          JOIN transactions t ON t.id = e.transaction_id
                          LEFT JOIN LATERAL (SELECT a.upi_id, a.user_id, a.merchant_id
                                               FROM ledger_entries o
                                               JOIN accounts a ON a.id = o.account_id
                                              WHERE o.transaction_id = e.transaction_id
                                                AND o.account_id <> e.account_id
                                                AND a.system_type IS NULL
                                              LIMIT 1) other ON true
                          LEFT JOIN merchants m ON m.id = other.merchant_id
                          LEFT JOIN users u ON u.id = other.user_id
                          -- refunds use the original payment's order_ref
                          LEFT JOIN payment_requests pr ON pr.transaction_id = COALESCE(t.original_transaction_id, t.id)
                         WHERE e.account_id = ?
                         ORDER BY e.id DESC
                         LIMIT ?
                        """)
                .params(accountId, limit)
                .query(PassbookEntry.class)
                .list();
    }
}
