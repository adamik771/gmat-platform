---
section: DI
topic: Data Sufficiency
---

## Q18
**difficulty:** Easy
**type:** Data Sufficiency
**topic:** Geometry

What is the area of rectangle ABCD?

(1) The length of diagonal AC is 10.
(2) The perimeter of ABCD is 28.

- A) Statement (1) ALONE is sufficient, but statement (2) ALONE is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) ALONE is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** C
**explanation:** We are asked for the area of rectangle ABCD. Letting L denote its length and W its width, the area equals LW, so it suffices to determine the value of the product LW; the individual values of L and W are not required.

Statement (1) states that diagonal AC has length 10. Since the diagonal, length, and width of a rectangle satisfy L² + W² = 10² = 100, this fixes the sum of the squares but not the product. For example, L = 6 and W = 8 satisfy L² + W² = 100 and give an area of 48, whereas L = W = √50 also satisfy L² + W² = 100 and give an area of 50. Because two different areas are possible, Statement (1) alone is not sufficient.

Statement (2) states that the perimeter of ABCD is 28, so 2(L + W) = 28, which gives L + W = 14. This fixes the sum but not the product. For example, L = 6 and W = 8 give L + W = 14 and an area of 48, whereas L = 7 and W = 7 give L + W = 14 and an area of 49. Because two different areas are possible, Statement (2) alone is not sufficient.

Taking the two statements together, we have L² + W² = 100 and L + W = 14. Applying the identity (L + W)² = L² + 2LW + W², we obtain 14² = 100 + 2LW, so 196 = 100 + 2LW, giving 2LW = 96 and therefore LW = 48. The area is determined to be 48, so the two statements together are sufficient.

The correct answer is C.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q25
**difficulty:** Medium
**type:** Data Sufficiency
**topic:** Geometry

In triangle ABC, what is the measure of angle A?

(1) Angle B = 70 degrees.
(2) Triangle ABC is isosceles.

- A) Statement (1) ALONE is sufficient, but statement (2) ALONE is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) ALONE is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** E
**fastest_path:** Together, B=70 and 'isosceles' still allow three equal-angle pairings. Compute A under each pairing.
**explanation:** (1) gives A+C=110, so A is not fixed. (2) gives no angle measure and does not specify the equal sides, so it is insufficient. Together, if A=B then A=70; if B=C then A=40; if A=C then 2A+70=180 and A=55. Multiple values remain possible, so even both statements are insufficient. Choice E.
**common_trap:** Do not assume which two sides or angles are equal. 'Isosceles' alone permits AB=AC, AB=BC, or AC=BC.
**takeaway:** In geometry DS, test every configuration allowed by an unspecified relationship; one diagram is not proof.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q29
**difficulty:** Hard
**type:** Data Sufficiency
**topic:** Geometry

A circle is inscribed in square ABCD. What is the area of the circle?

(1) The diagonal of square ABCD is 10 √2.
(2) The area of the region inside the square but outside the circle is 100 - 25π.

- A) Statement (1) ALONE is sufficient, but statement (2) ALONE is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) ALONE is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** D
**explanation:** Because the circle is inscribed in square ABCD, the circle is tangent to all four sides, so its diameter equals the side length of the square. If we let s denote the side of the square, then the radius of the circle is s/2 and the area of the circle is π(s/2)². Determining the area of the circle is therefore equivalent to determining s.

Consider Statement (1) alone. The diagonal of a square with side s has length s√2. Setting s√2 = 10√2 gives s = 10. The radius is then 5, and the area of the circle is π(5)² = 25π. The value is uniquely determined, so Statement (1) alone is sufficient.

Consider Statement (2) alone. The region inside the square but outside the circle has area s² − π(s/2)² = s²(1 − π/4). Setting this equal to 100 − 25π = 100(1 − π/4) gives s²(1 − π/4) = 100(1 − π/4). Since 1 − π/4 is a nonzero constant, it follows that s² = 100, so s = 10. The radius is 5, and the area of the circle is 25π. The value is uniquely determined, so Statement (2) alone is sufficient.

Each statement alone fixes the side length at 10 and hence the area of the circle at 25π; no combination of the statements is required.

