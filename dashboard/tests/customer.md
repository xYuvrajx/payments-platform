# Customer dashboard browser checks

Use mocked API responses and a controllable clock.

- At 360, 390 and 1024 px, open personal sign-up. Check all four PIN boxes stay inside the form without horizontal scrolling. Repeat on Send and Pay.
- With a dummy PIN starting with zero, move the caret left and edit one digit. Check the focused box matches the edit position and assistive technology treats the digits as protected input.
- Return four pending requests in expiry order, the first expiring in 30 seconds. Check the home badge shows four, the first three rows link to their own payment pages and See all lists four.
- Advance one minute without navigating. Check the expired row disappears, the fourth request moves into the preview, the count drops to three and See all disappears. Repeat on the full list.

## Home

- At 360, 768 and 959 px check the blue header meets the sticky top bar and both screen edges. Navigate to Waiting for you and back. Only Home should have a blue bar.
- At 960 and 1190 px check the sidebar, the blue panel and the three shortcuts next to the requests card. Check Add money, Send and Passbook open their respective routes and Copy ID copies the full UPI ID.
- Fail only the balance refresh while returning fresh passbook entries. Check that the last known balance stays visible and recent activity loads independently. Return a successful balance on the next visit and verify it replaces the cached amount.
- Use Skip to content on mobile and verify the sticky bar leaves the page title visible.

## Payment requests

- Open a payment link while logged out. After login, check that the same payment opens. For an external return destination, check that login lands on the signed-in user's own dashboard.
- Start with a low cached balance and return enough money on refresh. Check the payment page uses the refreshed balance for the shortfall warning.
- Hold the decline response open. Cancel and Escape must not dismiss the pending action. After a failed response, verify the user can cancel or retry.

## Passbook

- On a phone, start the day at ₹0, add ₹500 and pay a shop ₹120. Switch between All, Money in and Money out. The day's balance should stay ₹380 whenever shown. Repeat with a refund as the last entry and verify the balance includes it.
- Check Recent activity and Passbook show the merchant name, payment UPI ID, order reference and local time. A refund should identify the original order. An absent reference must never render as "Order null".
- At desktop width, verify the individual balances after each transaction remain ₹500 and ₹380 even when filtering.
