package com.paymentsplatform.server.payment;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class PaymentRequestRepository {

    private static final String SELECT = """
            SELECT pr.*, m.name AS merchant_name, ma.upi_id AS merchant_upi_id, a.upi_id AS customer_upi_id
              FROM payment_requests pr
              JOIN merchants m ON m.id = pr.merchant_id
              JOIN accounts ma ON ma.merchant_id = pr.merchant_id
              LEFT JOIN accounts a ON a.id = pr.customer_account_id
            """;

    private final JdbcClient jdbc;

    public PaymentRequestRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Long create(Long merchantId, Long customerAccountId, String orderRef, long amountPaise, int expiresInMinutes) {
        return jdbc.sql("""
                        INSERT INTO payment_requests (merchant_id, customer_account_id, order_ref, amount_paise, expires_at)
                        VALUES (?, ?, ?, ?, now() + make_interval(mins => ?))
                        RETURNING id
                        """)
                .params(merchantId, customerAccountId, orderRef, amountPaise, expiresInMinutes)
                .query(Long.class)
                .single();
    }

    public Optional<PaymentRequest> findById(Long id) {
        return jdbc.sql(SELECT + " WHERE pr.id = ?").param(id).query(PaymentRequest.class).optional();
    }

    public Optional<PaymentRequest> findByToken(String token) {
        return jdbc.sql(SELECT + " WHERE pr.token = ?").param(token).query(PaymentRequest.class).optional();
    }

    public List<PaymentRequest> findByMerchantId(Long merchantId) {
        return jdbc.sql(SELECT + " WHERE pr.merchant_id = ? ORDER BY pr.id DESC").param(merchantId).query(PaymentRequest.class).list();
    }

    // Soonest to expire first: those are the ones the customer has to act on
    public List<PaymentRequest> findPendingForCustomer(Long customerAccountId) {
        return jdbc.sql(SELECT + " WHERE pr.customer_account_id = ? AND pr.status = 'PENDING' AND pr.expires_at > now() ORDER BY pr.expires_at, pr.id")
                .param(customerAccountId)
                .query(PaymentRequest.class)
                .list();
    }

    // Approve, decline and expire all need status = 'PENDING', so only one of them can win.
    // A payment link has no customer yet: the one who approves it first becomes its customer
    public boolean claimForApproval(Long id, Long customerAccountId) {
        int rows = jdbc.sql("""
                        UPDATE payment_requests
                           SET status = 'APPROVED', customer_account_id = :customer
                         WHERE id = :id AND status = 'PENDING' AND expires_at > now()
                           AND (customer_account_id = :customer OR customer_account_id IS NULL)
                        """)
                .param("customer", customerAccountId)
                .param("id", id)
                .update();
        return rows == 1;
    }

    // Only the customer a request was sent to can decline it, so a payment link can't be declined
    public boolean claimForDecline(Long id, Long customerAccountId) {
        int rows = jdbc.sql("UPDATE payment_requests SET status = 'DECLINED' WHERE id = ? AND customer_account_id = ? AND status = 'PENDING' AND expires_at > now()")
                .params(id, customerAccountId)
                .update();
        return rows == 1;
    }

    public void setTransaction(Long id, Long transactionId) {
        jdbc.sql("UPDATE payment_requests SET transaction_id = ? WHERE id = ?").params(transactionId, id).update();
    }

    public boolean addRefund(Long id, Long merchantId, long amountPaise) {
        int rows = jdbc.sql("""
                        UPDATE payment_requests
                           SET refunded_paise = refunded_paise + :amount,
                               status = CASE WHEN refunded_paise + :amount = amount_paise THEN 'REFUNDED' ELSE status END
                         WHERE id = :id AND merchant_id = :merchantId AND status = 'APPROVED' AND refunded_paise + :amount <= amount_paise
                        """)
                .param("amount", amountPaise)
                .param("id", id)
                .param("merchantId", merchantId)
                .update();
        return rows == 1;
    }

    public List<PaymentRequest> expireOverdue() {
        return jdbc.sql("""
                        WITH expired AS (
                            UPDATE payment_requests SET status = 'EXPIRED' WHERE status = 'PENDING' AND expires_at <= now() RETURNING *
                        )
                        SELECT expired.*, m.name AS merchant_name, ma.upi_id AS merchant_upi_id, a.upi_id AS customer_upi_id
                          FROM expired
                          JOIN merchants m ON m.id = expired.merchant_id
                          JOIN accounts ma ON ma.merchant_id = expired.merchant_id
                          LEFT JOIN accounts a ON a.id = expired.customer_account_id
                        """)
                .query(PaymentRequest.class)
                .list();
    }
}
