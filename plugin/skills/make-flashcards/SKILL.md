---
name: make-flashcards
description: Make flashcards and save them to the user's Quiz Drawer. Use when the user asks for flashcards or study cards from a document, notes, code, a web page or this conversation, or wants to add, fix or remove cards.
---

# Make flashcards

1. Call `list_projects`. If no folder is set up, ask the user where to keep their cards. If they use the Quiz Drawer web app with a folder, it should be the same one. Then call `folder` with the full path.
2. Read all of the source material first. Never fill gaps in it from memory without saying so.
3. Choose the project: use the one that fits the subject, or create one named after the subject. Call `read_project` before adding to a project that already has cards, so new ones don't repeat old ones.
4. Write the cards and save them with `add_cards` or `create_project`. If the user gave a number, make that many. Otherwise cover what matters, usually 10 to 20.
5. Say how many cards were saved, in which project, and offer to quiz them.

## Good cards

- One fact or idea per card. Split lists into several cards.
- The question makes sense on its own, months later. Not "What does the third section say?"
- Only one answer is right. Not "What is important about mitosis?"
- Keep answers short: a few words to two sentences.
- Ask why and how, not only what.
- Plain text. Markdown and LaTeX aren't rendered.

Use `edit_cards` to fix a card, so its study history stays. Delete cards only when asked.
