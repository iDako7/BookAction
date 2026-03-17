# UAT Report: RAG Pipeline E2E
> Generated 2026-03-12T05:33:26.336Z · Module #419

## Summary
| Metric | Value |
|--------|-------|
| Concepts | 1 |
| Total Embeddings | 5 |
| RAG Relevance | 3 terms (30%) |
| Non-RAG Relevance | 2 terms (20%) |
| Backfill | deleted 5 → restored 5 |

## Embedding Stats
| Concept ID | Title | Chunks | Types |
|------------|-------|--------|-------|
| 571 | Non-romantic Touch | 5 | definition, summary, tutorial_bad, tutorial_good, why_it_works |

## Similarity Search Results
### Query: "Non-romantic Touch"
- Top chunk type: **definition**
- Top distance: 0.2046
- All distances: 0.2046, 0.2908, 0.2940, 0.6993

### Query: "quantum physics photon wavelength"
- Top chunk type: **tutorial_bad**
- Top distance: 0.9356
- All distances: 0.9356, 0.9649, 1.0071, 1.0181

## Cross-Concept Isolation

## RAG vs Non-RAG Comparison
### RAG Questions
1. **Which of the following is an example of non-romantic touch?**
   - Holding hands with a romantic partner
   + Giving a hug to a friend for comfort
   - Kissing a partner on the cheek
   - Shaking hands with an employer
   > A hug given to a friend for comfort is a classic example of non-romantic touch, aimed at providing support and connection without any romantic intentions.
2. **Why is consent important in non-romantic touch?**
   - To avoid causing physical harm
   + To respect personal boundaries and comfort levels
   - To prevent legal issues
   - To ensure physical safety
   > Consent is crucial in non-romantic touch to ensure that everyone involved is comfortable and that personal boundaries are respected.

Relevance: consent, respect, partner (30%)

### Non-RAG Questions
1. **Which of the following images best represents a non-romantic touch?**
   + A hug between two friends
   - A romantic kiss
   - A handshake between colleagues
   > A hug between two friends is a form of non-romantic touch as it is meant to convey affection, support, or joy without any sexual connotations.
2. **In a group of family members, which action is an example of non-romantic touch?**
   + A pat on the back to congratulate a family member
   - A kiss on the lips between siblings
   - A romantic embrace between a couple
   > A pat on the back is a form of non-romantic touch that expresses pride, support, or encouragement among family members.
3. **Which scenario illustrates the positive impact of non-romantic touch?**
   + A child feels more secure after receiving a comforting hug from a parent
   - A teenager feels awkward after a forced kiss at a party
   - A couple argues over the type of kiss they share
   > A child feeling more secure after a comforting hug from a parent demonstrates how non-romantic touch can enhance emotional well-being and provide a sense of safety and connection.

Relevance: emotion, feeling (20%)

## Backfill Results
- Deleted: 5 embeddings
- Restored: 5 embeddings
- Practice after backfill: PASS

## Test Results
- [PASS] R0.1 Upload PDF
- [PASS] R0.2 AI Vision Generate
- [PASS] R0.3 Generate Images
- [PASS] R0.4 Publish — moduleId=419, 1 concepts
- [PASS] R0.5 Learning Style
- [PASS] R1.1 Embedding Chunks — 5 total embeddings
- [PASS] R1.2 Relevant Query Distance — top distance=0.2046
- [PASS] R1.3 Unrelated Query Distance — unrelated=0.9356 vs relevant=0.2046
- [PASS] R2.1 Filtered Query Isolation (target) — skipped — only 1 concept
- [PASS] R2.2 Filtered Query Isolation (second) — skipped — only 1 concept
- [PASS] R3.1 RAG Practice Generation
- [PASS] R3.2 Non-RAG Practice Generation
- [PASS] R3.3 Quality Comparison — RAG=30% vs non-RAG=20%
- [PASS] R4.1 Delete All Embeddings
- [PASS] R4.2 Backfill Embeddings — restored 5 embeddings
- [PASS] R4.3 Practice After Backfill