package com.paymentsplatform.server.ledger;

import com.paymentsplatform.server.account.Account;
import com.paymentsplatform.server.account.AccountRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class LedgerService {

    private final LedgerRepository ledger;
    private final AccountRepository accounts;

    public LedgerService(LedgerRepository ledger, AccountRepository accounts) {
        this.ledger = ledger;
        this.accounts = accounts;
    }

    // MANDATORY: the money move must commit or roll back together with the caller's other writes
    @Transactional(propagation = Propagation.MANDATORY)
    public Long post(TransactionType type, List<Posting> postings) {
        return post(type, null, postings);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Long postRefund(Long paymentTransactionId, List<Posting> postings) {
        return post(TransactionType.REFUND, paymentTransactionId, postings);
    }

    private Long post(TransactionType type, Long originalTransactionId, List<Posting> postings) {
        long sum = postings.stream().mapToLong(Posting::amountPaise).sum();
        if (sum != 0) throw new IllegalStateException("Postings must sum to zero, but sum to " + sum);

        List<Long> accountIds = postings.stream().map(Posting::accountId).toList();
        if (new HashSet<>(accountIds).size() != accountIds.size()) throw new IllegalStateException("An account can appear only once in a transaction");

        Map<Long, Account> wallets = accounts.lockWallets(accountIds).stream().collect(Collectors.toMap(Account::id, Function.identity()));

        Long transactionId = ledger.createTransaction(type, originalTransactionId);
        for (Posting posting : postings) {
            Account wallet = wallets.get(posting.accountId());
            Long balanceAfter = null;

            if (wallet != null) {
                balanceAfter = wallet.balancePaise() + posting.amountPaise();
                if (balanceAfter < 0) throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, "Not enough balance");
                accounts.setBalance(wallet.id(), balanceAfter);
            }

            ledger.addEntry(transactionId, posting.accountId(), posting.amountPaise(), balanceAfter);
        }

        return transactionId;
    }
}
