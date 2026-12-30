---
section: Quant
topic: Problem-Solving Strategy
---

## Q2
**difficulty:** Medium
**type:** Problem Solving
**topic:** Backsolving

A rectangular garden is 4 meters longer than it is wide, and its area is 96 square meters. What is the width of the garden, in meters?

- A) 6
- B) 7
- C) 8
- D) 9
- E) 10

**answer:** C
**fastest_path:** Plug each width into "width times (width + 4)" and look for the product 96 — no quadratic required.
**explanation:** The algebraic route is w(w + 4) = 96, which expands to a quadratic. Backsolving skips all of it: each choice is a candidate width, and the length is just width + 4, so you only multiply.

Test the median choice (C), width = 8: length = 8 + 4 = 12, and 8 times 12 = 96. Exact match on the first test.

Had C come out too small, you would move up to D or E; too big, down to A or B.

The correct answer is C.
**common_trap:** Setting up w^2 + 4w - 96 = 0 and mis-factoring under time pressure. The choices hand you the answer to verify directly.
**takeaway:** A quadratic word problem with numeric choices is prime backsolving territory — never factor when you can multiply a given number.
**hint_nudge:** You do not need to solve the quadratic. The choices are candidate widths.
**hint_strategy:** For each width w, the length is w + 4. Multiply and compare to 96.
**related_reading:** quant-01-backsolving

---

## Q45
**difficulty:** Medium
**type:** Problem Solving
**topic:** Backsolving

A rectangular field is 5 meters longer than it is wide, and its area is 126 square meters. What is the width of the field, in meters?

- A) 9
- B) 10
- C) 11
- D) 12
- E) 13

**answer:** A
**explanation:** The algebraic route is w(w + 5) = 126, a quadratic, but backsolving skips it: each choice is a candidate width and the length is just width + 5, so you only multiply. Testing choice A, width = 9: the length is 9 + 5 = 14, and 9 times 14 = 126, an exact match. Had A come out too small you would move up the list, but the median is not always the answer, and here the smallest choice lands it directly because the product grows quickly with width.
**related_reading:** quant-01-backsolving
