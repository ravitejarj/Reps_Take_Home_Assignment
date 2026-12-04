# Project Overview

## The setting
**Reps** is a corporate training platform. A manager assigns an employee a **Play** (a course), made of **Reps** (steps):
- **Watch Rep (learn):** PDFs, videos, flashcards. This is the learning material.
- **Practice Rep (do):** the employee records or writes a response, and an AI coach gives a score and feedback.

Example: Aaron, a sales rep at Veldra (a drug company), is assigned the play "Amproxin: Antibiotic Excellence".
Aaron is not learning from an LLM. He is learning from his company's material, like a compliance course.

## The goal
A **secure search box** on top of that platform. Aaron types a question in plain English and gets an answer
**only from his own assigned plays and his own practice submissions**, with citations
(for example `amproxin_guide.pdf: Page 1` or a video timestamp `00:26 - 00:38`).

The LLM is a helper that reads the found text and writes a clean answer. It is not a teacher and not a chatbot.

## One-sentence version
A secure search box where an employee quickly looks up facts from their own assigned training and practice
feedback, with sources, and never from anyone else's.

## Deliverables
1. **Search app:** pick a company, pick a user, search. Streaming answer, thought trace, citation cards. Excellent UI.
2. **Backend:** Postgres (permissions), Qdrant (vector search), Gemini (routing and answers), FastAPI.
3. **Docker:** one command brings up API, frontend, Postgres, Qdrant.
4. **Walkthrough web app:** 7 horizontal pages presenting the architecture, security, results and latency
   in place of a slide deck.

## The one core idea
**Permissions are decided by the database, not by the AI.** Before any search, the system works out exactly
which material the user may see. The LLM only ever sees those pieces.