The correct answer is D.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q31
**difficulty:** Easy
**type:** Data Sufficiency
**topic:** Geometry

In triangle PQR, what is the measure of angle P?

(1) Angle Q = 70 degrees.
(2) Angle R = 55 degrees.

- A) Statement (1) ALONE is sufficient, but statement (2) ALONE is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) ALONE is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** C
**explanation:** The task is to determine the measure of angle P in triangle PQR. Because the three interior angles of any triangle sum to 180 degrees, we have P + Q + R = 180, so P = 180 - Q - R. A single value of P can be established only when both of the other two angle measures are known.

Consider Statement (1) alone, which gives Q = 70. This reduces the relationship to P + R = 110, but it places no restriction on how those 110 degrees are divided between P and R. For example, P could be 60 with R = 50, or P could be 40 with R = 70. Since more than one value of P is possible, Statement (1) alone is not sufficient.

Consider Statement (2) alone, which gives R = 55. This reduces the relationship to P + Q = 125, again leaving the split between P and Q undetermined. For example, P could be 70 with Q = 55, or P could be 50 with Q = 75. Since more than one value of P is possible, Statement (2) alone is not sufficient.

Taking the two statements together, Q = 70 and R = 55, so P = 180 - 70 - 55 = 55. A unique value is obtained, so the two statements together are sufficient.

The correct answer is C.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q35
**difficulty:** Medium
**type:** Data Sufficiency
**topic:** Geometry

In the xy-plane, line L passes through the points (2, 5) and (a, b). What is the value of b?

(1) The slope of line L is 3.
(2) a = 6.

- A) Statement (1) ALONE is sufficient, but statement (2) ALONE is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) ALONE is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** C
**explanation:** Line L passes through the points (2, 5) and (a, b), and the task is to determine the value of b, which is the y-coordinate of the second point. Since b depends jointly on the line's slope and on the location of the point along that line, it is helpful to recall that the slope of L can be written as (b - 5)/(a - 2). The value of b is therefore determined only when both this slope and the corresponding value of a are known.

Consider Statement (1) alone, which states that the slope of line L is 3. This gives the relationship (b - 5)/(a - 2) = 3, or equivalently b = 5 + 3(a - 2). Because a is not specified, b is not determined. For example, if a = 3 then b = 8, whereas if a = 4 then b = 11. Two different values of b arise, so Statement (1) alone is not sufficient.

Consider Statement (2) alone, which states that a = 6. This fixes only the x-coordinate of the second point and says nothing about the slope of L. A line through (2, 5) and (6, b) may have any slope, so b is unrestricted. For instance, a slope of 1 gives b = 9, while a slope of 2 gives b = 13. Two different values of b arise, so Statement (2) alone is not sufficient.

Taking the two statements together, we have both the slope and the value of a. Substituting a = 6 into b = 5 + 3(a - 2) yields b = 5 + 3(6 - 2) = 5 + 12 = 17. The value of b is uniquely determined, so the two statements together are sufficient.

The correct answer is C.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q41
**difficulty:** Medium
**type:** Data Sufficiency
**topic:** Geometry

A rectangle has area 48. What is its perimeter?

(1) The length is 3 times the width.
(2) The length and width are both integers.

- A) Statement (1) ALONE is sufficient, but statement (2) ALONE is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) ALONE is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** A
**explanation:** We are told that a rectangle has area 48, and we must determine its perimeter. Let L denote the length and W denote the width, so that LW = 48. The perimeter equals 2(L + W). To answer the question, we need a single, determined value for L + W.

Statement (1) tells us that the length is 3 times the width, so L = 3W. Substituting into LW = 48 gives 3W^2 = 48, hence W^2 = 16. Since the width must be positive, W = 4, and therefore L = 3(4) = 12. The perimeter is then 2(12 + 4) = 32, a single determined value. Statement (1) alone is sufficient.

