-- The passbook reads an account's newest entries, then the other side of each transaction
CREATE INDEX idx_ledger_entries_account_id ON ledger_entries (account_id, id);
CREATE INDEX idx_ledger_entries_transaction_id ON ledger_entries (transaction_id);
