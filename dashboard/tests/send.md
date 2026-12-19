# Send money browser checks

Use mocked API responses on phone and laptop. Intercept every transfer POST so no money moves.

1. Delay the lookup for `demo.riya`. Type `demo.aman@pay`, return Aman first, then Riya. Only Aman should be selectable. Press Enter and check the selected name and UPI ID.
2. Enter an amount and PIN, change the recipient, and check the PIN clears. Submit with a fresh PIN and verify the POST uses the selected UPI ID.
3. Hold that POST open. Try switching to another recent recipient before returning success. The receipt must show the original recipient's name and UPI ID together. Check that only one POST was sent.
4. Choose Send again. Simulate a failed lookup, clear the field and retype the same ID. A fresh lookup should replace the error, and the previous match should stay hidden until verified.