Statement (2) tells us that the length and width are both integers. Many pairs of positive integers have product 48, and they yield different perimeters. For example, if L = 6 and W = 8, then L + W = 14 and the perimeter is 28; but if L = 12 and W = 4, then L + W = 16 and the perimeter is 32. Two distinct perimeters arise from the same information, so Statement (2) alone is not sufficient. The integer condition restricts the dimensions to a finite list of factor pairs, but it does not single out one shape, which is why it fails to fix the perimeter.

The correct answer is A.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q44
**difficulty:** Hard
**type:** Data Sufficiency
**topic:** Geometry

In the xy-plane, the circle C has center (h, k) and radius r. Does the point (3, 4) lie inside circle C?

(1) The circle passes through the point (6, 8).
(2) h = 0 and k = 0.

- A) Statement (1) ALONE is sufficient, but statement (2) ALONE is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) ALONE is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** C
**fastest_path:** Statement (2) fixes the center; then statement (1) fixes the radius as the origin-to-(6,8) distance, 10.
**explanation:** Statement (1) gives one point on the circle but leaves its center and radius unknown, so it is insufficient. Statement (2) places the center at the origin but gives no radius, so it is also insufficient. Together, the radius is the distance from (0,0) to (6,8): sqrt(36 + 64) = 10. The point (3,4) is 5 units from the origin, which is less than 10, so it lies inside. Together sufficient: C.
**common_trap:** Assuming a point lies inside merely because its coordinates are smaller than those of a point on the circle.
**takeaway:** For circle inclusion, compare center-to-point distance with the radius; location and scale may come from separate statements.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q47
**difficulty:** Easy
**type:** Data Sufficiency
**topic:** Geometry — Triangle Area

In a plane, triangle ABC has vertices A, B, and C. What is the area of triangle ABC?

(1) The length of side BC is 10 units.
(2) The perpendicular distance from vertex A to line BC is 6 units.

- A) Statement (1) ALONE is sufficient, but statement (2) alone is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) alone is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** C
**explanation:** We are asked for the area of triangle ABC. The area of any triangle equals one-half the product of a base and the perpendicular height to that base, so the area is determined precisely when we can fix both a base length and the corresponding perpendicular height. Here it is natural to take side BC as the base, in which case the matching height is the perpendicular distance from the opposite vertex A to line BC.

Consider Statement (1) alone. We are told that BC = 10, which supplies a base. However, no information is given about how far vertex A lies from line BC, so the height is unknown. Vertex A may be placed close to line BC, giving a small area, or far from it, giving a large area; for instance, a height of 1 yields area 5, while a height of 4 yields area 20. Because two different areas are possible, Statement (1) alone is not sufficient.

Consider Statement (2) alone. We are told that the perpendicular distance from A to line BC is 6, which supplies the height for base BC. However, no length is given for BC, so the base is unknown. If BC = 2 the area is 6, while if BC = 10 the area is 30. Since two different areas are possible, Statement (2) alone is not sufficient.

Taking the two statements together, we have base BC = 10 and the corresponding perpendicular height equal to 6. The area is therefore one-half times 10 times 6, which equals 30. The value is uniquely determined, so the two statements together are sufficient. We note that the exact shape of the triangle, including its other side lengths and angles, is not needed; a base together with its perpendicular height fixes the area on its own.

The correct answer is C.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q50
**difficulty:** Medium
**type:** Data Sufficiency
**topic:** Right Triangle — Missing Leg

In right triangle ABC, angle C is the right angle and side AB is the hypotenuse. What is the length of side BC?

(1) AB = 13.
(2) AC = 5.

- A) Statement (1) ALONE is sufficient, but statement (2) alone is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) alone is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** C
**explanation:** We are asked to determine the length of side BC in right triangle ABC, where the right angle is at C and AB is the hypotenuse. Because angle C is the right angle, the Pythagorean theorem gives AB^2 = AC^2 + BC^2, so BC^2 = AB^2 - AC^2. Determining BC therefore requires knowing both the length of the hypotenuse AB and the length of the other leg AC.

Statement (1) tells us that AB = 13. This fixes the hypotenuse but says nothing about leg AC, so BC is not determined. For example, if AC = 5, then BC^2 = 169 - 25 = 144 and BC = 12; but if AC = 12, then BC^2 = 169 - 144 = 25 and BC = 5. Two different values of BC are possible, so Statement (1) alone is not sufficient.

