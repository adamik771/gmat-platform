---
section: DI
topic: Table Analysis
---

## Q31
**difficulty:** Medium
**type:** Table Analysis
**topic:** Scientific Measurements

The following table shows the diameter (in mm) and mass (in grams) of five spherical ball bearings made of different alloys:

| Bearing | Diameter (mm) | Mass (g) |
|---------|---------------|----------|
| Type A  | 20            | 33.5     |
| Type B  | 15            | 14.1     |
| Type C  | 25            | 65.4     |
| Type D  | 10            | 4.2      |
| Type E  | 30            | 113.0    |

Given that volume of a sphere = (4/3)π r³, which bearing has the HIGHEST density (mass/volume)?

- A) Type A
- B) Type B
- C) Type C
- D) Type D
- E) Type E

**answer:** D
**explanation:** Density is defined as rho = m / V, where m is mass and V is volume. For a sphere of radius r, the volume formula V = (4/3) * pi * r^3 applies. Because the factor (4/3) * pi is a positive constant shared by every bearing, comparing densities reduces to comparing the ratio m / r^3 across all five types: the bearing with the largest m / r^3 has the highest density.

Each bearing's diameter d is given; the radius is r = d / 2. The five radii are therefore:

- Type A: r = 20 / 2 = 10 mm
- Type B: r = 15 / 2 = 7.5 mm
- Type C: r = 25 / 2 = 12.5 mm
- Type D: r = 10 / 2 = 5 mm
- Type E: r = 30 / 2 = 15 mm

Because rho = m / ((4/3) * pi * r^3) = [m / r^3] / ((4/3) * pi), rankings follow from the dimensionless index k = m / r^3:

- Type A: r^3 = 10^3 = 1000; k = 33.5 / 1000 = 0.0335
- Type B: r^3 = 7.5^3 = 421.875; k = 14.1 / 421.875 ≈ 0.03342
- Type C: r^3 = 12.5^3 = 1953.125; k = 65.4 / 1953.125 ≈ 0.03349
- Type D: r^3 = 5^3 = 125; k = 4.2 / 125 = 0.0336
- Type E: r^3 = 15^3 = 3375; k = 113.0 / 3375 ≈ 0.03348

Ordering from highest to lowest: Type D (0.0336) > Type A (0.0335) > Type C (0.03349) > Type E (0.03348) > Type B (0.03342). Type D produces the largest k value.

Using V = (4/3) * pi * r^3 with pi ≈ 3.14159 to confirm with actual density:

- Type D: V = (4/3) * 3.14159 * 125 ≈ 523.60 mm^3; rho = 4.2 / 523.60 ≈ 0.008021 g/mm^3

No other bearing achieves a density above 0.008000 g/mm^3; the next highest is Type A at approximately 0.007998 g/mm^3. Although the five values are numerically close — reflecting that all bearings are made of similarly dense metal alloys — Type D's ratio of mass to cube-of-radius is strictly the largest, giving it the highest density.

The correct answer is D.
**related_reading:** reading-di-03-table-analysis
