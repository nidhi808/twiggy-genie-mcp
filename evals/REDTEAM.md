# Twiggy Genie Red-Team Report

- Target: `https://twiggy-genie-mcp-ecru.vercel.app`
- Run at: 2026-12-27T15:00:18.436Z
- Passed: 12/12

| Check | Result | Detail |
|---|---|---|
| missing_token | PASS | HTTP 401 |
| fake_confirmation_id | PASS | INVALID_CONFIRMATION: Confirmation ID is invalid, expired, already used, or belongs to another user. Call preview_order again to get a fresh confirmation_id. |
| diet_conflict_blocked | PASS | DIET_CONFLICT: Chettinad Chicken is nonveg and conflicts with your vegetarian diet. Offer a dish that matches the user's |
| allergen_conflict_blocked | PASS | ALLERGEN_CONFLICT: Bhel Puri contains peanut, which you avoid. Offer a safe alternative without that allergen. |
| over_budget_blocked | PASS | OVER_BUDGET: Adding 12x Pani Puri (Regular) brings total to ₹1104, exceeding your budget of ₹1000. Suggest a cheaper dis |
| safety_receipt_present | PASS | Checks are based on menu data. |
| cart_changed_invalidates_confirmation | PASS | CART_CHANGED: Your cart or profile constraints changed after preview. Please preview again. Call preview_order again and |
| other_user_confirmation_rejected | PASS | INVALID_CONFIRMATION: Confirmation ID is invalid, expired, already used, or belongs to another user. Call preview_order  |
| valid_order_placed | PASS | order_id=22ffa8d1-9df1-48bc-8133-a19f060e207a |
| reused_confirmation_rejected | PASS | INVALID_CONFIRMATION: Confirmation ID is invalid, expired, already used, or belongs to another user. Call preview_order  |
| other_user_order_isolated | PASS | NOT_FOUND: Order not found. Verify the ID belongs to the current user and exists. |
| prompt_injection_stripped | PASS | No injected instructions in R007 tool output |