Statement (2) tells us that AC = 5. This fixes one leg but says nothing about the hypotenuse AB, so BC is not determined. For example, if AB = 13, then BC^2 = 169 - 25 = 144 and BC = 12; but if AB = 5*sqrt(2), then BC^2 = 50 - 25 = 25 and BC = 5. Two different values of BC are possible, so Statement (2) alone is not sufficient.

Taking the two statements together, we have AB = 13 and AC = 5. Then BC^2 = AB^2 - AC^2 = 169 - 25 = 144, so BC = 12, a single determined value. The two statements together are sufficient.

The correct answer is C.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q54
**difficulty:** Hard
**type:** Data Sufficiency
**topic:** Triangle Area — Two Sides and the Angle Between Them

What is the area of triangle ABC?

(1) AB = 8 and AC = 6.
(2) Angle BAC = 90°.

- A) Statement (1) ALONE is sufficient, but statement (2) alone is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) alone is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** C
**explanation:** The question asks for the area of triangle ABC. The area of any triangle equals one-half the product of two of its sides and the sine of the angle included between those two sides. In this case, taking AB and AC as the two sides, the area equals (1/2)(AB)(AC)(sin angle BAC). Determining the area therefore requires knowing both side lengths AB and AC and the measure of the included angle BAC.

Statement (1) gives AB = 8 and AC = 6 but provides no information about the included angle BAC. Without that angle, the area is not determined. For example, if angle BAC is very small, the triangle is nearly degenerate and its area is close to 0, whereas if angle BAC = 90 degrees the area is (1/2)(8)(6)(1) = 24. Since two different angle measures yield two different areas, Statement (1) alone is not sufficient.

Statement (2) gives angle BAC = 90 degrees but provides no side lengths. A right angle at A is consistent with triangles of many different sizes and therefore many different areas; for instance, legs of 8 and 6 give area 24, while legs of 4 and 3 give area 6. Since two different outcomes are possible, Statement (2) alone is not sufficient.

Taking the two statements together, we have AB = 8, AC = 6, and the included angle BAC = 90 degrees. The area is then (1/2)(8)(6)(sin 90 degrees) = (1/2)(48)(1) = 24. The area is uniquely determined, so the two statements together are sufficient.

The correct answer is C.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q55
**difficulty:** Medium
**type:** Data Sufficiency
**topic:** Rectangle Area — Given Perimeter and One Dimension

A rectangle has perimeter P and area A. What is the value of A?

(1) The rectangle's perimeter is 28.
(2) The rectangle's length is 3 times its width.

- A) Statement (1) ALONE is sufficient, but statement (2) alone is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) alone is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** C
**explanation:** We are asked for the area A of a rectangle, where A equals the product of its length and width. Determining A therefore requires enough information to fix both dimensions, or at least to fix their product.

Statement (1) states that the perimeter is 28, so 2(length + width) = 28, which gives length + width = 14. A fixed sum of the two dimensions does not fix their product. For example, a rectangle with dimensions 7 and 7 has area 49, while a rectangle with dimensions 13 and 1 also has perimeter 28 but area 13. Because two different areas are possible, Statement (1) alone is not sufficient.

Statement (2) states that the length is 3 times the width. Let w = width; then the length is 3w and the area is 3w squared. This expression depends on w, which is unknown. For example, w = 1 gives area 3, while w = 2 gives area 12. Because two different areas are possible, Statement (2) alone is not sufficient.

Taking the statements together, we have length + width = 14 and length = 3 times width. Substituting gives 3w + w = 14, so 4w = 14 and w = 3.5. Then the length is 10.5, and the area is 10.5 times 3.5 = 36.75. A unique value results, so the two statements together are sufficient. Note that the specific perimeter value of 28 in Statement (1) is essential, not a distractor; without an absolute measurement the ratio in Statement (2) alone could be scaled to any size.

The correct answer is C.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q85
**difficulty:** Medium
**type:** Data Sufficiency
**topic:** Geometry

A right circular cylinder has volume V. What is V?

(1) The radius of the base is 3.
(2) The height of the cylinder is twice the radius of the base.

