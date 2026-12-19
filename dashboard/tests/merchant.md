# Merchant browser checks

Use mocked API responses on phone and laptop.

- Hold the response for each of refund, revoke and rotate. Check that Cancel and Escape cannot dismiss the dialog mid-request. After an error, verify the dialog shows the error and allows cancellation.
- Enter ₹0 in the refund dialog. Check that no request is sent. Verify a one-paisa refund is allowed when funds are available.
- Refund twice with separate partial amounts. Delay the first list refresh until after the second returns. The final list must reflect both refunds.
- Complete a refund and replay a delivery using only the keyboard. Verify focus returns to a visible, relevant control after each action, including when the original button disappears.
- Create an API key. Check that assistive technology announces its availability without reading the secret in the announcement.
