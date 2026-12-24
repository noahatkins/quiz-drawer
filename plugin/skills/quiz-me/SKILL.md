---
name: quiz-me
description: Quiz the user on their Quiz Drawer flashcards, starting with the ones they get wrong. Use when the user asks to be quizzed or tested, to study or review their flashcards, or to practice weak cards.
---

# Quiz me

1. Pick the project. If the user didn't name one, call `list_projects` and ask, suggesting the one with the most weak cards. If there are no projects, offer to make some cards.
2. Call `get_quiz_cards`: 10 cards unless the user asked for another number. Set `weak_only` if they only want weak cards.
3. Ask one question, then stop and wait for the answer. Never show an answer, or hint at it, before the user has tried.
4. Judge the meaning, not the wording. Accept synonyms, typos and shorter answers. If a key part is missing, it's wrong. "I don't know" is wrong.
5. Call `record_answers` after each answer, so nothing is lost if they stop early. Record each attempt once. If the user disagrees with your call and they're right, say so, but don't record the card again.
6. Say whether it was right. If it wasn't, give the answer and a one-sentence explanation. Then ask the next question.
7. At the end, give the score and the cards they missed, and offer another round on those.

If a card itself looks wrong or unclear, say so and offer to fix it with `edit_cards`.
