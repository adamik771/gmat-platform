import type { RecallCard } from "../lib/study-review"

// Chapter checks can refer to the paragraph just read. In a shuffled deck,
// supply that context on the card without changing the original review key.
type CardCopy = Pick<RecallCard, "front"> & Partial<Pick<RecallCard, "back" | "source">>

export const flashcardContext: Partial<Record<string, CardCopy>> = {
  "recall:gmat-welcome:8b0a41f77256685e": {
    front: "How many questions are in each GMAT section, and in which section may you use a calculator?",
    back: "Quantitative Reasoning: **21**. Verbal Reasoning: **23**. Data Insights: **20**. Only Data Insights allows a calculator.",
  },
  "recall:gmat-welcome:de04d8696fb1fd79": {
    front: "What are the six steps in Zakarian GMAT’s study routine, in order, from starting a new chapter to measuring your progress?",
    back: "1. **Read** the chapter.\n2. **Recall** the key ideas by answering the checks from memory.\n3. **Practice** with the chapter tests.\n4. **Log** each mistake and why you made it.\n5. **Review** missed questions when they come due.\n6. **Measure** your score trend with official GMAT practice exams.",
    source: "Studying with Zakarian GMAT",
  },
  "recall:quant-section-intro:f39b317105f2c78b": {
    front: "How many questions are in GMAT Quant, how much time do you have, what type of question will you see, and can you use a calculator?",
    back: "You have **45 minutes for 21 Problem Solving questions**. No calculator is allowed in Quant.",
    source: "Quant format",
  },
  "recall:verbal-section-intro:cf21dd1553e3d7f7": {
    front: "If you divide the time for GMAT Verbal evenly, how long do you have per question? How many answers can you change during review?",
    back: "45 minutes for 23 questions gives about **1 minute 57 seconds** each. You can change up to **three** answers if you finish with time left.",
    source: "Verbal pacing and review",
  },
  "recall:verbal-section-intro:0ae1d1a7f3251b59": {
    front: "How many questions and minutes are in GMAT Verbal? Name the two question types and two error patterns that suggest reading speed is holding you back.",
    back: "You have **45 minutes for 23 questions**: Critical Reasoning and Reading Comprehension. Look for **misreads** such as missing a qualifier, and **pacing errors** such as rushing the last few questions.",
  },
  "recall:verbal-01-foundations:1d5c3e2850a6f015": {
    front: "Which question type disappeared from Verbal when the GMAT moved to the Focus format? How many Verbal questions and minutes remain?",
  },
  "recall:verbal-02-cr-argument-structure:9747067c33e16dec": {
    front: "In Critical Reasoning, what three parts should you identify in an argument? Which one connects the evidence to the conclusion?",
    back: "Identify the **premises**, the **conclusion** and the **assumption**. The assumption is the unstated link that lets the author move from the premises to the conclusion.",
  },
  "recall:quant-01-backsolving:e6dc93782f3d1a08": {
    front: "When deciding whether to backsolve a Quant problem, what can you learn by reading the answer choices before doing any algebra?",
    back: "Check whether each choice gives you a value you can test directly against the problem’s conditions. If it does, you may be able to verify the answer faster than you can derive it.",
  },
  "recall:quant-01-backsolving:4b85b895749d0357": {
    front: "A Quant question has five distinct answers in increasing order. Testing a choice tells you whether the correct value is higher, lower or equal. Why can you finish in at most two tests if you start with C?",
    back: "If C is wrong, its result eliminates C and one side of the list. Only A and B or D and E remain. Test either remaining choice: it works, or the other one must be right.",
  },
  "recall:verbal-03-cr-assumption:5d3327c77c756202": {
    front: "A new policy takes effect and sales rise. The manager credits the policy. What assumption about other possible causes should you check?",
    back: "The manager assumes that another change doesn’t account for the rise. For example, a competitor closing at the same time could explain the increase.",
  },
  "recall:quant-02-plugging-in-numbers:97b232469e5cb101": {
    front: "In a Quant problem, the possible answers are expressions such as 2x, x + 3 and x/4. How would you use a test value to compare them?",
    back: "Pick an allowed value, such as x = 4, and work out what the question asks for. Substitute the same value into each choice. Keep the matches and try another value if more than one survives.",
  },
  "recall:di-section-intro:fd4d6516da006bf4": {
    front: "What is the average time per Data Insights question? Why shouldn’t you use it as a strict time limit?",
    back: "45 minutes for 20 questions gives **2 minutes 15 seconds** each. Reading several tabs may take longer on the first question but save time on the next two.",
    source: "Data Insights pacing",
  },
  "recall:di-foundations:9f30ff51633fb6eb": {
    front: "In Data Insights, when should you use the calculator instead of estimating?",
    back: "Use it when you need an exact result or the choices are too close to distinguish reliably by rounding.",
  },
  "recall:di-foundations:e0ac51e34f66f2db": {
    front: "How many questions are in Data Insights, how long is the section, and can you use its calculator in the other GMAT sections?",
    back: "You have **45 minutes for 20 questions**. The calculator is available only in Data Insights.",
  },
  "recall:quant-04-answer-choice-tactics:9806038b17dc7139": {
    front: "You’re eliminating numerical answer choices before doing the full calculation. Which quick check should you try first, and why?",
    back: "Check the **sign**. If the result must be negative, for example, you can rule out zero and all positive choices immediately.",
  },
  "recall:quant-08-even-odd-integer-properties:e5664d83be6d77e7": {
    front: "To decide whether a sum of integers is even or odd, which terms can you ignore? What do you count in the remaining terms?",
    back: "Ignore the even terms. An even number of odd terms gives an even sum; an odd number gives an odd sum.",
  },
  "recall:quant-09-divisibility-factors:bcb17838d5bccf04": {
    front: "Recall the divisibility rules for 3, 4, 8, 9 and 11. Which of those numbers divide 396? What about 2 and 6?",
    back: "The digits add to 18, so **3 and 9** work. The last two digits, 96, are divisible by **4**. The last three digits, 396, are not divisible by **8**. The alternating sum is 3 − 9 + 6 = 0, so **11** works.\n\n396 is even, so **2** works. Since 2 and 3 both divide it, **6** works too.",
  },
  "recall:quant-10-primes-remainders:8b68eed729b32613": {
    front: "A nonnegative integer leaves a remainder of 4 when divided by 7. What are the three smallest possible values?",
  },
  "recall:verbal-07-cr-evaluate:adb73f3ad3d3714d": {
    front: "An ingredient improves focus in lab tests. A company claims its energy drink will therefore improve performance at work. Why can’t the dose per can, by itself, settle that claim?",
    back: "The dose tells you how much of the ingredient people get. It doesn’t tell you whether better focus on a lab task translates into better performance at work.",
  },
  "recall:data-sufficiency:31cc5facdfeb8894": {
    front: "In Data Sufficiency, what does each answer choice from A to E mean? How does testing statement 1 first narrow your options?",
    back: "**A:** Only statement 1 is sufficient alone.  \n**B:** Only statement 2 is sufficient alone.  \n**C:** Both are needed together.  \n**D:** Either is sufficient alone.  \n**E:** Even together they are insufficient.\n\nIf statement 1 works alone, keep A and D. Otherwise, keep B, C and E.",
    source: "Data Sufficiency answer choices",
  },
  "recall:data-sufficiency:f89a27ee80dee245": {
    front: "A theater sold only $18 and $30 tickets. Did more than half the tickets sell for $30?\n\n(1) Sales totaled $1,110.  \n(2) The average ticket price was strictly between $23 and $25.\n\nIs either statement sufficient alone? Are they sufficient together?",
    back: "**E. Even together, the statements are insufficient.** Both of these sales mixes fit:\n\n- 25 tickets at $30 and 20 at $18: $1,110 for 45 tickets, about $24.67 each. **Yes**, more than half sold for $30.\n- 22 tickets at $30 and 25 at $18: $1,110 for 47 tickets, about $23.62 each. **No**, fewer than half sold for $30.\n\nSince both answers are possible with both facts, neither fact can settle it alone.",
    source: "Data Sufficiency: ticket sales",
  },
  "recall:data-sufficiency:1d98eac8d8a4bc59": {
    front: "Two linear equations each contain both x and y, which can be any real numbers. If the equations are consistent, when can you determine x from either equation alone or from both together?",
    back: "Neither equation alone fixes x: you can vary y and adjust x. Together they fix x only if the equations are independent. If one is a multiple of the other, you still have only one constraint.",
  },
  "recall:quant-12-roots-radicals:a4755de0e0cf2fdc": {
    front: "Simplify √8 + √18. What common radical lets you add the two terms?",
  },
  "recall:quant-12-roots-radicals:51ebf5155ba558b1": {
    front: "A fraction has the denominator √5 − 3. Which conjugate should you multiply the numerator and denominator by, and what will the new denominator be?",
  },
  "recall:verbal-09-cr-paradox:70cb9ebd150ad447": {
    front: "A Critical Reasoning question asks you to explain two apparently conflicting facts. How should you test each answer choice against those facts?",
    back: "Ask whether the choice explains **how both facts can be true at the same time**. If it accounts for one fact but leaves the other just as surprising, eliminate it.",
  },
  "recall:verbal-09-cr-paradox:86cd2102e1c574a8": {
    front: "In a Resolve the Paradox question, the two facts seem incompatible. What sentence starter helps you identify the hidden assumption that makes them seem to clash?",
    back: "“These facts seem incompatible because I’m assuming that…” Finish the sentence, then look for an answer that removes the need for that assumption.",
  },
  "recall:verbal-09-cr-paradox:92b8855a50092e0f": {
    front: "In a Critical Reasoning question that asks you to resolve a paradox, what six steps take you from reading the question to confirming your answer?",
    back: "1. Check that the question asks you to resolve a discrepancy.\n2. Restate both facts in your own words.\n3. Identify the assumption that makes them seem incompatible.\n4. Predict what could let both facts hold.\n5. Test each choice against both facts.\n6. Confirm that your choice resolves the conflict without denying either fact.",
  },
  "recall:verbal-10-cr-boldface:d87c8b69667b0b24": {
    front: "In a Boldface question, both a premise and an intermediate conclusion support a later claim. What extra role does the intermediate conclusion play?",
    back: "It is **also supported by other evidence** in the argument. A premise can support a claim without the argument first supplying reasons for that premise.",
  },
  "recall:table-analysis:ddfd02df0120565e": {
    front: "For a one-minute Table Analysis question, what three steps does the course recommend, and how would you budget the minute?",
    back: "Spend about **5 seconds** identifying what the question asks, **15 seconds** filtering or sorting the table and **40 seconds** checking the statements.",
    source: "Table Analysis workflow",
  },
  "recall:quant-15-inequalities-absolute-value:74c03a7c69a53dc1": {
    front: "For the inequality (x − 2)/(x − 5) ≤ 0, does the sign change at 2, at 5, or at both? Which of those values can be part of the solution?",
    back: "The sign changes at **both** because each factor occurs once. At 2 the fraction equals zero, which is allowed. At 5 the denominator is zero, so the fraction is undefined. The solution is **2 ≤ x < 5**.",
  },
  "recall:quant-15-inequalities-absolute-value:e62245c160425000": {
    front: "For a positive number k, how do you rewrite |x| < k and |x| > k without absolute value bars? Which uses “and” and which uses “or”?",
    back: "**Less than:** x > −k **and** x < k. The point is within k units of zero.\n\n**Greater than:** x < −k **or** x > k. The point is more than k units from zero.",
  },
  "recall:quant-15-inequalities-absolute-value:b6e7e9e247f9bf0e": {
    front: "Two sizes of bakery boxes cost p and q dollars. If 3p + 2q > 41 and 2p + 5q > 50, must one box of each cost more than $16?",
    back: "**No.** Try p = $9.75 and q = $6.25. The two orders cost $41.75 and $50.75, so both conditions hold. One box of each costs exactly $16, which is not more than $16.",
  },
  "recall:quant-17-translating-word-problems:ecc3c97c1fbd0f47": {
    front: "Maria is three times as old as her 8-year-old daughter. How old will Maria be in six years? Why might someone choose 24 instead?",
    back: "**30 years old.** Three times 8 gives Maria’s age **today**, 24. The question asks about six years from now, so add 6.",
  },
  "recall:verbal-12-cr-answer-traps:8b44f2fa9bce4ad4": {
    front: "A homeowner credits new solar panels for a drop in electricity bills. Before reading the choices in a Weaken question, what question could you write down to expose the gap?",
    back: "“Could something else explain the lower bills?” For example, a drop in electricity prices could reduce the bill even if electricity use stayed the same.",
  },
  "recall:quant-18-ratios-proportions:c78d6da65b8e94a5": {
    front: "You have a:b = 3:5 and b:c = 4:7. To make both b terms equal 20, what must happen to a and c, and why?",
    back: "Multiply **both terms** of each ratio by the same factor. Multiply 3:5 by 4 to get 12:20 and 4:7 by 5 to get 20:35. The combined ratio is **12:20:35**. Changing only b would change the ratios.",
  },
  "recall:quant-18-ratios-proportions:2d60b6fcb09c6a27": {
    front: "When combining a:b and b:c into one ratio, what should you check before finding a least common multiple?",
  },
  "recall:verbal-13-rc-reading-process:8303134b95aac4d1": {
    front: "A passage has three paragraphs. First, economists credit loyalty programs for higher spending. Next, the author argues that heavy spenders are more likely to join. Finally, researchers cite trials showing a small spending increase. What role does each paragraph play?",
    back: "1. **Introduces the usual explanation:** membership causes spending.\n2. **Challenges it:** spending habits may explain who joins.\n3. **Presents a counterargument:** trials suggest membership may still have some effect.",
  },
  "recall:verbal-13-rc-reading-process:6dcedf30c4ae129e": {
    front: "A passage about Manchester’s growth reports that early historians credited mills, Patterson credited canals and other scholars credited housing policy. The author offers no judgment on these views. Which explanation can you attribute to the author?",
    back: "**None.** Reporting an explanation isn’t the same as endorsing it. Each view belongs to the people named. You’d need evidence of the author’s own evaluation to assign a position.",
  },
  "recall:graphics-interpretation:ce30b8a5b82b4c01": {
    front: "A bar chart shows sales rising from 80 to 120 units. What is the percentage increase, and which value belongs in the denominator?",
    back: "**50%.** The increase is 40 units. Divide by 80, the starting value: 40 ÷ 80 = 0.5. Dividing by 120 would measure the change relative to the new value.",
  },
  "recall:graphics-interpretation:dc9bf554f935c2f2": {
    front: "Revenue rises from 150 to 210, then returns to 150. What is the percentage change in each direction? Why don’t the percentages match?",
    back: "**Up 40%:** the gain is 60 on a base of 150.\n\n**Down about 28.6%:** the loss is 60 on a base of 210. The amount is the same, but the second change starts from a larger value.",
  },
  "recall:quant-20-mixtures-weighted-averages:6bc26983287ab084": {
    front: "You’re mixing a 30% solution with a 70% solution to get a 45% solution. What ratio of the weaker solution to the stronger one do you need? How do the gaps from 45% determine the ratio?",
    back: "**5 parts weaker to 3 parts stronger.** The 30% solution falls 15 percentage points short of 45%. The 70% solution is 25 points over. Use the gaps in reverse order: 25:15 = **5:3**. Check: 5 × 15 = 3 × 25.",
  },
  "recall:verbal-14-rc-main-idea:176ae0946aed3042": {
    front: "In Reading Comprehension, how can an answer describe the passage’s subject accurately but still get the author’s main point wrong?",
  },
  "recall:verbal-14-rc-main-idea:af7d861cf9c356c1": {
    front: "An archive has twice as many letters from merchants as from craftsmen. The gap shrinks where both groups’ letters came from recipients, who may have kept merchants’ letters more often. What is the author’s main reason for doubting that merchants wrote more?",
    back: "**The surviving letters may not represent all the letters written.** Using the same source makes the comparison fairer, but recipients may still have kept one group’s letters more often. The archive tells us what survived, not how often each group wrote.",
  },
  "recall:quant-21-rate-time-distance:f7b616d8e9d3675f": {
    front: "Two travelers start at different times and move at constant speeds along the same road. What five steps would you use to find when they meet or when one catches the other?",
    back: "1. Identify their directions and check that the gap is closing.\n2. Add speeds if they approach each other. Subtract speeds if one catches the other.\n3. Calculate how far the first traveler went before the second started.\n4. Find the gap when both are moving.\n5. Divide that gap by the closing speed. This gives the time **from the second start**.",
    source: "Relative speed",
  },
  "recall:verbal-16-rc-inference:a148527207224dde": {
    front: "On a Reading Comprehension inference question that asks what must be true, why isn’t it enough for an answer to fit the passage?",
    back: "An answer can fit the passage without following from it. If the passage could be entirely true while the answer is false, the answer is **possible**, not **required**.",
  },
  "recall:verbal-16-rc-inference:2877e8f0d0e4db2f": {
    front: "Most students in a class submitted a project. Everyone who submitted a project received feedback. Can you infer that most students received feedback? What about all students?",
    back: "**Most, yes. All, not necessarily.** Everyone in the majority who submitted received feedback. The two statements say nothing about feedback for students who didn’t submit.",
  },
  "recall:two-part-analysis:eb1ccb2867440333": {
    front: "In Data Insights, how do you select answers to a Two-Part Analysis question? How can you tell a quantitative task from a logic task?",
    back: "Choose one entry in each column from the shared list. A quantitative task asks for values that meet the same conditions. A logic task asks for statements that fit specified roles or constraints.",
    source: "Two-Part Analysis",
  },
  "recall:verbal-17-rc-application:5981e91e7c8d512d": {
    front: "A Reading Comprehension question asks which new situation illustrates the author’s principle. What should you do before comparing the choices, and how should you test each one?",
    back: "First express the principle as an **if-then rule**, keeping its limits. Then check each situation against both the condition and the result. Similar subject matter alone isn’t enough.",
  },
  "recall:verbal-18-rc-function:27a48fb59d581b3f": {
    front: "A Reading Comprehension question asks why the author included a specific detail. What two questions help you identify the detail’s function?",
    back: "What claim or example came **just before it**? What is the author’s **overall point**? Connect the two: the detail might support a claim, challenge it or qualify it.",
  },
  "recall:verbal-18-rc-function:d0fcbf6b35f5debb": {
    front: "An author begins a sentence with “To be sure” before returning to the main argument. What role does the sentence most likely play?",
  },
  "recall:quant-25-permutations-combinations:c4e01b33d5429f2b": {
    front: "Why do you divide the number of ordered selections of k distinct people by k! when counting committees of size k?",
  },
  "recall:quant-25-permutations-combinations:1cbe93a6d2db061b": {
    front: "You seat n distinct people (n ≥ 3) at an unnumbered round table. Rotations count as the same seating, but mirror images count as different. Why are there (n − 1)! seatings instead of n!?",
    back: "Fix one person’s seat as a reference. Each arrangement of the other n − 1 people now gives one distinct seating. Equivalently, each seating appears n times in the linear count, so divide n! by n.",
  },
  "recall:multi-source-reasoning:28148f68b413d2d3": {
    front: "In Multi-Source Reasoning, what two kinds of change can a hypothetical question introduce? If part of a region’s sales is excluded, how should you recalculate its share of total sales?",
    back: "A question can change **the data** or **a rule or threshold**. If you remove sales from one region, subtract that amount from both the region’s sales and the overall total before dividing. Changing only the numerator leaves the denominator too large.",
  },
  "recall:multi-source-reasoning:83fa3b4cb39da7ac": {
    front: "You open a Multi-Source Reasoning set with several tabs. What should you do before reading closely, and how should you use the tabs for each question?",
    back: "**First, map the tabs.** Skim each one for its topic, format and what you can find there.\n\n**Then work one question at a time.** Identify the tabs you need, write down the relevant facts or values, and combine them. Check the exact wording before answering, especially words like “every” or “at least.”",
  },
  "recall:quant-26-restrictions-advanced-counting:46c2a6d3a4c05f57": {
    front: "In a counting problem with restrictions on who may stand next to whom, what should you identify before choosing a counting method?",
    back: "Decide whether people must stay together, stay apart, alternate or satisfy several constraints at once. That tells you whether to use a block, subtract forbidden cases, arrange alternating groups or combine methods.",
    source: "Counting with seating restrictions",
  },
  "recall:quant-26-restrictions-advanced-counting:97d9d1cf229addcf": {
    front: "A five-person panel is chosen from six economists and four lawyers. At least three must be economists. Why multiply the two counts for a panel with exactly three economists, but add the totals for three, four and five economists?",
    back: "Each choice of three economists can be paired with **any** choice of two lawyers. Multiply: 20 × 6 = 120.\n\nFor four economists, there are 15 × 4 = 60 panels. For five, there are 6 × 1 = 6. A panel can have only one economist count, so add the cases: 120 + 60 + 6 = **186 panels**.",
  },
  "recall:quant-27-probability:30e43cf872940faa": {
    front: "A bag holds six red and four blue marbles. You draw twice without replacement. If the first marble is red, how does that change the probability of red on the second draw?",
    back: "It drops from **6/10 to 5/9**. You removed one red marble from the favorable outcomes and one marble from the total, so the numerator and denominator each decrease by one.",
  },
  "recall:quant-27-probability:85d25072e1855a7b": {
    front: "A bag contains six red and four blue marbles. You draw two without replacement. The probability of red then blue is 24/90. Why isn’t that the probability of drawing one of each color?",
    back: "Blue then red also counts. Its probability is 4/10 × 6/9 = 24/90. The orders cannot occur together, so add them: 48/90 = **8/15**.",
  },
  "recall:verbal-21-mixed-timing:008aa21022127240": {
    front: "How many questions and minutes are in GMAT Verbal, and what average time per question does that give you?",
    back: "**23 questions in 45 minutes.** Divide 2,700 seconds by 23 to get about 117 seconds, or **1 minute 57 seconds**, per question.",
    source: "Verbal timing",
  },
  "recall:verbal-21-mixed-timing:be4be5c4dfe6c626": {
    front: "When eliminating Verbal answer choices under time pressure, what five reasons can you give for rejecting an option?",
  },
  "recall:verbal-21-mixed-timing:7778643e3fa1f185": {
    front: "In GMAT Verbal, what five traps can make an incorrect answer sound convincing even when the text doesn’t support it?",
  },
  "recall:verbal-21-mixed-timing:2a42a6155bc27c5a": {
    front: "You’ve bookmarked several GMAT questions. What happens if the section timer runs out before you reach the review screen?",
    back: "You can’t go back to the bookmarked questions. Review uses the **time remaining in that section**, not a separate time allowance.",
    source: "End-of-section review",
  },
}
