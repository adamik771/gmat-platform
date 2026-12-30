---
section: Quant
topic: Arithmetic
---

## Q40
**difficulty:** Medium
**type:** Problem Solving
**topic:** GCF Applied

A rectangular floor measures 48 inches by 36 inches. Square tiles of equal size are to be laid to cover the floor exactly, with no tiles cut and no gaps. What is the largest possible side length of each tile, in inches?

- A) 6
- B) 9
- C) 12
- D) 16
- E) 18

**answer:** C
**explanation:** For a square tile to cover the floor exactly with no tiles cut and no gaps, its side length must divide each floor dimension a whole number of times. A length divides both 48 and 36 evenly precisely when it is a common divisor of 48 and 36, so the largest permissible tile side is the greatest common divisor of the two dimensions.

Let s denote the side length of each tile, in inches. The requirement that the tiles fit along the 48-inch side without cutting means s must divide 48, and the requirement that they fit along the 36-inch side means s must divide 36. We therefore seek the greatest common divisor of 48 and 36.

We find the greatest common divisor by prime factorization. We have 48 = 2 x 2 x 2 x 2 x 3 = 2^4 x 3, and 36 = 2 x 2 x 3 x 3 = 2^2 x 3^2. The greatest common divisor is the product of the lowest power of each shared prime factor: for the prime 2 the lowest power is 2^2, and for the prime 3 the lowest power is 3^1. Hence the greatest common divisor is 2^2 x 3 = 4 x 3 = 12.

Thus the largest possible tile side is 12 inches. As a check, 48 / 12 = 4 tiles along one side and 36 / 12 = 3 tiles along the other, giving 4 x 3 = 12 tiles in all, with no cutting required.

The correct answer is C.
**related_reading:** reading-quant-03-number-properties