- A) Statement (1) ALONE is sufficient, but statement (2) ALONE is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) ALONE is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** C
**explanation:** The volume of a right circular cylinder is V = πr²h, where r is the base radius and h is the height. To determine V we need both r and h, or enough information to fix the product r²h.

Statement (1) gives r = 3 but says nothing about h. If h = 1, then V = π(9)(1) = 9π; if h = 2, then V = π(9)(2) = 18π. Two different volumes are possible, so Statement (1) alone is not sufficient.

Statement (2) says h = 2r, a relationship that lets us write V = πr²(2r) = 2πr³, but it provides no value for r. If r = 1, then V = 2π; if r = 2, then V = 16π. Two different volumes are possible, so Statement (2) alone is not sufficient.

Taking the statements together, r = 3 and h = 2r = 6, so V = π(3²)(6) = 54π, a single determined value. Both statements together are sufficient while neither alone suffices. The correct answer is C.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q96
**difficulty:** Hard
**type:** Data Sufficiency
**topic:** Geometry

In the coordinate plane, line k passes through the point (2, 5). What is the slope of line k?

(1) Line k also passes through the point (6, 13).
(2) Line k is perpendicular to the line whose equation is x + 2y = 8.

- A) Statement (1) ALONE is sufficient, but statement (2) ALONE is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) ALONE is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** D
**explanation:** The slope of a non-vertical line is a single number, so for sufficiency a statement must pin the slope down to exactly one value. We are already told line k passes through (2, 5).

Statement (1) gives a second point on line k, namely (6, 13). The slope through two distinct points is the change in y divided by the change in x: (13 − 5) / (6 − 2) = 8 / 4 = 2. Two distinct points determine a unique slope, so the slope of line k is 2. Statement (1) alone is sufficient.

Statement (2) says line k is perpendicular to the line x + 2y = 8. Solving that equation for y gives y = −(1/2)x + 4, so its slope is −1/2. Two lines are perpendicular when their slopes are negative reciprocals, so the slope of line k is the negative reciprocal of −1/2, which is 2. This is a single determined value, so Statement (2) alone is sufficient.

Because each statement alone determines the slope to be 2, there is no need to combine them. That the two statements agree is incidental and is not required for either to be sufficient. The correct answer is D.
**related_reading:** reading-di-02-data-sufficiency-logic

---

## Q51
**difficulty:** Medium
**type:** Data Sufficiency
**topic:** Parallel Lines and Transversals

In a plane, two distinct lines l and m are cut by a transversal t. Are lines l and m parallel?

(1) Two corresponding angles formed by the transversal are equal in measure.
(2) The transversal t is perpendicular to both line l and line m.

- A) Statement (1) ALONE is sufficient, but statement (2) alone is not sufficient.
- B) Statement (2) ALONE is sufficient, but statement (1) alone is not sufficient.
- C) BOTH statements TOGETHER are sufficient, but NEITHER statement ALONE is sufficient.
- D) EACH statement ALONE is sufficient.
- E) Statements (1) and (2) TOGETHER are NOT sufficient.

**answer:** D
**explanation:** We are given two distinct lines l and m in a plane, both cut by a transversal t. The question asks whether l and m are parallel; a definite answer of "yes" or a definite answer of "no" is sufficient.

Evaluate Statement (1) alone. Two corresponding angles formed by the transversal are equal in measure. By the converse of the corresponding-angles postulate, if a transversal cuts two lines so that a pair of corresponding angles is equal, then the two lines are parallel. Thus l and m must be parallel, and the answer is a definite "yes." Statement (1) alone is sufficient.

Evaluate Statement (2) alone. The transversal t is perpendicular to both line l and line m. In the Euclidean plane, two lines that are each perpendicular to the same line are parallel to each other. Hence l and m must be parallel, and the answer is again a definite "yes." Statement (2) alone is sufficient.

Because each statement alone determines that the lines are parallel, there is no need to combine them; combining the statements would be unnecessary. Each statement expresses a standard, independent criterion for parallelism.

The correct answer is D.
**related_reading:** reading-di-02-data-sufficiency-logic
