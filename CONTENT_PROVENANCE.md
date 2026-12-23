# Content Provenance and IP Review Ledger

## Purpose

This is the repository's evidence ledger for teaching content, questions, and explanations. It records what the project can substantiate, not what it hopes is true. It is an operational record rather than a legal opinion or a guarantee that no third party will ever assert a claim.

Adam Zakarian is the final editorial owner. Content development has been AI-assisted. The protectable scope of AI-assisted work depends on the human creative contribution, including original selection, arrangement, rewriting, and editorial judgment. Prompts and automated checks alone are not recorded as human authorship.

## Mandatory source-isolation policy

1. Do not provide official GMAC questions, leaked items, paid competitor content, screenshots, passages, explanations, examples, or distinctive frameworks to an AI system as source material or style references.
2. Do not copy, translate, reconstruct, or closely paraphrase identifiable third-party expression. General facts, mathematical principles, and logical concepts may be taught using independently created scenarios, values, distractors, wording, and explanations.
3. Record every external source actually consulted. If a source's license or permitted use is unclear, do not incorporate it until the issue is resolved.
4. Every future question or teaching-content batch must add a batch entry below before release.
5. Adam's human review must be recorded accurately. It includes reading the final text, independently solving or checking every keyed answer in the batch, and making substantive editorial changes or explicitly approving the final expression.

## Reference and license register

| Source | License or status | Permitted project use | Prohibited or restricted use |
|---|---|---|---|
| GMAC and mba.com official materials | Proprietary; GMAT and related marks belong to GMAC | Verify current exam facts, timing, names, and link students to official resources | Do not copy, paraphrase, reconstruct, translate, scrape, or use official questions and explanations as generation inputs |
| `forall x: Calgary`, Aaron Thomas-Bolduc and Richard Zach / Open Logic Project | CC BY 4.0 | Link to it; adapt material only with attribution and a batch-level provenance record | Do not present adapted expression as solely original; preserve required attribution |
| `Critical Thinking, Logic, and Argument`, Aaron Dayton and David Rodier / Athabasca University Press | CC BY-NC-SA 4.0 | Link as an external noncommercial reference; learn general concepts without carrying over expression | Do not adapt its text, exercises, examples, or structure into this commercial product without separate permission |
| Third-party prep providers | Proprietary unless a specific license says otherwise | State restrained, verifiable facts and link where appropriate | Do not use questions, screenshots, explanations, proprietary frameworks, or unverified comparative performance claims |

## Historical evidence

### 2026-12-22: retire geometry drills

- **Proposed commit:** `fix(content): retire geometry exercises and preserve earlier attempts`. AI-assisted drafting and checks by Codex. On 2026-12-22 Adam Zakarian confirmed that he read the final text, independently checked the answers and examples for all 26 replacements, and approved the final wording and answers.
- **Scope:** see `src/lib/question-revisions.ts` for the complete 26-pair mapping. New items: data-sufficiency Q101-114, estimation Q36-37, two-part-analysis Q96-99, table-analysis Q94, algebra Q138, arithmetic Q133, backsolving Q54-55 and the v2 Quant estimation challenge. Original items are in `src/content/retired-questions/` for explicit history and resume only. Related edits cover the linked chapter pins, Quant introduction, Data Sufficiency, chart interpretation, guides, older Quant lesson and public study, practice and formula pages.
- **Sources:** repository-owned content for existing identifiers, skill coverage, formatting and compatibility. GMAC [exam content](https://www.mba.com/exams/gmat-exam/about/exam-content) and [Data Insights strategy](https://www.mba.com/exams/gmat-exam/prep-for-the-exam/prep-strategies/data-insights) consulted for scope only. Excluding standalone shape and coordinate exercises is a curriculum choice, not a statement that no chart or figure can appear. No official or third-party exercises, solutions or screenshots used as drafting references.
- **Checks:** compared the previous 2,063 parsed records against historical lookup, all 108 numbered tests and 62 chapter layouts against the expected swaps, and all 286 flashcard identifiers. Regression coverage includes recovery of interrupted decks, key math and retirement from fresh selection. No production student data was used.

### 2026-12-22: standalone flashcard context

- **Proposed commit:** `fix(flashcards): supply missing context without changing review keys`. Codex, AI-assisted. On 2026-12-22 Adam Zakarian confirmed that he read the 62 revised prompts, independently checked the answers and examples, and approved the final wording and answers. No human edits claimed.
- **Scope:** The 62 keys in `src/content/flashcard-context.ts` cover 38 chapters. `src/lib/chapter-recall.ts` uses that copy only for cards. The intent is to test the original skill without access to the surrounding chapter or giving away the answer. No chapter text, practice keys or grading rules changed.
- **Sources:** Existing Zakarian chapters and their worked examples. The user identified the welcome card in their own platform. No external material consulted; no official, leaked or paid competitor exercises, images or answers used.
- **Checks:** Reviewed the 286 prompts for missing referents, examples and visible answers. Checked the revised copy against the lesson context, rendered all 62 pairs as Markdown (62 distinct fronts), and compared all 286 identifiers, section links and simulated rating dates before and after. No production records used. No external similarity audit.

### 2026-12-18: optional chapter challenges

- **Commit:** `content(practice): add optional chapter challenges and curate Hard custom sets`. AI-assisted drafting and checking by Codex. Adam Zakarian is the final editor.
- **Scope:** `src/content/challenges/{quant,verbal,di}.ts` and `src/lib/chapter-challenges.ts`. New IDs `challenge-<chapter slug>-v1-q1` for each of the 56 graded chapters: Quant 01-03 and 05-29, Verbal 01-21, and di-foundations, data-sufficiency, table-analysis, graphics-interpretation, two-part-analysis, multi-source-reasoning, di-timing-mixed. Original keys, labels and graded memberships unchanged. Selection-only screen of the prior 566 Advanced items in `src/lib/advanced-review.ts`.
- **Inputs:** student feedback on difficulty, existing repository chapter skills, question bank, rendering constraints, aggregate first-response statistics, and original mathematical and logical constructions. No external source text, official or competitor questions, screenshots, leaked material or third-party passages used as drafting inputs.
- **Checks:** second calculations/enumerations for the 28 Quant keys (including a corrected square/remainder case), selected DI checks, distractor and reading review, loader and rendering tests. These are not human review or evidence of exam-equated difficulty.
- **Human review:** On 2026-12-19 Adam confirmed he read the 56 challenges, independently checked the answers and approved the final wording.

### 2026-12-17: chapter examples and transfer checks

- **Commit:** `content(practice): add optional chapter challenges and curate Hard custom sets`. AI-assisted by Codex; Adam Zakarian is the final editor.
- **Scope:** `src/content/chapters/` files for Quant 09, 10, 12, 14, 15, 19, 22, 23, 27, 28, 29; Verbal 12 and 14; and `di-2-data-sufficiency.md`. Reading text, examples, inline recall checks and two Probability reading titles only. No new bank IDs or changes to grading.
- **Inputs:** existing repository chapters and question metadata, learner feedback about low challenge, and general arithmetic, probability and argument analysis. Original practice scenarios include changing population shares, ticket revenue constraints, and an archive of correspondence. No external sources, official items, leaked material, competitor content or third-party passages used to develop this batch.
- **Human review:** On 2026-12-19 Adam confirmed he read the 14 edited chapters, independently checked the answers and approved the final wording. Difficulty judgments are editorial, not empirically calibrated.

### 2026-10-01 public sample teaching corrections (local; not released)

- **Branch:** `fix/payment-option-consistency-20261001`; existing payment-copy changes are separate and preserved.
- **Scope:** explanations in `quant-13-linear-equations-systems`, `verbal-01-foundations`, `di-2-data-sufficiency`, and the three-question public sample page. No bank question, answer key, passage, chapter ID, pretest/check pin, or graded-set membership changed. Verbal section titles and the Verbal/DI summaries were updated to match the corrected teaching.
- **Source material and isolation:** existing repository teaching text and the preceding sample-page audit. No external content source, official question, leaked item, or paid competitor material was supplied during this implementation. Mathematical and logical explanations were rewritten against the existing examples, not adapted from another provider.
- **Authoring/review:** Codex parent editor; one separate AI agent rewrote and reviewed Verbal meaning/function guidance, and a second read-only AI agent independently checked the Quant/DI/public-practice changes. The parent corrected adjacent causal-assumption and because-ordering errors identified by the Verbal agent and performed final integration. This is AI-assisted review, not independent human validation; Adam's final editorial review is pending.
- **Checks:** explicit re-solves of the linear equation (x = 8, D), ticket problem (18, C), discount ($68, C), and public DS item (statement 1 alone, A); CR B supports but does not prove causation. Regression tests render actual public pages and preserve the C/B/A sample keys and closed answer reveals. A structured comparison against HEAD confirms all stable frontmatter, pins and graded-set IDs are unchanged. Full local verification is recorded in HANDOFF.md.
- **Limits:** no new external similarity search or legal clearance; historical provenance limitations remain. This is a scoped correction, not a full-curriculum accuracy certification. No difficulty calibration, score improvement, conversion result or human editorial approval is claimed. No commit, push or deployment in this pass.
- **Publication follow-up, 2026-10-02:** Adam authorized committing and pushing the reviewed acquisition batch on `fix/payment-option-consistency-20261001`. Branch publication is not a record of independent human content review, a merge or a production deployment.

### 2026-09-15 targeted teaching-quality corrections (not released)

- **Branch / proposed commit:** `fix/teaching-quality-batches-20260915`; `fix(quality): repair teaching, freshness and item statistics`.
- **Authoring/review tool:** Codex, AI-assisted. Adam Zakarian remains final human editor; human review of final text and answer checks is **pending**. No substantive human edits or independent-agent panel is claimed for this batch.
- **Source material:** existing repository questions/guides and the September 15 diagnostic audit. Corrections concern `reading-quant-08-method-selection`, `quant-05-order-and-signed-numbers`, `quant-master-chapter`, `graphics-interpretation-q80`, `multi-source-reasoning-q65`, and the Statistics/Probability pin lists. Ten difficulty-only relabels and one retained Advanced item are identified individually in `GMAT_CONTENT_AUDIT.md`.
- **Specification:** fix demonstrated arithmetic/reasoning and chapter-skill mismatches, preserve valid methods and helpful explanation detail, and distinguish editorial difficulty judgments from measured calibration. No newly authored bank question, passage, or near-copy replacement.
- **External references consulted in the preceding research audit:** [GMAC structure/review rules](https://www.mba.com/exams/gmat-exam/about/exam-structure), [GMAC score guidance](https://www.gmac.com/gmat-other-assessments/about-the-gmat-focus-edition/exam-scores), [GMAC DI overview](https://www.mba.com/exams/gmat-exam/prep-for-the-exam/prep-strategies/data-insights), [W3C contrast guidance](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum), [NBME item-writing guide](https://www.nbme.org/sites/default/files/2021-02/NBME_Item%20Writing%20Guide_R_6.pdf), [IES learning practice guide](https://ies.ed.gov/ncee/wwc/PracticeGuide/1), and [Karpicke/Blunt retrieval study](https://learninglab.psych.purdue.edu/downloads/2011/2011_Karpicke_Blunt_Science.pdf). Used for exam facts, interface criteria and general evaluation principles, not for copied question wording or examples. No additional external content source used during implementation.
- **Isolation and similarity:** no official, leaked, or paid-competitor questions supplied as generation inputs for this batch. Changes were checked against the repository originals; no new external similarity search or legal clearance was performed. Historical provenance limitations still apply.
- **Answer checks:** Codex re-solved the corrected numeric examples and the eleven reviewed items; regression cases cover arithmetic, stable keys, new/old pins and inventory. Five initial review flags had already been seen; the other six were solved before looking at their keys within the same assistant session. This is not independent human validation.
- **Open concerns:** editorial labels remain judgments; no score-gain or empirically calibrated difficulty claim. Explicit recovery memberships preserve the 21 standalone tests changed by this batch; this is not general recovery for every historical content version. No quarantine or removal of any bank question in this batch.
- **Release decision:** Adam authorized committing and pushing for branch review on September 15. No merge or production deployment authorized in that request; independent human content review remains unrecorded and must not be inferred from branch publication.

The repository did not maintain contemporaneous per-batch source manifests before August 20, 2026. The entries below therefore describe available evidence and its limits; they do not retroactively certify every item.

| Period / commits | Scope | Evidence available | Review status and limitation |
|---|---|---|---|
| April 15 to June 13, 2026, beginning `dd8fc63` and subsequent bank-expansion commits | Initial curriculum and distributed question-bank expansion | Git history preserves authorship chronology and every text revision | No contemporaneous source manifest. Covered only by later automated/content audits and spot checks unless a later entry says otherwise |
| `12b33ae` (June 14, 2026) | Large question-bank expansion | Commit record states newly written questions and no copied source material | Statement is part of the development record, not independent proof; later validators and audits cover correctness and duplication signals |
| `d9ba322` (June 15, 2026) | Additional original-question expansion | Git diff, commit history, and later bank-wide QA | No item-level source manifest was kept at generation time |
| `e295d43` (June 15, 2026) | Verbal expansion informed by logic reference materials | Commit history states original items and concept-level use of reference library | Athabasca material is now classified as CC BY-NC-SA 4.0 and reference-only. No copied exercise or passage has been identified, but any future adaptation is prohibited without permission |
| `273e64c` (July 7, 2026) and `2f33ee2` (July 17, 2026) | Thin-bank growth and beginner replacements | Targeted content proposals, Git diffs, answer checks, and content validator evidence | Supporting proposal/review records exist in repository history; still AI-assisted content under Adam's final editorial control |
| July to August 2026 content-audit commits, including `0b868ed`, `3a89d32`, `f91b86d`, `8869852`, `3c9695e`, `d53baef`, and `66fc992` | Syllabus, difficulty, mapping, numerical correctness, and rendering audits | Git diffs, audit reports, independent re-solves, validator output, and regression tests | Strong correctness and consistency evidence; these reviews were not a substitute for contemporaneous source manifests |

## Baseline IP audit: August 20, 2026

- Reviewed the public legal wording, footer notice, resource licensing labels, content-generation rules, and high-risk competitor claims.
- Searched twelve distinctive phrases sampled from Quant, Verbal, DI, chapter, and explanation content. No exact third-party matches were found in the search results reviewed.
- Found no official GMAC logo, official question screenshot, competitor screenshot, copied score-report image, or third-party hotlinked product image in the repository.
- Reviewed production dependency declarations. Direct dependencies use permissive licenses; the generated transitive notice file is the release record for installed production packages.
- Replaced unsupported competitor score comparisons and narrowed ownership wording so it does not claim third-party trademarks, links, or open-source code as solely original work.
- Corrected the GMAC trademark notice and the two open-resource license descriptions.

This was a risk-reduction audit, not a legal clearance opinion and not a full forensic comparison of every question against every published prep source.

## Future batch entry template

Copy this section for every new content batch.

```text
Date:
Branch / commit:
Authoring tool or person:
Files and question IDs:
Skill specification used:
External sources consulted (list every source, or "none"):
Official, leaked, and paid-competitor source isolation confirmed by:
Similarity review performed (method and sample size):
Answer/key verification performed by:
Human editor:
Human review completed (read, independently solved/checked, and edited or expressly approved):
Substantive human changes:
Open concerns or quarantined items:
Release decision:
```

## Quarterly audit procedure

Run this review every three months and record the result below.

1. Sample at least 5 percent of newly added or materially rewritten items, with coverage across every changed bank and question type.
2. Search distinctive eight-to-twelve-word strings from prompts and explanations; investigate exact or unusually close matches.
3. Compare scenarios, numerical structures, distractor patterns, and explanation order for any item with a similarity signal.
4. Recheck every cited or linked resource's license and current attribution.
5. Scan the repository and built public assets for third-party logos, screenshots, photos, fonts, and copied interfaces.
6. Regenerate `public/third-party-notices.txt` and run `npm run notices:check`.
7. Review public affiliation, ownership, score, testimonial, and competitor claims for evidence and current accuracy.
8. Quarantine unresolved items before release and document the final decision.

### Quarterly audit log

| Date | Commit / release | Reviewer | Scope and sample | Findings and action | Result |
|---|---|---|---|---|---|
| 2026-08-20 | `legal/ip-compliance-hardening-20260820` working branch | Codex-assisted review; Adam sign-off pending | Public claims, legal copy, resource licenses, assets, dependencies, and 12 sampled content phrases | Controls and public wording hardened; no clear copied item found; external counsel and trademark actions remain owner tasks | Repository review complete; owner review pending |

## Reported-content response

Send copyright or trademark concerns to `hello@zakariangmat.com` with the URL, item ID, claimant identity, ownership basis, and the allegedly conflicting source. Preserve the relevant Git history and report, temporarily quarantine the item when the allegation is credible, compare the works, and remove or replace the item while ownership or permission is unresolved. Do not delete evidence or concede liability in an automated response.

## Owner-only external actions

These actions cannot be completed truthfully through repository changes:

1. Ask a Norwegian IP lawyer to review the brand name, domain, Terms, ownership chain, and this ledger before relying on them as legal clearance.
2. Run professional trademark searches in Norway, the EU, the United States, and other intended markets for `ZAKARIAN`, `ZAKARIAN GMAT`, and the logo. Consider applying to register the distinctive `ZAKARIAN` word/logo elements. Do not imply registration before it exists.
3. Confirm whether intellectual property belongs to Adam personally or should be assigned to a business entity, and execute a written assignment if needed.
4. Obtain separate written permission before commercially adapting any noncommercial resource.
5. Preserve receipts, licenses, design-source files, AI-service terms in force when content was created, and dated human editorial records.
